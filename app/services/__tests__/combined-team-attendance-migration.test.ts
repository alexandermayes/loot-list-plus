// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { createChainedDb, listMigrationFiles, query } from './helpers/pglite-chain'

// guild_settings.combined_team_attendance. Existing guilds must come out with it
// off, and a second run must not turn it off for a guild that uses it.

const FILE = '20261230223000_combined_team_attendance.sql'
const MIGRATION = path.resolve(__dirname, '../../../supabase/migrations', FILE)
const USER = '00000000-0000-4000-8000-000000063601'
const GUILD = '00000000-0000-4000-8000-000000063602'

describe('combined team attendance migration', () => {
  let db: PGlite
  const apply = async () => { await db.exec(`BEGIN; ${fs.readFileSync(MIGRATION, 'utf8')} COMMIT;`) }
  const saved = () => query(db, 'SELECT combined_team_attendance FROM public.guild_settings')
  const column = () => query(
    db,
    `SELECT data_type, is_nullable, column_default FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'guild_settings' AND column_name = 'combined_team_attendance'`,
  )

  beforeAll(async () => {
    db = await createChainedDb(listMigrationFiles().filter(file => path.basename(file) < FILE))
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [USER])
    await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD, USER])
    await db.query(`INSERT INTO guild_settings (guild_id) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM guild_settings WHERE guild_id = $1)`, [GUILD])
    expect(await column()).toEqual([])
    await apply()
  }, 120_000)
  afterAll(async () => { await db?.close() })

  it('adds the setting, off for guilds that already exist', async () => {
    expect(await column()).toEqual([{ data_type: 'boolean', is_nullable: 'NO', column_default: 'false' }])
    expect(await saved()).toEqual([{ combined_team_attendance: false }])
  })

  it('keeps it on for a guild that uses it when it runs again', async () => {
    await db.exec('UPDATE public.guild_settings SET combined_team_attendance = true')
    await apply()
    expect(await saved()).toEqual([{ combined_team_attendance: true }])
  })
})
