// @vitest-environment node
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asRole, createChainedDb, expectRejected, inRolledBackTransaction, listMigrationFiles, query, resetRole } from './helpers/pglite-chain'

// item_base_levels held one level per item for every Classic game, always the
// Cataclysm/MoP one. This migration keys it per game. It is applied to a
// database that already holds rows, because production does.

const FILE = '20261231193000_item_base_levels_per_game.sql'
const files = listMigrationFiles()
const index = files.findIndex(file => path.basename(file) === FILE)
const sql = fs.readFileSync(files[index], 'utf8')
const OLD_ROW = 23198

let db: PGlite

beforeAll(async () => {
  db = await createChainedDb(files.slice(0, index))
  await db.query('INSERT INTO item_base_levels (wowhead_id, item_level) VALUES ($1, 53)', [OLD_ROW])
  await db.exec(sql)
  await db.exec('SET search_path TO public, extensions; RESET role;')
}, 180000)

afterAll(async () => {
  await db?.close()
})

// The statement PostgREST runs for the helper's upsert.
const UPSERT = `INSERT INTO item_base_levels (wowhead_id, item_database, item_level) VALUES ($1, $2, $3)
  ON CONFLICT (wowhead_id, item_database) DO UPDATE SET item_level = EXCLUDED.item_level`

describe('item base levels per game migration', () => {
  it('has a timestamp no other migration uses', () => {
    expect(files.filter(file => path.basename(file).startsWith(FILE.slice(0, 14)))).toHaveLength(1)
  })

  it('keeps the levels already cached, as classic ones', async () => {
    expect(await query(db, 'SELECT wowhead_id, item_database, item_level FROM item_base_levels')).toEqual([
      { wowhead_id: OLD_ROW, item_database: 'classic', item_level: 53 },
    ])
  })

  it('holds a level per game for one item, and replaces it within that game only', async () => {
    await inRolledBackTransaction(db, async () => {
      await db.exec('SET role service_role')
      await db.query(UPSERT, [OLD_ROW, 'classicann', 60])
      await db.query(UPSERT, [OLD_ROW, 'classic1x', 65])
      await db.query(UPSERT, [OLD_ROW, 'classicann', 65])
      expect(await query(db, 'SELECT item_database, item_level FROM item_base_levels ORDER BY item_database')).toEqual([
        { item_database: 'classic', item_level: 53 },
        { item_database: 'classic1x', item_level: 65 },
        { item_database: 'classicann', item_level: 65 },
      ])
    })
  })

  it('rejects a second plain insert for the same item and game, and a game it does not know', async () => {
    const insert = 'INSERT INTO item_base_levels (wowhead_id, item_database, item_level) VALUES ($1, $2, 65)'
    const duplicate = await expectRejected(db, () => db.query(insert, [OLD_ROW, 'classic']), 'item_base_levels_pkey')
    expect(duplicate.code).toBe('23505')
    const unknown = await expectRejected(db, () => db.query(insert, [OLD_ROW, 'retail']), 'item_base_levels_item_database_known')
    expect(unknown.code).toBe('23514')
  })

  it('stays closed to browser sessions', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      const error = await expectRejected(
        db,
        async () => {
          await asRole(db, role, null)
          return db.query('SELECT item_level FROM item_base_levels')
        },
        'permission denied',
      )
      expect(error.code).toBe('42501')
    }
    await resetRole(db)
  })

  it('can run again without changing a row', async () => {
    await expect(db.exec(sql)).resolves.toBeDefined()
    expect(await query(db, 'SELECT wowhead_id, item_database, item_level FROM item_base_levels')).toEqual([
      { wowhead_id: OLD_ROW, item_database: 'classic', item_level: 53 },
    ])
  })
})
