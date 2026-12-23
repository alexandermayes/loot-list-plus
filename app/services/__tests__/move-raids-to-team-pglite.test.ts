// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// Moving raids to a team that already has a raid on one of the dates broke
// raid_events_guild_date_team_key, so nothing moved at all.

// Synthetic ids only: this repo is public.
const id = (n: number) => `00000000-0000-4000-8000-0000006240${String(n).padStart(2, '0')}`
const CREATOR = id(1)
const [GUILD, OTHER_GUILD] = [id(2), id(3)]
const [EXPANSION, TIER, ITEM] = [id(4), id(5), id(6)]
const [TEAM_A, TEAM_B, OTHER_TEAM] = [id(7), id(8), id(9)]
const ANA = id(11)
const [TARGET, SAME_NIGHT, NEXT_NIGHT] = [id(21), id(22), id(23)]
const [TUESDAY, THURSDAY] = ['2026-12-15', '2026-12-17']

let db: PGlite

async function insert(table: 'raid_events' | 'attendance_records' | 'loot_history' | 'blp_credits', row: Record<string, unknown>) {
  const columns = Object.keys(row)
  await db.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row),
  )
}

const addRaid = (raidId: string, date: string, teamId: string | null, extra: Record<string, unknown> = {}) =>
  insert('raid_events', { id: raidId, guild_id: GUILD, raid_date: date, raid_team_id: teamId, ...extra })

const mark = (raidId: string) =>
  insert('attendance_records', { raid_event_id: raidId, character_id: ANA, attended: true, status: 'attended' })

async function move(options: { from?: string | null; events?: string[]; days?: number[]; to?: string } = {}) {
  const [row] = await query<{ result: { moved: number; kept_dates: string[] } }>(
    db,
    `SELECT move_raids_to_team($1, $2, $3, $4) AS result`,
    [options.to ?? TEAM_A, options.from ?? null, options.events ?? null, options.days ?? null],
  )
  return row.result
}

const teams = async () =>
  Object.fromEntries(
    (await query<{ id: string; raid_team_id: string | null }>(db, `SELECT id, raid_team_id FROM raid_events`)).map(
      raid => [raid.id, raid.raid_team_id],
    ),
  )

beforeAll(async () => {
  // The default 10 s hook timeout is too short for the whole chain.
  db = await createChainedDb(listMigrationFiles())
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [CREATOR])
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $3), ($2, 'Other Guild', $3)`, [GUILD, OTHER_GUILD, CREATOR])
  await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $2, 'Classic')`, [EXPANSION, GUILD])
  await db.query(`INSERT INTO raid_tiers (id, expansion_id, name) VALUES ($1, $2, 'Test Tier')`, [TIER, EXPANSION])
  await db.query(`INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id) VALUES ($1, $2, 'Test Item', 1)`, [ITEM, TIER])
  await db.query(
    `INSERT INTO raid_teams (id, guild_id, name) VALUES ($1, $4, 'Team A'), ($2, $4, 'Team B'), ($3, $5, 'Other Team')`,
    [TEAM_A, TEAM_B, OTHER_TEAM, GUILD, OTHER_GUILD],
  )
  await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, 'Ana')`, [ANA, CREATOR])
  await db.query(`INSERT INTO character_guild_memberships (character_id, guild_id, is_active) VALUES ($1, $2, true)`, [ANA, GUILD])
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe.each([
  ['raids with no team', null],
  ['the raids of another team', TEAM_B],
])('moving %s', (_name, from) => {
  it('used to fail as a whole on one shared date', async () => {
    const error = await expectRejected(
      db,
      async () => {
        await addRaid(TARGET, TUESDAY, TEAM_A)
        await addRaid(SAME_NIGHT, TUESDAY, from)
        await addRaid(NEXT_NIGHT, THURSDAY, from)
        await db.query(`UPDATE raid_events SET raid_team_id = $1 WHERE guild_id = $2 AND raid_team_id IS NOT DISTINCT FROM $3`, [TEAM_A, GUILD, from])
      },
      'raid_events_guild_date_team_key',
    )
    expect(error.code).toBe('23505')
  })

  it('moves them all when no date is shared', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(SAME_NIGHT, TUESDAY, from)
      await addRaid(NEXT_NIGHT, THURSDAY, from)
      expect(await move({ from })).toEqual({ moved: 2, kept_dates: [] })
      expect(await teams()).toEqual({ [SAME_NIGHT]: TEAM_A, [NEXT_NIGHT]: TEAM_A })
    })
  })

  it('leaves both raids of a shared date alone, moves the rest and names the date', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(TARGET, TUESDAY, TEAM_A)
      await addRaid(SAME_NIGHT, TUESDAY, from)
      await addRaid(NEXT_NIGHT, THURSDAY, from)
      await mark(TARGET)
      await mark(SAME_NIGHT)
      expect(await move({ from })).toEqual({ moved: 1, kept_dates: [TUESDAY] })
      expect(await teams()).toEqual({ [TARGET]: TEAM_A, [SAME_NIGHT]: from, [NEXT_NIGHT]: TEAM_A })
      expect(await query(db, `SELECT raid_event_id FROM attendance_records ORDER BY raid_event_id`)).toEqual([
        { raid_event_id: TARGET },
        { raid_event_id: SAME_NIGHT },
      ])
    })
  })

  it('takes the place of a blank raid the app created for the team', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(TARGET, TUESDAY, TEAM_A)
      await addRaid(SAME_NIGHT, TUESDAY, from)
      await mark(SAME_NIGHT)
      expect(await move({ from })).toEqual({ moved: 1, kept_dates: [] })
      expect(await teams()).toEqual({ [SAME_NIGHT]: TEAM_A })
      expect(await query(db, `SELECT raid_event_id FROM attendance_records`)).toEqual([{ raid_event_id: SAME_NIGHT }])
    })
  })

  it('only moves the chosen weekdays', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(SAME_NIGHT, TUESDAY, from)
      await addRaid(NEXT_NIGHT, THURSDAY, from)
      expect(await move({ from, days: [4] })).toEqual({ moved: 1, kept_dates: [] })
      expect(await teams()).toEqual({ [SAME_NIGHT]: from, [NEXT_NIGHT]: TEAM_A })
    })
  })
})

describe('a raid of the team that is not blank', () => {
  it.each<[string, Record<string, unknown>, (() => Promise<unknown>) | null]>([
    ['a skipped day', { is_skipped: true, skip_reason: 'Holiday' }, null],
    ['notes', { notes: 'First kill' }, null],
    ['a log link', { wcl_report_code: 'abc123' }, null],
    ['an award', {}, () => insert('loot_history', { guild_id: GUILD, character_id: ANA, loot_item_id: ITEM, raid_tier_id: TIER, raid_event_id: TARGET, awarded_date: TUESDAY })],
    ['bad luck credit', {}, () => insert('blp_credits', { guild_id: GUILD, character_id: ANA, loot_item_id: ITEM, raid_event_id: TARGET })],
  ])('stays: %s', async (_name, extra, record) => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(TARGET, TUESDAY, TEAM_A, extra)
      await record?.()
      await addRaid(SAME_NIGHT, TUESDAY, null)
      expect(await move()).toEqual({ moved: 0, kept_dates: [TUESDAY] })
      expect(await teams()).toEqual({ [TARGET]: TEAM_A, [SAME_NIGHT]: null })
    })
  })
})

describe('move_raids_to_team', () => {
  it('moves a bonus day onto a date the team already raids', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(TARGET, TUESDAY, TEAM_A)
      await addRaid(SAME_NIGHT, TUESDAY, null, { is_bonus: true })
      expect(await move()).toEqual({ moved: 1, kept_dates: [] })
      expect(await teams()).toEqual({ [TARGET]: TEAM_A, [SAME_NIGHT]: TEAM_A })
    })
  })

  it('moves one of two picked raids that share a date', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(SAME_NIGHT, TUESDAY, null)
      await addRaid(NEXT_NIGHT, TUESDAY, TEAM_B)
      await addRaid(TARGET, THURSDAY, null)
      await mark(SAME_NIGHT)
      expect(await move({ events: [SAME_NIGHT, NEXT_NIGHT] })).toEqual({ moved: 1, kept_dates: [TUESDAY] })
      expect(await teams()).toEqual({ [SAME_NIGHT]: TEAM_A, [NEXT_NIGHT]: TEAM_B, [TARGET]: null })
    })
  })

  it('never touches the raids of another guild', async () => {
    await inRolledBackTransaction(db, async () => {
      await addRaid(SAME_NIGHT, TUESDAY, null)
      expect(await move({ to: OTHER_TEAM })).toEqual({ moved: 0, kept_dates: [] })
      expect(await move({ to: OTHER_TEAM, events: [SAME_NIGHT] })).toEqual({ moved: 0, kept_dates: [] })
      expect(await teams()).toEqual({ [SAME_NIGHT]: null })
    })
  })

  it('can only be called with the service role', async () => {
    const [grants] = await query(
      db,
      `SELECT ${['anon', 'authenticated', 'service_role']
        .map(role => `has_function_privilege('${role}', 'public.move_raids_to_team(uuid, uuid, uuid[], integer[])', 'EXECUTE') AS ${role}`)
        .join(', ')}`,
    )
    expect(grants).toEqual({ anon: false, authenticated: false, service_role: true })
  })
})
