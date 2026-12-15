// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asRole, createChainedDb, listMigrationFiles, query, resetRole } from './helpers/pglite-chain'

// GH #528: deleting a guild removes its raid tiers, which cascades to every
// loot item of the guild. For each item Postgres looks for rows that point at
// it, once per foreign key, so a foreign key column with no index means one
// full table scan per item, over every guild's rows. This checks the catalog
// instead of a duration, so it cannot be flaky and it also fails for a new
// table that references loot_items without an index.

// Synthetic ids only: this repo is public.
const CREATOR_USER_ID = '00000000-0000-4000-8000-000000052801'
const GUILD_ID = '00000000-0000-4000-8000-000000052802'

let db: PGlite

beforeAll(async () => {
  // The default 10 s hook timeout is too short for the whole chain.
  db = await createChainedDb(listMigrationFiles())
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('foreign keys to loot_items', () => {
  it('each has an index that starts with its column, so a cascade never scans a whole table', async () => {
    const keys = await query<{ col: string; indexed: boolean }>(
      db,
      `SELECT c.conrelid::regclass::text || '.' || a.attname AS col,
              EXISTS (
                SELECT 1 FROM pg_index i
                WHERE i.indrelid = c.conrelid AND i.indkey[0] = a.attnum
                  AND i.indpred IS NULL AND i.indisvalid
              ) AS indexed
       FROM pg_constraint c
       JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
       WHERE c.contype = 'f' AND c.confrelid = 'public.loot_items'::regclass
       ORDER BY 1`,
    )

    expect(keys.map(key => key.col)).toContain('loot_submission_items.loot_item_id')
    expect(keys.filter(key => !key.indexed).map(key => key.col)).toEqual([])
  })

  it('still lets the guild creator delete a guild with loot items', async () => {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [CREATOR_USER_ID])
    await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD_ID, CREATOR_USER_ID])
    await db.query(
      `WITH e AS (INSERT INTO expansions (guild_id, name) VALUES ($1, 'Classic') RETURNING id),
            t AS (INSERT INTO raid_tiers (expansion_id, name) SELECT id, 'Test Tier' FROM e RETURNING id)
       INSERT INTO loot_items (raid_tier_id, name, wowhead_id) SELECT t.id, 'Item ' || n, n FROM t, generate_series(1, 5) n`,
      [GUILD_ID],
    )

    try {
      await asRole(db, 'authenticated', CREATOR_USER_ID)
      await db.query(`SELECT public.delete_guild($1)`, [GUILD_ID])
    } finally {
      await resetRole(db)
    }

    expect(await query(db, `SELECT 1 FROM guilds WHERE id = $1`, [GUILD_ID])).toEqual([])
    expect(await query(db, `SELECT 1 FROM loot_items`)).toEqual([])
  })
})
