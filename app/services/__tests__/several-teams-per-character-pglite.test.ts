// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asRole, createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// GH #619: a character can be on several raid teams of one guild, and still on
// each team only once.

// Synthetic ids only: this repo is public.
const id = (n: number) => `00000000-0000-4000-8000-0000006190${String(n).padStart(2, '0')}`
const CREATOR = id(1)
const GUILD = id(2)
const TEAM_A = id(3)
const TEAM_B = id(4)
const ANA = id(5)
const OUTSIDER = id(6)

let db: PGlite

const add = (teamId: string, characterId = ANA) =>
  db.query(`INSERT INTO raid_team_members (raid_team_id, character_id, guild_id) VALUES ($1, $2, $3)`, [teamId, characterId, GUILD])

const teamsOf = async (characterId: string) =>
  (await query<{ raid_team_id: string }>(
    db,
    `SELECT raid_team_id FROM raid_team_members WHERE character_id = $1 ORDER BY raid_team_id`,
    [characterId],
  )).map(row => row.raid_team_id)

beforeAll(async () => {
  // The default 10 s hook timeout is too short for the whole chain.
  db = await createChainedDb(listMigrationFiles())
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [CREATOR])
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD, CREATOR])
  await db.query(`INSERT INTO raid_teams (id, guild_id, name) VALUES ($1, $3, 'Team A'), ($2, $3, 'Team B')`, [TEAM_A, TEAM_B, GUILD])
  await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $3, 'Ana'), ($2, $3, 'Outsider')`, [ANA, OUTSIDER, CREATOR])
  await db.query(`INSERT INTO character_guild_memberships (character_id, guild_id, is_active) VALUES ($1, $2, true)`, [ANA, GUILD])
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('raid_team_members', () => {
  it('lets one character be on two teams, for the service role and for a signed-in officer', async () => {
    for (const signedIn of [false, true]) {
      await inRolledBackTransaction(db, async () => {
        if (signedIn) await asRole(db, 'authenticated', CREATOR)
        await add(TEAM_A)
        await add(TEAM_B)
        await db.exec('RESET role')
        expect(await teamsOf(ANA)).toEqual([TEAM_A, TEAM_B])
      })
    }
  })

  it('still refuses the same team twice, and takes the upsert the API sends', async () => {
    await expectRejected(db, async () => { await add(TEAM_A); await add(TEAM_A) }, 'raid_team_members_team_character_unique')
    await inRolledBackTransaction(db, async () => {
      await add(TEAM_A)
      await db.query(
        `INSERT INTO raid_team_members (raid_team_id, character_id, guild_id) VALUES ($1, $3, $4), ($2, $3, $4)
         ON CONFLICT (raid_team_id, character_id) DO NOTHING`,
        [TEAM_A, TEAM_B, ANA, GUILD],
      )
      expect(await teamsOf(ANA)).toEqual([TEAM_A, TEAM_B])
    })
  })

  it('still refuses a character who is not in the guild', async () => {
    await expectRejected(db, () => add(TEAM_B, OUTSIDER), '')
  })

  it('leaves the other team when one of the two is deleted', async () => {
    await inRolledBackTransaction(db, async () => {
      await add(TEAM_A)
      await add(TEAM_B)
      await db.query(`DELETE FROM raid_teams WHERE id = $1`, [TEAM_A])
      expect(await teamsOf(ANA)).toEqual([TEAM_B])
    })
  })
})
