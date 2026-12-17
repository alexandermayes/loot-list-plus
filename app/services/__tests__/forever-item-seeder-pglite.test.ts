// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { planItemRows } from '../forever-item-seeder'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import { createChainedDb, listMigrationFiles, query } from './helpers/pglite-chain'

// The rows the seeder sends, inserted into the real schema: every migration's
// constraints and triggers have to accept them in a Known and a Discovery tier.
// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000005${n.toString(16).padStart(2, '0')}`
const [GUILD, USER, EXPANSION] = [uid(1), uid(2), uid(3)]

let db: PGlite

beforeAll(async () => {
  db = await createChainedDb(listMigrationFiles())
  await db.exec('SET search_path TO public, extensions; RESET role;')
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'creator@example.test')`, [USER])
  await db.query(`INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $2)`, [GUILD, USER])
  await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $2, 'Forever')`, [EXPANSION, GUILD])
}, 180_000)

afterAll(async () => {
  await db?.close()
})

describe('planned Forever item rows against the real schema', () => {
  it.each(['known', 'discovery'])('are all accepted in a %s tier', async mode => {
    const base = mode === 'known' ? 0x10 : 0x20
    const tiers = FOREVER_MANIFEST.raids.map((raid, i) => ({ id: uid(base + i), raid }))
    for (const { id, raid } of tiers) {
      await db.query(`INSERT INTO raid_tiers (id, expansion_id, name, list_mode) VALUES ($1, $2, $3, $4)`, [
        id, EXPANSION, `${raid.name} ${mode}`, mode,
      ])
    }
    const planned = planItemRows(tiers, new Map()).map(({ insert }) => insert)
    const columns = Object.keys(planned[0]).join(', ')
    await db.query(
      `INSERT INTO loot_items (${columns})
       SELECT ${columns} FROM jsonb_populate_recordset(NULL::loot_items, $1::jsonb)`,
      [JSON.stringify(planned)],
    )
    const [{ n }] = await query<{ n: number }>(
      db,
      `SELECT count(*)::int AS n FROM loot_items WHERE raid_tier_id = ANY($1::uuid[]) AND kind = 'item'`,
      [tiers.map(tier => tier.id)],
    )
    expect(n).toBe(planned.length)
  })
})
