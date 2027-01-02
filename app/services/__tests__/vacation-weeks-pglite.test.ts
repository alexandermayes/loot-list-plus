// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { VACATION_WEEKS_BANKED_MAX, VACATION_WEEKS_REQUIRED_MAX } from '@/domain/scoring/vacation'
import { asRole, createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// A vacation week raises a raider's score, so a browser session may read its own
// guild's and write none: officers give them through the API route.

const FILE = path.resolve(__dirname, '../../../supabase/migrations/20270101210000_vacation_weeks.sql')

// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000007${n.toString(16).padStart(2, '0')}`
const [GUILD, OTHER_GUILD] = [uid(1), uid(2)]
const [OFFICER, RAIDER, OUTSIDER, LEFT] = [uid(0x11), uid(0x12), uid(0x13), uid(0x14)]
const characterOf = (user: string) => user.replace(/1(.)$/, '2$1')

let db: PGlite

const give = (user: string, week = '2026-12-29', guild = GUILD) =>
  db.query('INSERT INTO vacation_weeks (guild_id, character_id, week_start, created_by) VALUES ($1, $2, $3, $4)', [guild, characterOf(user), week, OFFICER])
const visibleTo = (user: string) => inRolledBackTransaction(db, async () => {
  await asRole(db, 'authenticated', user)
  return (await query<{ character_id: string }>(db, 'SELECT character_id FROM vacation_weeks ORDER BY character_id')).map(row => row.character_id)
})

beforeAll(async () => {
  const files = listMigrationFiles()
  expect(files).toContain(FILE)
  db = await createChainedDb(files)
  // Applies again on top of itself.
  await db.exec(fs.readFileSync(FILE, 'utf8'))
  await db.exec('SET search_path TO public, extensions; RESET role;')
  for (const [i, user] of [OFFICER, RAIDER, OUTSIDER, LEFT].entries()) {
    await db.query('INSERT INTO auth.users (id, email) VALUES ($1, $2)', [user, `user${i}@example.test`])
    await db.query('INSERT INTO characters (id, user_id, name) VALUES ($1, $2, $3)', [characterOf(user), user, `Raider${i}`])
  }
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2), ($3, 'Other Guild', $4)`, [GUILD, OFFICER, OTHER_GUILD, OUTSIDER])
  for (const [user, guild, active] of [[OFFICER, GUILD, true], [RAIDER, GUILD, true], [OUTSIDER, OTHER_GUILD, true], [LEFT, GUILD, false]]) {
    await db.query(`INSERT INTO character_guild_memberships (character_id, guild_id, role, is_active) VALUES ($1, $2, 'Member', $3)`, [characterOf(user as string), guild, active])
  }
  await give(RAIDER)
  await give(OUTSIDER, '2026-12-29', OTHER_GUILD)
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('vacation_weeks', () => {
  it("shows a member their own guild's weeks and nobody else's", async () => {
    expect(await visibleTo(RAIDER)).toEqual([characterOf(RAIDER)])
    expect(await visibleTo(OFFICER)).toEqual([characterOf(RAIDER)])
    expect(await visibleTo(OUTSIDER)).toEqual([characterOf(OUTSIDER)])
    expect(await visibleTo(LEFT)).toEqual([])
  })

  it("is closed for writing to every browser session, an officer's too", async () => {
    for (const statement of [
      () => give(OFFICER),
      () => db.query(`UPDATE vacation_weeks SET week_start = '2027-01-05'`),
      () => db.query('DELETE FROM vacation_weeks'),
    ]) {
      for (const role of ['anon', 'authenticated'] as const) {
        await expectRejected(db, async () => {
          await asRole(db, role, role === 'anon' ? null : OFFICER)
          await statement()
        }, 'permission denied for table vacation_weeks')
      }
    }
    await expectRejected(db, async () => {
      await asRole(db, 'anon', null)
      await db.query('SELECT id FROM vacation_weeks')
    }, 'permission denied for table vacation_weeks')
  })

  it('holds a week once for each raider', async () => {
    await expectRejected(db, () => give(RAIDER), 'vacation_weeks_guild_character_week_key')
  })

  it('goes when the guild clears its raids, and only then', async () => {
    const reset = async (category: string) => {
      await db.query(`SELECT reset_guild_season($1, ${category} => true)`, [GUILD])
      return (await query<{ guild_id: string }>(db, 'SELECT guild_id FROM vacation_weeks ORDER BY guild_id')).map(row => row.guild_id)
    }
    await inRolledBackTransaction(db, async () => {
      expect(await reset('p_clear_loot')).toEqual([GUILD, OTHER_GUILD])
      expect(await reset('p_clear_donations')).toEqual([GUILD, OTHER_GUILD])
      expect(await reset('p_clear_raids')).toEqual([OTHER_GUILD])
    })
    await expectRejected(db, async () => {
      await asRole(db, 'authenticated', OFFICER)
      await reset('p_clear_raids')
    }, 'permission denied for function reset_guild_season')
  })

  it('outlives the officer who gave it, and goes with the character', async () => {
    await inRolledBackTransaction(db, async () => {
      await db.query('UPDATE guilds SET created_by = NULL WHERE id = $1', [GUILD])
      await db.query('DELETE FROM auth.users WHERE id = $1', [OFFICER])
      expect(await query(db, 'SELECT created_by FROM vacation_weeks WHERE guild_id = $1', [GUILD])).toEqual([{ created_by: null }])
      await db.query('DELETE FROM characters WHERE id = $1', [characterOf(RAIDER)])
      expect(await query(db, 'SELECT id FROM vacation_weeks WHERE guild_id = $1', [GUILD])).toEqual([])
    })
  })
})

describe('the guild_settings rules', () => {
  const set = (column: string, value: number) =>
    db.query(`INSERT INTO guild_settings (guild_id, ${column}) VALUES ($1, $2) ON CONFLICT (guild_id) DO UPDATE SET ${column} = EXCLUDED.${column}`, [GUILD, value])

  it('start off, at eight weeks and one banked', async () => {
    await inRolledBackTransaction(db, async () => {
      await db.query('INSERT INTO guild_settings (guild_id) VALUES ($1) ON CONFLICT (guild_id) DO NOTHING', [GUILD])
      expect(await query(db, 'SELECT vacation_weeks_enabled, vacation_weeks_required, vacation_weeks_max_banked FROM guild_settings WHERE guild_id = $1', [GUILD]))
        .toEqual([{ vacation_weeks_enabled: false, vacation_weeks_required: 8, vacation_weeks_max_banked: 1 }])
    })
  })

  it.each([
    ['vacation_weeks_required', VACATION_WEEKS_REQUIRED_MAX],
    ['vacation_weeks_max_banked', VACATION_WEEKS_BANKED_MAX],
  ])('keep %s from 1 to the most the settings offer', async (column, max) => {
    await inRolledBackTransaction(db, async () => { await set(column, 1); await set(column, max) })
    await expectRejected(db, () => set(column, 0), `${column}_check`)
    await expectRejected(db, () => set(column, max + 1), `${column}_check`)
  })
})
