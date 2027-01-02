// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { generateGuildApiKey } from '@/lib/guild-api/keys'
import { asRole, createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query } from './helpers/pglite-chain'

// A key opens a guild's loot history, so no browser session may touch the
// table: not even an officer's, who goes through the API route.

const FILE = path.resolve(__dirname, '../../../supabase/migrations/20270101200000_guild_api_keys.sql')

// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000006${n.toString(16).padStart(2, '0')}`
const GUILD_ID = uid(1)
const OFFICER = uid(0x11)

let db: PGlite

const addKey = (more: { name?: string; hash?: string; hint?: string } = {}) => {
  const { keyHash, keyHint } = generateGuildApiKey()
  return db.query(
    `INSERT INTO guild_api_keys (guild_id, name, key_hash, key_hint, created_by) VALUES ($1, $2, $3, $4, $5)`,
    [GUILD_ID, more.name ?? 'Site', more.hash ?? keyHash, more.hint ?? keyHint, OFFICER],
  )
}

beforeAll(async () => {
  const files = listMigrationFiles()
  expect(files).toContain(FILE)
  db = await createChainedDb(files)
  // Applies again on top of itself.
  await db.exec(fs.readFileSync(FILE, 'utf8'))
  await db.exec('SET search_path TO public, extensions; RESET role;')
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'officer@example.test')`, [OFFICER])
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD_ID, OFFICER])
  await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, 'Officer')`, [uid(0x21), OFFICER])
  await db.query(
    `INSERT INTO character_guild_memberships (character_id, guild_id, role, is_active) VALUES ($1, $2, 'Officer', true)`,
    [uid(0x21), GUILD_ID],
  )
  await addKey()
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('guild_api_keys', () => {
  it("is closed to an officer's browser session, which can read the guild itself", async () => {
    const guilds = await inRolledBackTransaction(db, async () => {
      await asRole(db, 'authenticated', OFFICER)
      return query(db, 'SELECT id FROM guilds')
    })
    expect(guilds).toEqual([{ id: GUILD_ID }])
  })

  it.each(['anon', 'authenticated'] as const)('is closed to %s, for reading and for writing', async (role) => {
    for (const statement of [
      () => db.query('SELECT id FROM guild_api_keys'),
      () => addKey(),
      () => db.query(`UPDATE guild_api_keys SET name = 'Mine'`),
      () => db.query('DELETE FROM guild_api_keys'),
    ]) {
      await expectRejected(db, async () => {
        await asRole(db, role, role === 'anon' ? null : OFFICER)
        await statement()
      }, 'permission denied for table guild_api_keys')
    }
  })

  it('has row level security on, with no policy', async () => {
    const [table] = await query<{ relrowsecurity: boolean }>(db, `SELECT relrowsecurity FROM pg_class WHERE oid = 'public.guild_api_keys'::regclass`)
    expect(table.relrowsecurity).toBe(true)
    expect(await query(db, `SELECT polname FROM pg_policy WHERE polrelid = 'public.guild_api_keys'::regclass`)).toEqual([])
  })

  it('takes only a hash, a short hint and a real name', async () => {
    await expectRejected(db, () => addKey({ hash: generateGuildApiKey().key }), 'key_hash_check')
    await expectRejected(db, () => addKey({ hint: 'abcde' }), 'key_hint_check')
    await expectRejected(db, () => addKey({ name: '' }), 'name_length_check')
    await expectRejected(db, () => addKey({ name: 'x'.repeat(61) }), 'name_length_check')
  })

  it('outlives the officer who made it and goes with its guild', async () => {
    await inRolledBackTransaction(db, async () => {
      await db.query('UPDATE guilds SET created_by = NULL WHERE id = $1', [GUILD_ID])
      await db.query('DELETE FROM auth.users WHERE id = $1', [OFFICER])
      expect(await query(db, 'SELECT created_by FROM guild_api_keys')).toEqual([{ created_by: null }])
      await db.query('DELETE FROM guilds WHERE id = $1', [GUILD_ID])
      expect(await query(db, 'SELECT id FROM guild_api_keys')).toEqual([])
    })
  })
})
