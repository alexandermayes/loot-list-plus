// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { createChainedDb, listMigrationFiles, query } from './helpers/pglite-chain'

// GH #626: expansions.deadline_hidden_phases. Existing guilds must come out
// with the option off, and a second run must change nothing.

const FILE = '20261222230000_hide_rankings_until_deadline.sql'
const MIGRATION = path.resolve(__dirname, '../../../supabase/migrations', FILE)

describe('hide rankings until the deadline migration', () => {
  let db: PGlite
  const column = () => query<{ data_type: string; is_nullable: string; column_default: string }>(
    db,
    `SELECT data_type, is_nullable, column_default FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'expansions' AND column_name = 'deadline_hidden_phases'`,
  )

  beforeAll(async () => {
    const before = listMigrationFiles().filter(file => path.basename(file) < FILE)
    db = await createChainedDb(before)
    await db.exec(`INSERT INTO public.expansions (id, name) VALUES ('00000000-0000-0000-0000-000000000001', 'Classic')`)
    expect(await column()).toEqual([])
    await db.exec(`BEGIN; ${fs.readFileSync(MIGRATION, 'utf8')} COMMIT;`)
  }, 120_000)
  afterAll(async () => { await db?.close() })

  it('adds the column with the option off for guilds that already exist', async () => {
    expect(await column()).toEqual([{ data_type: 'ARRAY', is_nullable: 'NO', column_default: "'{}'::integer[]" }])
    expect(await query(db, 'SELECT deadline_hidden_phases FROM public.expansions')).toEqual([{ deadline_hidden_phases: [] }])
  })

  it('keeps saved phases when it runs again', async () => {
    await db.exec(`UPDATE public.expansions SET deadline_hidden_phases = '{1,2}'`)
    await db.exec(`BEGIN; ${fs.readFileSync(MIGRATION, 'utf8')} COMMIT;`)
    expect(await query(db, 'SELECT deadline_hidden_phases FROM public.expansions')).toEqual([{ deadline_hidden_phases: [1, 2] }])
  })
})
