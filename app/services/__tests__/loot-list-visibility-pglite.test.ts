// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asRole, createChainedDb, inRolledBackTransaction, listMigrationFiles, query, resetRole } from './helpers/pglite-chain'

// Who can read a loot list straight from the database, one session per role.
// A raider must see only their own: the server decides, per phase, when they
// may see where others rank an item (lib/loot/master-sheet-access.ts).

const FILE = path.resolve(__dirname, '../../../supabase/migrations/20261223120000_loot_lists_visible_to_owner_and_officers.sql')

// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000009${n.toString(16).padStart(2, '0')}`
const guildIds = (from: number) => ({ guild: uid(from), expansion: uid(from + 1), tier: uid(from + 2), item: uid(from + 3), raid: uid(from + 4) })
const OURS = guildIds(1)
const THEIRS = guildIds(6)
const SECOND_ITEM = uid(0xb)

interface Member { role: string; permission?: string; inactive?: boolean }
/** Everyone but the creator has a character with one approved list. */
const PEOPLE = {
  creator: null,
  officer: { role: 'Officer' },
  // Named Guild Master, in a guild whose guild_roles has no such row.
  unlistedRole: { role: 'Guild Master' },
  manageSubmissions: { role: 'Reviewer', permission: 'manage_submissions' },
  manageLoot: { role: 'Looter', permission: 'manage_loot' },
  viewMasterSheet: { role: 'Viewer', permission: 'view_master_sheet' },
  manageSettings: { role: 'Settings', permission: 'manage_settings' },
  raider: { role: 'Member' },
  otherRaider: { role: 'Member' },
  formerMember: { role: 'Member', inactive: true },
  formerOfficer: { role: 'Officer', inactive: true },
  otherGuild: { role: 'Officer' },
} satisfies Record<string, Member | null>
type Person = keyof typeof PEOPLE
const names = Object.keys(PEOPLE) as Person[]
const userOf = (person: Person) => uid(0x10 + names.indexOf(person))
const characterOf = (person: Person) => uid(0x30 + names.indexOf(person))
const listOf = (person: Person) => uid(0x50 + names.indexOf(person))

const IN_GUILD = names.filter(name => name !== 'creator' && name !== 'otherGuild')
const EVERY_LIST: Person[] = ['creator', 'officer', 'unlistedRole', 'manageSubmissions', 'manageLoot']

const TABLES = ['loot_submissions', 'loot_submission_items', 'loot_submission_snapshots', 'loot_list_slot_locks', 'blp_tracking', 'blp_credits'] as const
/** Whose rows of a table the current session reads, sorted. */
async function readableOwners(table: (typeof TABLES)[number]): Promise<string[]> {
  const column = table === 'loot_submissions' ? 'id' : table.startsWith('blp_') ? 'character_id' : 'submission_id'
  const owner = new Map(names.map(name => [column === 'character_id' ? characterOf(name) : listOf(name), name]))
  const rows = await query<{ id: string }>(db, `SELECT ${column} AS id FROM ${table}`)
  return rows.map(row => owner.get(row.id) ?? row.id).sort()
}

/** The rules of every table there was before the file. A later migration can add a table with rules of its own. */
const policies = () =>
  query(db, `SELECT tablename, policyname, cmd, roles::text, qual, with_check FROM pg_policies WHERE schemaname = 'public' AND tablename = ANY($1) ORDER BY 1, 2`, [tablesBefore])
const lockComment = async () => (await query(db, `SELECT obj_description('public.loot_list_slot_locks'::regclass) AS text`))[0].text

let db: PGlite
let tablesBefore: string[]
let before: { policies: Record<string, unknown>[]; comment: unknown }

beforeAll(async () => {
  const files = listMigrationFiles()
  const index = files.indexOf(FILE)
  expect(index).toBeGreaterThan(-1)
  db = await createChainedDb(files.slice(0, index))
  tablesBefore = (await query<{ tablename: string }>(db, `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).map(row => row.tablename)
  before = { policies: await policies(), comment: await lockComment() }
  // The file twice, since it must apply again on top of itself, then any later one.
  for (const file of [FILE, FILE, ...files.slice(index + 1)]) {
    await db.exec(fs.readFileSync(file, 'utf8'))
    await db.exec('SET search_path TO public, extensions; RESET role;')
  }

  for (const name of names) {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [userOf(name), `${name}@example.test`])
  }
  for (const [ids, owner] of [[OURS, 'creator'], [THEIRS, 'otherGuild']] as const) {
    await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [ids.guild, userOf(owner)])
    await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $2, 'Classic')`, [ids.expansion, ids.guild])
    await db.query(`INSERT INTO raid_tiers (id, expansion_id, name, phase) VALUES ($1, $2, 'Test Tier', 1)`, [ids.tier, ids.expansion])
    await db.query(`INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id) VALUES ($1, $2, 'Ring', 1)`, [ids.item, ids.tier])
    await db.query(`INSERT INTO raid_events (id, guild_id, raid_date) VALUES ($1, $2, '2026-12-01')`, [ids.raid, ids.guild])
  }
  await db.query(`INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id) VALUES ($1, $2, 'Staff', 2)`, [SECOND_ITEM, OURS.tier])

  for (const name of names) {
    const person: Member | null = PEOPLE[name]
    if (!person) continue
    const { guild, expansion, tier, item, raid } = name === 'otherGuild' ? THEIRS : OURS
    const [character, list] = [characterOf(name), listOf(name)]
    if (person.permission) {
      await db.query(`INSERT INTO guild_roles (guild_id, name, position, permissions) VALUES ($1, $2, 10, ARRAY[$3])`, [guild, person.role, person.permission])
    }
    await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, $3)`, [character, userOf(name), name])
    await db.query(`INSERT INTO character_guild_memberships (character_id, guild_id, role, is_active) VALUES ($1, $2, $3, true)`, [character, guild, person.role])
    await db.query(
      `INSERT INTO loot_submissions (id, user_id, guild_id, expansion_id, phase, character_id, status) VALUES ($1, $2, $3, $4, 1, $5, 'approved')`,
      [list, userOf(name), guild, expansion, character],
    )
    await db.query(`INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 50, 1)`, [list, item])
    await db.query(`INSERT INTO loot_submission_snapshots (submission_id, version, items) VALUES ($1, 1, '[]')`, [list])
    const [award] = await query(db, `INSERT INTO loot_history (character_id, loot_item_id, guild_id, raid_tier_id) VALUES ($1, $2, $3, $4) RETURNING id`, [character, item, guild, tier])
    await db.query(
      `INSERT INTO loot_list_slot_locks (guild_id, submission_id, character_id, loot_item_id, rank, slot, loot_history_id) VALUES ($1, $2, $3, $4, 50, 1, $5)`,
      [guild, list, character, item, award.id],
    )
    await db.query(`INSERT INTO blp_tracking (guild_id, character_id, loot_item_id, times_passed) VALUES ($1, $2, $3, 1)`, [guild, character, item])
    await db.query(`INSERT INTO blp_credits (guild_id, character_id, loot_item_id, raid_event_id) VALUES ($1, $2, $3, $4)`, [guild, character, item, raid])
    if (person.inactive) await db.query(`UPDATE character_guild_memberships SET is_active = false WHERE character_id = $1`, [character])
  }
  await db.exec(`ALTER TABLE guild_roles DISABLE TRIGGER USER; DELETE FROM guild_roles WHERE name = 'Guild Master'; ALTER TABLE guild_roles ENABLE TRIGGER USER`)
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('reading loot lists and BLP from the database', () => {
  it.each(names)('shows %s the right rows of every table', async name => {
    const own = name === 'creator' ? [] : [name]
    await asRole(db, 'authenticated', userOf(name))
    for (const table of TABLES) {
      expect([table, await readableOwners(table)]).toEqual([table, EVERY_LIST.includes(name) ? [...IN_GUILD].sort() : own])
    }
    await resetRole(db)
  })

  it("answers nothing when a raider asks for another raider's list by id", async () => {
    await asRole(db, 'authenticated', userOf('raider'))
    expect(await query(db, `SELECT id FROM loot_submissions WHERE id = $1`, [listOf('otherRaider')])).toEqual([])
    expect(await query(db, `SELECT rank FROM loot_submission_items WHERE submission_id = $1`, [listOf('otherRaider')])).toEqual([])
    // As PostgREST joins them for a guild-wide ranking.
    expect(await query(db, `SELECT i.rank, s.character_id FROM loot_submission_items i JOIN loot_submissions s ON s.id = i.submission_id WHERE i.loot_item_id = $1`, [OURS.item]))
      .toEqual([{ rank: 50, character_id: characterOf('raider') }])
    await resetRole(db)
  })

  it('answers nothing, not an error, without a session', async () => {
    await asRole(db, 'anon', null)
    for (const table of TABLES.filter(table => table !== 'loot_list_slot_locks')) expect(await readableOwners(table)).toEqual([])
    await resetRole(db)
  })
})

describe('saving a loot list', () => {
  // What LootListContext sends on autosave: an upsert that returns the row,
  // then save_submission_items, then a read of what was saved.
  it('still works for a raider, on a new list and again on the same one', () => inRolledBackTransaction(db, async () => {
    await asRole(db, 'authenticated', userOf('raider'))
    const save = () => query<{ id: string }>(db, `
      INSERT INTO loot_submissions (character_id, guild_id, expansion_id, phase, status, updated_at) VALUES ($1, $2, $3, 2, 'draft', now())
      ON CONFLICT (character_id, guild_id, expansion_id, phase) DO UPDATE SET updated_at = excluded.updated_at, status = excluded.status
      RETURNING id`, [characterOf('raider'), OURS.guild, OURS.expansion])
    const [created] = await save()
    expect(await save()).toEqual([created])
    await query(db, `SELECT save_submission_items($1, $2::jsonb)`, [created.id, JSON.stringify([{ loot_item_id: SECOND_ITEM, rank: 50, slot: 1 }])])
    expect(await query(db, `SELECT loot_item_id, rank FROM loot_submission_items WHERE submission_id = $1`, [created.id]))
      .toEqual([{ loot_item_id: SECOND_ITEM, rank: 50 }])
  }))
})

describe('the migration file', () => {
  it('changes only the six read rules', async () => {
    const after = await policies()
    const changed = after.filter((policy, index) => JSON.stringify(policy) !== JSON.stringify(before.policies[index]))
    expect(after).toHaveLength(before.policies.length)
    expect(changed.map(({ tablename, cmd }) => `${tablename} ${cmd}`)).toEqual([...TABLES].sort().map(table => `${table} SELECT`))
  })

  it('holds a rollback that restores every rule as it was', () => inRolledBackTransaction(db, async () => {
    const header = fs.readFileSync(FILE, 'utf8').split('-- Rollback\n')[1].split('\n\n')[0]
    const rollback = header.split('\n').filter(line => line.startsWith('--   ')).map(line => line.slice(5)).join('\n')
    await db.exec(rollback)
    expect(await policies()).toEqual(before.policies)
    expect(await lockComment()).toBe(before.comment)
    expect(await query(db, `SELECT 1 FROM pg_proc WHERE proname = 'get_loot_list_reader_guild_ids'`)).toEqual([])
    // The leak this file closes: under the old rules the raider reads every list.
    await asRole(db, 'authenticated', userOf('raider'))
    expect(await readableOwners('loot_submission_items')).toEqual([...IN_GUILD].sort())
  }))
})
