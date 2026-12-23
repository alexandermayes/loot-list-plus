// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asRole, createChainedDb, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// GH #618: deleting a raid team sets raid_team_id to NULL on its raids. When
// the guild already has a raid with no team on the same date, that breaks
// raid_events_guild_date_team_key and the delete fails every time. A guild
// with two teams on one night always gets there: the first delete leaves the
// night with no team, the second one collides with it. The database now merges
// the two raids of such a night before the team goes.

// Synthetic ids only: this repo is public.
const id = (n: number) => `00000000-0000-4000-8000-0000006180${String(n).padStart(2, '0')}`
const CREATOR = id(1)
const GUILD = id(2)
const EXPANSION = id(3)
const TIER = id(4)
const ITEM = id(5)
const TEAM_A = id(6)
const TEAM_B = id(7)
const [ANA, BO, CY, DEE] = [id(11), id(12), id(13), id(14)]
const NIGHT = '2026-12-15'
const NIGHT_A = id(21)
const NIGHT_B = id(22)
const NIGHT_NONE = id(23)

let db: PGlite

async function addRaid(raidId: string, teamId: string | null, extra: Record<string, unknown> = {}) {
  const row = { id: raidId, guild_id: GUILD, raid_date: NIGHT, raid_team_id: teamId, ...extra }
  const columns = Object.keys(row)
  await db.query(
    `INSERT INTO raid_events (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row),
  )
}

async function mark(raidId: string, characterId: string, flags: Record<string, unknown>) {
  const row = { raid_event_id: raidId, character_id: characterId, ...flags }
  const columns = Object.keys(row)
  await db.query(
    `INSERT INTO attendance_records (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row),
  )
}

const award = (raidId: string, characterId: string) =>
  db.query(
    `INSERT INTO loot_history (guild_id, character_id, loot_item_id, raid_tier_id, raid_event_id, awarded_date)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [GUILD, characterId, ITEM, TIER, raidId, NIGHT],
  )

const credit = (raidId: string, characterId: string) =>
  db.query(`INSERT INTO blp_credits (guild_id, character_id, loot_item_id, raid_event_id) VALUES ($1, $2, $3, $4)`, [
    GUILD,
    characterId,
    ITEM,
    raidId,
  ])

const deleteTeam = (teamId: string) => db.query(`DELETE FROM raid_teams WHERE id = $1`, [teamId])

const raids = () =>
  query<{ id: string; raid_team_id: string | null; is_skipped: boolean; skip_reason: string | null }>(
    db,
    `SELECT id, raid_team_id, is_skipped, skip_reason FROM raid_events WHERE guild_id = $1 ORDER BY id`,
    [GUILD],
  )

beforeAll(async () => {
  // The default 10 s hook timeout is too short for the whole chain.
  db = await createChainedDb(listMigrationFiles())
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [CREATOR])
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD, CREATOR])
  await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $2, 'Classic')`, [EXPANSION, GUILD])
  await db.query(`INSERT INTO raid_tiers (id, expansion_id, name) VALUES ($1, $2, 'Test Tier')`, [TIER, EXPANSION])
  await db.query(`INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id) VALUES ($1, $2, 'Test Item', 1)`, [ITEM, TIER])
  await db.query(`INSERT INTO raid_teams (id, guild_id, name) VALUES ($1, $3, 'Team A'), ($2, $3, 'Team B')`, [TEAM_A, TEAM_B, GUILD])
  for (const [characterId, name] of [[ANA, 'Ana'], [BO, 'Bo'], [CY, 'Cy'], [DEE, 'Dee']]) {
    await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, $3)`, [characterId, CREATOR, name])
    await db.query(`INSERT INTO character_guild_memberships (character_id, guild_id, is_active) VALUES ($1, $2, true)`, [characterId, GUILD])
  }
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('deleting a raid team', () => {
  it('lets a guild delete both of its teams that raided on the same night', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_A, TEAM_A)
      await addRaid(NIGHT_B, TEAM_B)
      await mark(NIGHT_A, ANA, { attended: true, status: 'attended' })
      await mark(NIGHT_B, BO, { attended: true, status: 'attended' })
      await award(NIGHT_A, ANA)
      await award(NIGHT_B, BO)
      await credit(NIGHT_B, CY)

      await deleteTeam(TEAM_A)
      await deleteTeam(TEAM_B)

      expect(await raids()).toEqual([{ id: NIGHT_A, raid_team_id: null, is_skipped: false, skip_reason: null }])
      expect(
        await query(db, `SELECT character_id, raid_event_id, attended FROM attendance_records ORDER BY character_id`),
      ).toEqual([
        { character_id: ANA, raid_event_id: NIGHT_A, attended: true },
        { character_id: BO, raid_event_id: NIGHT_A, attended: true },
      ])
      expect(await query(db, `SELECT character_id, raid_event_id FROM loot_history ORDER BY character_id`)).toEqual([
        { character_id: ANA, raid_event_id: NIGHT_A },
        { character_id: BO, raid_event_id: NIGHT_A },
      ])
      expect(await query(db, `SELECT character_id, raid_event_id FROM blp_credits`)).toEqual([
        { character_id: CY, raid_event_id: NIGHT_A },
      ])
    })
  })

  it('works for an officer signed in from the browser too', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null)
      await addRaid(NIGHT_A, TEAM_A)
      await mark(NIGHT_A, ANA, { attended: true, status: 'attended' })
      await asRole(db, 'authenticated', CREATOR)
      expect((await deleteTeam(TEAM_A)).affectedRows).toBe(1)
      await db.exec('RESET role')
      expect((await raids()).map(raid => raid.id)).toEqual([NIGHT_NONE])
      expect(await query(db, `SELECT raid_event_id FROM attendance_records`)).toEqual([{ raid_event_id: NIGHT_NONE }])
    })
  })

  it('leaves raids alone when no other raid shares the date', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_A, TEAM_A, { is_skipped: true, skip_reason: 'Holiday' })
      await addRaid(NIGHT_B, TEAM_B)
      await deleteTeam(TEAM_A)
      expect(await raids()).toEqual([
        { id: NIGHT_A, raid_team_id: null, is_skipped: true, skip_reason: 'Holiday' },
        { id: NIGHT_B, raid_team_id: TEAM_B, is_skipped: false, skip_reason: null },
      ])
    })
  })

  it('never merges a bonus day', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null)
      await addRaid(NIGHT_A, TEAM_A, { is_bonus: true })
      await mark(NIGHT_A, ANA, { attended: true, status: 'attended' })
      await deleteTeam(TEAM_A)
      expect((await raids()).map(raid => raid.id)).toEqual([NIGHT_A, NIGHT_NONE])
      expect(await query(db, `SELECT raid_event_id FROM attendance_records`)).toEqual([{ raid_event_id: NIGHT_A }])
    })
  })

  it('keeps the better mark for a raider marked on both raids', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null)
      await addRaid(NIGHT_A, TEAM_A)
      // Ana was there with the team, Bo with the other group, and both signed up once.
      await mark(NIGHT_NONE, ANA, { attended: false, status: 'absent', signed_up: true })
      await mark(NIGHT_A, ANA, { attended: true, status: 'attended' })
      await mark(NIGHT_NONE, BO, { attended: true, status: 'attended' })
      await mark(NIGHT_A, BO, { attended: false, status: 'absent' })
      // Excused beats a plain absence, and a value an officer typed beats both.
      await mark(NIGHT_NONE, CY, { attended: false, status: 'absent' })
      await mark(NIGHT_A, CY, { attended: false, is_excused: true, status: 'excused' })
      await mark(NIGHT_NONE, DEE, { attended: true, status: 'attended' })
      await mark(NIGHT_A, DEE, { attended: true, status: 'attended', points_override: 0.5 })

      await deleteTeam(TEAM_A)

      expect(
        await query(
          db,
          `SELECT character_id, raid_event_id, status, signed_up, points_override::float AS points
           FROM attendance_records ORDER BY character_id`,
        ),
      ).toEqual([
        { character_id: ANA, raid_event_id: NIGHT_NONE, status: 'attended', signed_up: true, points: null },
        { character_id: BO, raid_event_id: NIGHT_NONE, status: 'attended', signed_up: false, points: null },
        { character_id: CY, raid_event_id: NIGHT_NONE, status: 'excused', signed_up: false, points: null },
        { character_id: DEE, raid_event_id: NIGHT_NONE, status: 'attended', signed_up: false, points: 0.5 },
      ])
    })
  })

  it('keeps both awards when one raider got the same item on both raids', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null)
      await addRaid(NIGHT_A, TEAM_A)
      await award(NIGHT_NONE, ANA)
      await award(NIGHT_A, ANA)
      await credit(NIGHT_NONE, BO)
      await credit(NIGHT_A, BO)
      await deleteTeam(TEAM_A)
      expect(await query(db, `SELECT raid_event_id, award_copy FROM loot_history ORDER BY award_copy`)).toEqual([
        { raid_event_id: NIGHT_NONE, award_copy: 1 },
        { raid_event_id: NIGHT_NONE, award_copy: 2 },
      ])
      expect(await query(db, `SELECT raid_event_id FROM blp_credits`)).toEqual([{ raid_event_id: NIGHT_NONE }])
    })
  })

  it.each([
    ['a held raid wins over a skipped one', { is_skipped: true, skip_reason: 'Holiday' }, {}, true, false, null],
    ['a skipped raid stays skipped when the other has no marks', {}, { is_skipped: true, skip_reason: 'Holiday' }, false, true, 'Holiday'],
  ])('%s', async (_name, noTeam, team, teamRaided, skipped, reason) => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null, noTeam)
      await addRaid(NIGHT_A, TEAM_A, team)
      if (teamRaided) await mark(NIGHT_A, ANA, { attended: true, status: 'attended' })
      await deleteTeam(TEAM_A)
      expect(await raids()).toEqual([{ id: NIGHT_NONE, raid_team_id: null, is_skipped: skipped, skip_reason: reason }])
    })
  })

  it('keeps notes and the log link from both raids', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(NIGHT_NONE, null, { notes: 'Short night' })
      await addRaid(NIGHT_A, TEAM_A, { notes: 'First kill', wcl_report_code: 'abc123' })
      await deleteTeam(TEAM_A)
      expect(await query(db, `SELECT notes, wcl_report_code FROM raid_events`)).toEqual([
        { notes: 'Short night\nFirst kill', wcl_report_code: 'abc123' },
      ])
    })
  })

  it('does not let a signed-in session call the merge function', async () => {
    const [grants] = await query<{ anon: boolean; authenticated: boolean }>(
      db,
      `SELECT has_function_privilege('anon', 'public.merge_deleted_team_raids()', 'EXECUTE') AS anon,
              has_function_privilege('authenticated', 'public.merge_deleted_team_raids()', 'EXECUTE') AS authenticated`,
    )
    expect(grants).toEqual({ anon: false, authenticated: false })
  })
})
