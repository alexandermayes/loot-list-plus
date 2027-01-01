// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { SUBMISSION_NOTE_MAX_LENGTH } from '@/domain/loot/submission-note'
import { asRole, createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// The raider is told only officers see their note, so no browser session may
// read or write loot_submission_notes: not another raider, not its author, not
// even an officer, who goes through the API route. Each refusal runs beside a
// read of loot_submissions by the same session, which must work for the two who
// can read the list itself.

const FILE = path.resolve(__dirname, '../../../supabase/migrations/20261222120000_loot_submission_notes.sql')

// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000005${n.toString(16).padStart(2, '0')}`
const GUILD_ID = uid(1)
const EXPANSION_ID = uid(2)
const TIER_ID = uid(3)
const LIST_ID = uid(4)
const PEOPLE = {
  officer: { user: uid(0x11), character: uid(0x21), role: 'Officer' },
  author: { user: uid(0x12), character: uid(0x22), role: 'Member' },
  raider: { user: uid(0x13), character: uid(0x23), role: 'Member' },
}

let db: PGlite

// The submit route writes one ISO string to the list and to its note.
const SENT_AT = '2026-12-20T10:00:00.123Z'

const addNote = (note: string) =>
  db.query(`INSERT INTO loot_submission_notes (submission_id, note, submitted_at) VALUES ($1, $2, $3)`, [LIST_ID, note, SENT_AT])

beforeAll(async () => {
  const files = listMigrationFiles()
  expect(files).toContain(FILE)
  db = await createChainedDb(files)
  // Applies again on top of itself.
  await db.exec(fs.readFileSync(FILE, 'utf8'))
  await db.exec('SET search_path TO public, extensions; RESET role;')

  // auth.users first: the guild and the characters point at it.
  for (const [name, person] of Object.entries(PEOPLE)) {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [person.user, `${name}@example.test`])
  }
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD_ID, PEOPLE.officer.user])
  for (const [name, person] of Object.entries(PEOPLE)) {
    await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, $3)`, [person.character, person.user, name])
    await db.query(
      `INSERT INTO character_guild_memberships (character_id, guild_id, role, is_active) VALUES ($1, $2, $3, true)`,
      [person.character, GUILD_ID, person.role],
    )
  }
  await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $2, 'Classic')`, [EXPANSION_ID, GUILD_ID])
  await db.query(`INSERT INTO raid_tiers (id, expansion_id, name) VALUES ($1, $2, 'Test Tier')`, [TIER_ID, EXPANSION_ID])
  await db.query(
    `INSERT INTO loot_submissions (id, user_id, guild_id, raid_tier_id, character_id, status, submitted_at) VALUES ($1, $2, $3, $4, $5, 'pending', $6)`,
    [LIST_ID, PEOPLE.author.user, GUILD_ID, TIER_ID, PEOPLE.author.character, SENT_AT],
  )
  await addNote('Swapped my ring')
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('loot_submission_notes', () => {
  it.each(Object.keys(PEOPLE) as Array<keyof typeof PEOPLE>)('keeps the %s session out, whether or not it can read the list itself', async (name) => {
    const signIn = () => asRole(db, 'authenticated', PEOPLE[name].user)
    const lists = await inRolledBackTransaction(db, async () => {
      await signIn()
      return query(db, `SELECT id FROM loot_submissions WHERE id = $1`, [LIST_ID])
    })
    expect(lists).toHaveLength(name === 'raider' ? 0 : 1)
    for (const sql of [
      `SELECT note FROM loot_submission_notes`,
      `UPDATE loot_submission_notes SET note = 'changed'`,
      `DELETE FROM loot_submission_notes`,
      `INSERT INTO loot_submission_notes (submission_id, note, submitted_at) VALUES ('${LIST_ID}', 'mine', now()) ON CONFLICT (submission_id) DO UPDATE SET note = 'mine'`,
    ]) {
      const { code } = await expectRejected(db, async () => { await signIn(); await db.query(sql) }, 'permission denied for table loot_submission_notes')
      expect(code).toBe('42501')
    }
  })

  it('keeps signed-out sessions out, and has row level security on', async () => {
    await expectRejected(db, async () => { await asRole(db, 'anon', null); await db.query(`SELECT 1 FROM loot_submission_notes`) }, 'permission denied')
    expect(await query(db, `SELECT relrowsecurity FROM pg_class WHERE oid = 'public.loot_submission_notes'::regclass`)).toEqual([{ relrowsecurity: true }])
  })

  it('lets the service role read and replace a note', async () => {
    const rows = await inRolledBackTransaction(db, async () => {
      await db.exec('SET ROLE service_role')
      await db.query(
        `INSERT INTO loot_submission_notes (submission_id, note, submitted_at) VALUES ($1, 'New note', now()) ON CONFLICT (submission_id) DO UPDATE SET note = EXCLUDED.note`,
        [LIST_ID],
      )
      return query(db, `SELECT note FROM loot_submission_notes`)
    })
    expect(rows).toEqual([{ note: 'New note' }])
  })

  it('gives back the same date as its list, which is how the notes route pairs them', async () => {
    const [row] = await query(
      db,
      `SELECT to_json(n.submitted_at)::text AS note, to_json(s.submitted_at)::text AS list
       FROM loot_submission_notes n JOIN loot_submissions s ON s.id = n.submission_id`,
    ) as Array<{ note: string; list: string }>
    expect(row.note).toContain('10:00:00.123')
    expect(row.note).toBe(row.list)
  })

  it('holds the same length limit as the app, and no empty note', async () => {
    const replace = (note: string) => async () => { await db.query(`DELETE FROM loot_submission_notes`); await addNote(note) }
    await inRolledBackTransaction(db, replace('x'.repeat(SUBMISSION_NOTE_MAX_LENGTH)))
    await expectRejected(db, replace('x'.repeat(SUBMISSION_NOTE_MAX_LENGTH + 1)), 'loot_submission_notes_note_length_check')
    await expectRejected(db, replace(''), 'loot_submission_notes_note_length_check')
  })

  it('goes with its list when the list is deleted', async () => {
    const left = await inRolledBackTransaction(db, async () => {
      await db.query(`DELETE FROM loot_submissions WHERE id = $1`, [LIST_ID])
      return query(db, `SELECT 1 FROM loot_submission_notes`)
    })
    expect(left).toEqual([])
  })
})
