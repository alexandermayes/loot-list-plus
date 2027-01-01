// @vitest-environment node
import * as fs from 'fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { allForeverItemRows } from '@/data/expansions/forever/item-rows'
import { NEED_DEFINITIONS, needRowColumns } from '@/domain/loot/needs'
import {
  asRole,
  createChainedDb,
  expectRejected,
  inRolledBackTransaction,
  listMigrationFiles,
  query,
  resetRole,
} from './helpers/pglite-chain'

// The switch from Discovery needs to ranked items, against the real schema.
// The superuser stands in for the service role. Every case runs in a
// rolled-back transaction, so the seed is the same for each one.

const SWITCH_FILES = ['20261217120000_need_credit_carryover.sql', '20261217120100_switch_raid_tiers_to_items.sql']

// Synthetic ids only: this repo is public.
const uid = (n: number) => `00000000-0000-4000-8000-0000000006${n.toString(16).padStart(2, '0')}`

const GUILD_ID = uid(0x01)
const OTHER_GUILD_ID = uid(0x02)
const FOREVER_ID = uid(0x03)
const CLASSIC_ID = uid(0x04)
const TIER_ONE_ID = uid(0x05)
const TIER_TWO_ID = uid(0x06)
const CLASSIC_TIER_ID = uid(0x07)
const CREATOR_ID = uid(0x08)
const RAIDER_A_USER = uid(0x09)
const RAIDER_B_USER = uid(0x0a)
const RAIDER_A = uid(0x0b)
const RAIDER_B = uid(0x0c)
const LIST_A = uid(0x0d)
const LIST_B = uid(0x0e)
const EVENT_ONE = uid(0x0f)
const EVENT_TWO = uid(0x10)
const AWARD_ID = uid(0x11)
const CLASSIC_ITEM = uid(0x12)

const NEEDS = {
  trinketHealing: { id: uid(0x20), tier: TIER_ONE_ID, key: 'trinket.healing', slot: 'Trinket', armor: null },
  headCloth: { id: uid(0x21), tier: TIER_ONE_ID, key: 'head.cloth.healing', slot: 'Head', armor: 'Cloth' },
  offHand: { id: uid(0x22), tier: TIER_ONE_ID, key: 'off-hand-weapon.agility', slot: 'Off Hand', armor: null },
  mainHand: { id: uid(0x23), tier: TIER_ONE_ID, key: 'main-hand-weapon.agility', slot: 'Main Hand', armor: null },
  trinketHealingTwo: { id: uid(0x24), tier: TIER_TWO_ID, key: 'trinket.healing', slot: 'Trinket', armor: null },
} as const

const ITEMS = {
  trinketA: { id: uid(0x30), tier: TIER_ONE_ID, name: 'Trinket A', slot: 'Trinket', armor: null, weapon: null },
  trinketB: { id: uid(0x31), tier: TIER_ONE_ID, name: 'Trinket B', slot: 'Trinket', armor: null, weapon: null },
  clothHead: { id: uid(0x32), tier: TIER_ONE_ID, name: 'Cloth Head', slot: 'Head', armor: 'Cloth', weapon: null },
  plateHead: { id: uid(0x33), tier: TIER_ONE_ID, name: 'Plate Head', slot: 'Head', armor: 'Plate', weapon: null },
  headToken: { id: uid(0x34), tier: TIER_ONE_ID, name: 'Corrupted Helm of the Test', slot: 'Token', armor: null, weapon: null },
  bootsToken: { id: uid(0x35), tier: TIER_ONE_ID, name: 'Corrupted Boots of the Test', slot: 'Token', armor: null, weapon: null },
  oneHand: { id: uid(0x36), tier: TIER_ONE_ID, name: 'One Hand', slot: 'One-Hand', armor: null, weapon: 'Dagger' },
  shield: { id: uid(0x37), tier: TIER_ONE_ID, name: 'Shield', slot: 'Off Hand', armor: null, weapon: 'Shield' },
  trinketTierTwo: { id: uid(0x38), tier: TIER_TWO_ID, name: 'Trinket Two', slot: 'Trinket', armor: null, weapon: null },
} as const

const NOTE = 'Make a new list.'
const MSG_NO_ITEMS = 'raid tier has no items to rank'
const MSG_NOT_FOUND = 'raid tiers not found for this guild'
const MSG_STALE_NEED = 'Your guild now ranks items for this raid'
const MSG_CANNOT_LEAVE = 'raid_tiers.list_mode cannot leave discovery'

let db: PGlite

const runSwitch = async (tierIds: readonly string[] = [TIER_ONE_ID, TIER_TWO_ID], guildId = GUILD_ID) => {
  const result = await db.query<{ result: { tier_ids: string[]; lists_reset: number; credits_carried: number } }>(
    `SELECT public.switch_raid_tiers_to_items($1, $2::uuid[], $3, $4) AS result`,
    [guildId, tierIds, CREATOR_ID, NOTE],
  )
  return result.rows[0].result
}

const credit = (characterId: string, itemId: string, times: number) =>
  db.query(
    `INSERT INTO blp_tracking (guild_id, character_id, loot_item_id, times_passed) VALUES ($1, $2, $3, $4)`,
    [GUILD_ID, characterId, itemId, times],
  )

const passedOn = async (characterId: string): Promise<Record<string, number>> => {
  const rows = await query<{ name: string; times_passed: number }>(
    db,
    `SELECT li.name, bt.times_passed FROM blp_tracking bt JOIN loot_items li ON li.id = bt.loot_item_id
     WHERE bt.character_id = $1 AND li.kind = 'item' ORDER BY li.name`,
    [characterId],
  )
  return Object.fromEntries(rows.map((row) => [row.name, row.times_passed]))
}

const recompute = (itemId: string) => db.query(`SELECT public.recompute_blp_for_item($1, $2)`, [GUILD_ID, itemId])

const award = (characterId: string, itemId: string, eventId: string) =>
  db.query(
    `INSERT INTO loot_history (character_id, character_name, loot_item_id, guild_id, raid_tier_id, raid_event_id)
     VALUES ($1, 'Test Raider', $2, $3, $4, $5)`,
    [characterId, itemId, GUILD_ID, TIER_ONE_ID, eventId],
  )

const modes = async () =>
  (
    await query<{ list_mode: string }>(db, `SELECT list_mode FROM raid_tiers WHERE id = ANY ($1::uuid[]) ORDER BY id`, [
      [TIER_ONE_ID, TIER_TWO_ID],
    ])
  ).map((row) => row.list_mode)

const inTx = <T>(run: () => Promise<T>) => inRolledBackTransaction(db, run)

beforeAll(async () => {
  const files = listMigrationFiles()
  db = await createChainedDb(files)
  // Again on top of themselves: a deploy that stops halfway runs them twice.
  for (const name of SWITCH_FILES) {
    const file = files.find((path) => path.endsWith(name))
    expect(file, name).toBeDefined()
    await db.exec('SET search_path TO public, extensions; RESET role;')
    await db.exec(fs.readFileSync(file as string, 'utf8'))
  }
  await db.exec('SET search_path TO public, extensions; RESET role;')

  for (const [id, label] of [[CREATOR_ID, 'creator'], [RAIDER_A_USER, 'a'], [RAIDER_B_USER, 'b']]) {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [id, `${label}@example.test`])
  }
  await db.query(
    `INSERT INTO guilds (id, name, created_by) VALUES ($1, 'Test Guild', $3), ($2, 'Other Guild', $3)`,
    [GUILD_ID, OTHER_GUILD_ID, CREATOR_ID],
  )
  await db.query(
    `INSERT INTO guild_settings (guild_id, blp_enabled) VALUES ($1, true)
     ON CONFLICT (guild_id) DO UPDATE SET blp_enabled = true`,
    [GUILD_ID],
  )
  for (const [id, userId, name] of [[RAIDER_A, RAIDER_A_USER, 'Raider A'], [RAIDER_B, RAIDER_B_USER, 'Raider B']]) {
    await db.query(`INSERT INTO characters (id, user_id, name) VALUES ($1, $2, $3)`, [id, userId, name])
    await db.query(
      `INSERT INTO character_guild_memberships (character_id, guild_id, role, is_active) VALUES ($1, $2, 'Member', true)`,
      [id, GUILD_ID],
    )
  }
  await db.query(`INSERT INTO expansions (id, guild_id, name) VALUES ($1, $3, 'Forever'), ($2, $3, 'Classic')`, [
    FOREVER_ID,
    CLASSIC_ID,
    GUILD_ID,
  ])
  await db.query(
    `INSERT INTO raid_tiers (id, expansion_id, name, list_mode, sort_order, is_guild_active) VALUES
       ($1, $4, 'Tier One', 'discovery', 1, true),
       ($2, $4, 'Tier Two', 'discovery', 2, true),
       ($3, $5, 'Classic Tier', 'known', 1, true)`,
    [TIER_ONE_ID, TIER_TWO_ID, CLASSIC_TIER_ID, FOREVER_ID, CLASSIC_ID],
  )
  for (const need of Object.values(NEEDS)) {
    await db.query(
      `INSERT INTO loot_items (id, raid_tier_id, name, boss_name, kind, need_key, item_slot, armor_type, allocation_cost)
       VALUES ($1, $2, $3, 'Needs', 'need', $3, $4, $5, 1)`,
      [need.id, need.tier, need.key, need.slot, need.armor],
    )
  }
  for (const [index, item] of Object.values(ITEMS).entries()) {
    await db.query(
      `INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id, item_slot, armor_type, weapon_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [item.id, item.tier, item.name, 9000 + index, item.slot, item.armor, item.weapon],
    )
  }
  await db.query(`INSERT INTO loot_items (id, raid_tier_id, name, wowhead_id) VALUES ($1, $2, 'Classic Item', 4321)`, [
    CLASSIC_ITEM,
    CLASSIC_TIER_ID,
  ])
  await db.query(
    `INSERT INTO raid_events (id, guild_id, raid_tier_id, raid_date) VALUES
       ($1, $3, $4, '2026-12-08'), ($2, $3, $4, '2026-12-22')`,
    [EVENT_ONE, EVENT_TWO, GUILD_ID, TIER_ONE_ID],
  )
  for (const eventId of [EVENT_ONE, EVENT_TWO]) {
    for (const characterId of [RAIDER_A, RAIDER_B]) {
      await db.query(`INSERT INTO attendance_records (raid_event_id, character_id, attended) VALUES ($1, $2, true)`, [
        eventId,
        characterId,
      ])
    }
  }

  // A has an approved list that was resubmitted once; B has a pending one.
  for (const [listId, userId, characterId, status] of [
    [LIST_A, RAIDER_A_USER, RAIDER_A, 'approved'],
    [LIST_B, RAIDER_B_USER, RAIDER_B, 'pending'],
  ]) {
    await db.query(
      `INSERT INTO loot_submissions (id, user_id, guild_id, expansion_id, phase, character_id, status, submitted_at, resubmission_count)
       VALUES ($1, $2, $3, $4, 1, $5, $6, now(), 1)`,
      [listId, userId, GUILD_ID, FOREVER_ID, characterId, status],
    )
    await db.query(
      `INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 50, 1), ($1, $3, 50, 2)`,
      [listId, NEEDS.trinketHealing.id, NEEDS.trinketHealingTwo.id],
    )
  }
  // A removed need must not survive either: it would block the mode change.
  await db.query(
    `INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot, removed_at) VALUES ($1, $2, 49, 1, now())`,
    [LIST_A, NEEDS.headCloth.id],
  )
  await db.query(
    `INSERT INTO loot_submission_snapshots (submission_id, version, items) VALUES ($1, 0, $2::jsonb)`,
    [LIST_A, JSON.stringify([{ rank: 50, slot: 1, loot_item_id: NEEDS.trinketHealing.id }])],
  )
  // B won the need at the first raid, and the win locked the slot.
  await db.query(
    `INSERT INTO loot_history (id, character_id, character_name, loot_item_id, guild_id, raid_tier_id, raid_event_id)
     VALUES ($1, $2, 'Raider B', $3, $4, $5, $6)`,
    [AWARD_ID, RAIDER_B, NEEDS.trinketHealing.id, GUILD_ID, TIER_ONE_ID, EVENT_ONE],
  )
  await db.query(
    `INSERT INTO loot_list_slot_locks (guild_id, submission_id, character_id, loot_item_id, rank, slot, loot_history_id)
     VALUES ($1, $2, $3, $4, 50, 1, $5)`,
    [GUILD_ID, LIST_B, RAIDER_B, NEEDS.trinketHealing.id, AWARD_ID],
  )
}, 180000)

afterAll(async () => {
  await db?.close()
})

describe('switch_raid_tiers_to_items', () => {
  it('moves ranked and awarded Discovery tiers to ranked items and reports what it did', async () => {
    await inTx(async () => {
      expect(await runSwitch()).toEqual({
        tier_ids: [TIER_ONE_ID, TIER_TWO_ID],
        lists_reset: 2,
        credits_carried: 0,
      })
      expect(await modes()).toEqual(['known', 'known'])
    })
  })

  it('returns every list to a clean draft with the note, and leaves no need row or approved copy', async () => {
    await inTx(async () => {
      await runSwitch()
      const lists = await query(
        db,
        `SELECT status, submitted_at, review_notes, resubmission_count FROM loot_submissions WHERE guild_id = $1`,
        [GUILD_ID],
      )
      const clean = { status: 'draft', submitted_at: null, review_notes: NOTE, resubmission_count: 0 }
      expect(lists).toEqual([clean, clean])
      expect(await query(db, `SELECT 1 FROM loot_submission_items`)).toEqual([])
      expect(await query(db, `SELECT 1 FROM loot_submission_snapshots`)).toEqual([])
    })
  })

  it('keeps the needs, the need award and a copy of every cleared list in the audit log', async () => {
    await inTx(async () => {
      await runSwitch()
      expect(await query(db, `SELECT 1 FROM loot_items WHERE kind = 'need'`)).toHaveLength(5)
      expect(await query(db, `SELECT loot_item_id FROM loot_history`)).toEqual([{ loot_item_id: NEEDS.trinketHealing.id }])

      const [entry] = await query<{ old_data: { status: string; needs: unknown[] }; new_data: unknown; user_id: string }>(
        db,
        `SELECT old_data, new_data, user_id FROM audit_logs WHERE table_name = 'loot_submissions' AND record_id = $1`,
        [LIST_A],
      )
      expect(entry.user_id).toBe(CREATOR_ID)
      expect(entry.old_data.status).toBe('approved')
      expect(entry.old_data.needs).toEqual([
        { loot_item_id: NEEDS.trinketHealing.id, name: 'trinket.healing', rank: 50, slot: 1, removed: false },
        { loot_item_id: NEEDS.trinketHealingTwo.id, name: 'trinket.healing', rank: 50, slot: 2, removed: false },
        { loot_item_id: NEEDS.headCloth.id, name: 'head.cloth.healing', rank: 49, slot: 1, removed: true },
      ])
      expect(entry.new_data).toEqual({ status: 'draft', character_id: RAIDER_A, reason: 'list_mode_changed' })
      expect(
        await query(db, `SELECT record_id FROM audit_logs WHERE table_name = 'raid_tiers' ORDER BY record_id`),
      ).toEqual([{ record_id: TIER_ONE_ID }, { record_id: TIER_TWO_ID }])
    })
  })

  it('releases the award slot lock, so the raider can save and submit an item list', async () => {
    await inTx(async () => {
      await runSwitch()
      expect(await query(db, `SELECT release_reason, released_by FROM loot_list_slot_locks`)).toEqual([
        { release_reason: 'list_mode_changed', released_by: CREATOR_ID },
      ])
      await asRole(db, 'authenticated', RAIDER_B_USER)
      const saved = await db.query(`SELECT public.save_submission_items($1, $2::jsonb) AS saved`, [
        LIST_B,
        JSON.stringify([{ loot_item_id: ITEMS.trinketA.id, rank: 50, slot: 1 }]),
      ])
      expect(saved.rows).toEqual([{ saved: 1 }])
    })
  })

  it('does nothing the second time', async () => {
    await inTx(async () => {
      await runSwitch()
      await db.query(`INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 50, 1)`, [
        LIST_A,
        ITEMS.trinketA.id,
      ])
      expect(await runSwitch()).toEqual({ tier_ids: [], lists_reset: 0, credits_carried: 0 })
      expect(await query(db, `SELECT loot_item_id FROM loot_submission_items`)).toEqual([
        { loot_item_id: ITEMS.trinketA.id },
      ])
    })
  })

  it('refuses a raid with nothing to rank, and changes nothing', async () => {
    const error = await expectRejected(
      db,
      async () => {
        await db.query(`UPDATE loot_items SET is_available = false WHERE id = $1`, [ITEMS.trinketTierTwo.id])
        await runSwitch()
      },
      MSG_NO_ITEMS,
    )
    expect(error.code).toBe('23514')
    expect(await modes()).toEqual(['discovery', 'discovery'])
  })

  it('lets a raid the guild turned off be empty', async () => {
    await inTx(async () => {
      await db.query(`UPDATE loot_items SET is_available = false WHERE id = $1`, [ITEMS.trinketTierTwo.id])
      await db.query(`UPDATE raid_tiers SET is_guild_active = false WHERE id = $1`, [TIER_TWO_ID])
      await runSwitch()
      expect(await modes()).toEqual(['known', 'known'])
    })
  })

  it("refuses another guild's tiers, a tier outside Forever and an unknown tier", async () => {
    await expectRejected(db, () => runSwitch([TIER_ONE_ID], OTHER_GUILD_ID), MSG_NOT_FOUND)
    await expectRejected(db, () => runSwitch([TIER_ONE_ID, CLASSIC_TIER_ID]), MSG_NOT_FOUND)
    await expectRejected(db, () => runSwitch([uid(0xff)]), MSG_NOT_FOUND)
    await expectRejected(db, () => runSwitch([]), 'raid tiers are required')
  })

  it('cannot be called from a browser session', async () => {
    await expectRejected(
      db,
      async () => {
        await asRole(db, 'authenticated', CREATOR_ID)
        await runSwitch()
      },
      'permission denied for function switch_raid_tiers_to_items',
    )
  })
})

describe('bad luck credit moves to the items', () => {
  it('gives each item of the same slot in the same raid the credit of the need', async () => {
    await inTx(async () => {
      await credit(RAIDER_A, NEEDS.trinketHealing.id, 3)
      expect((await runSwitch()).credits_carried).toBe(2)
      expect(await passedOn(RAIDER_A)).toEqual({ 'Trinket A': 3, 'Trinket B': 3 })
      expect(await passedOn(RAIDER_B)).toEqual({})
    })
  })

  it('matches armour by type, and a tier token by the piece it becomes', async () => {
    await inTx(async () => {
      await credit(RAIDER_A, NEEDS.headCloth.id, 2)
      await runSwitch()
      expect(await passedOn(RAIDER_A)).toEqual({ 'Cloth Head': 2, 'Corrupted Helm of the Test': 2 })
    })
  })

  it('takes the larger credit when an item fits two needs, and never gives a weapon need to a shield', async () => {
    await inTx(async () => {
      await credit(RAIDER_A, NEEDS.mainHand.id, 1)
      await credit(RAIDER_A, NEEDS.offHand.id, 4)
      await runSwitch()
      expect(await passedOn(RAIDER_A)).toEqual({ 'One Hand': 4 })
    })
  })

  it('reaches every real Forever drop a raider can wear, and nothing else', async () => {
    const drops = allForeverItemRows()
    const notWorn = new Set(['Quest', 'Book', 'Bag', 'Recipe', 'Mount'])
    await inTx(async () => {
      await db.query(`DELETE FROM loot_items WHERE raid_tier_id = $1 AND kind = 'item'`, [TIER_TWO_ID])
      await db.query(`DELETE FROM loot_submission_items WHERE loot_item_id = $1`, [NEEDS.trinketHealingTwo.id])
      await db.query(`DELETE FROM loot_items WHERE id = $1`, [NEEDS.trinketHealingTwo.id])
      await db.query(
        `INSERT INTO loot_items (raid_tier_id, name, boss_name, kind, need_key, item_slot, armor_type, allocation_cost)
         SELECT $1, need->>'name', 'Needs', 'need', need->>'need_key', need->>'item_slot', need->>'armor_type', 1
         FROM jsonb_array_elements($2::jsonb) AS need`,
        [TIER_TWO_ID, JSON.stringify(NEED_DEFINITIONS.map(needRowColumns))],
      )
      await db.query(
        `INSERT INTO loot_items (raid_tier_id, name, wowhead_id, item_slot, armor_type, weapon_type)
         SELECT $1, d->>'name', (d->>'wowheadId')::int, d->>'slot', d->>'armorType', d->>'weaponType'
         FROM jsonb_array_elements($2::jsonb) AS d`,
        [TIER_TWO_ID, JSON.stringify(drops)],
      )
      await db.query(
        `INSERT INTO blp_tracking (guild_id, character_id, loot_item_id, times_passed)
         SELECT $1, $2, id, 1 FROM loot_items WHERE raid_tier_id = $3 AND kind = 'need'`,
        [GUILD_ID, RAIDER_A, TIER_TWO_ID],
      )
      await runSwitch()

      const reached = Object.keys(await passedOn(RAIDER_A)).sort()
      // The sinew is a token for one quest reward, so no slot fits it.
      const worn = drops.filter(drop => !notWorn.has(drop.slot) && drop.name !== 'Mature Black Dragon Sinew')
      expect(worn.length).toBeGreaterThan(250)
      expect(reached).toEqual([...new Set(worn.map(drop => drop.name))].sort())
    })
  })

  it('survives a recompute, adds later passes, and ends when the raider wins the item', async () => {
    await inTx(async () => {
      await credit(RAIDER_A, NEEDS.trinketHealing.id, 3)
      await runSwitch()
      await db.query(`INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 50, 1)`, [
        LIST_A,
        ITEMS.trinketA.id,
      ])
      await db.query(`UPDATE loot_submissions SET status = 'approved' WHERE id = $1`, [LIST_A])

      await recompute(ITEMS.trinketA.id)
      expect((await passedOn(RAIDER_A))['Trinket A']).toBe(3)

      await award(RAIDER_B, ITEMS.trinketA.id, EVENT_TWO)
      await recompute(ITEMS.trinketA.id)
      expect((await passedOn(RAIDER_A))['Trinket A']).toBe(4)

      await award(RAIDER_A, ITEMS.trinketA.id, EVENT_TWO)
      await recompute(ITEMS.trinketA.id)
      expect(await passedOn(RAIDER_A)).toEqual({ 'Trinket B': 3 })
    })
  })

  it('is kept by a guild recompute, hidden by a later reset date and cleared by a season reset', async () => {
    await inTx(async () => {
      await credit(RAIDER_A, NEEDS.trinketHealing.id, 3)
      await runSwitch()
      const recomputeGuild = () => db.query(`SELECT public.recompute_blp_for_guild($1)`, [GUILD_ID])
      await recomputeGuild()
      expect(await passedOn(RAIDER_A)).toEqual({ 'Trinket A': 3, 'Trinket B': 3 })

      await db.query(`UPDATE guild_settings SET blp_reset_at = CURRENT_DATE + 1 WHERE guild_id = $1`, [GUILD_ID])
      await recomputeGuild()
      expect(await passedOn(RAIDER_A)).toEqual({})

      await db.query(`UPDATE guild_settings SET blp_reset_at = NULL WHERE guild_id = $1`, [GUILD_ID])
      await db.query(`SELECT public.reset_guild_season($1, false, false, true)`, [GUILD_ID])
      expect(await passedOn(RAIDER_A)).toEqual({ 'Trinket A': 3, 'Trinket B': 3 })

      await db.query(`SELECT public.reset_guild_season($1, false, true, false)`, [GUILD_ID])
      expect(await passedOn(RAIDER_A)).toEqual({})
      expect(await query(db, `SELECT 1 FROM blp_carryover`)).toEqual([])
    })
  })

  it('keeps blp_carryover closed to browser sessions', async () => {
    await expectRejected(
      db,
      async () => {
        await asRole(db, 'authenticated', CREATOR_ID)
        await db.query(`SELECT * FROM blp_carryover`)
      },
      'permission denied for table blp_carryover',
    )
  })
})

describe('needs are ranked only in Discovery', () => {
  const saveNeed = (listId: string) =>
    db.query(`SELECT public.save_submission_items($1, $2::jsonb)`, [
      listId,
      JSON.stringify([{ loot_item_id: NEEDS.trinketHealing.id, rank: 50, slot: 1 }]),
    ])

  it('refuses a save from a tab that was open before the switch, with words for the raider', async () => {
    const error = await expectRejected(
      db,
      async () => {
        await runSwitch()
        await asRole(db, 'authenticated', RAIDER_A_USER)
        await saveNeed(LIST_A)
      },
      MSG_STALE_NEED,
    )
    expect(error.code).toBe('23514')
  })

  it('refuses the service role too, and still allows a need in a Discovery tier and an item in any tier', async () => {
    await expectRejected(
      db,
      async () => {
        await runSwitch()
        await db.query(`INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 50, 1)`, [
          LIST_A,
          NEEDS.trinketHealing.id,
        ])
      },
      MSG_STALE_NEED,
    )
    await inTx(async () => {
      await db.query(
        `INSERT INTO loot_submission_items (submission_id, loot_item_id, rank, slot) VALUES ($1, $2, 48, 1), ($1, $3, 40, 1)`,
        [LIST_A, NEEDS.offHand.id, CLASSIC_ITEM],
      )
    })
  })

  it('still refuses a plain mode change while a need is ranked, for every role', async () => {
    const leave = () => db.query(`UPDATE raid_tiers SET list_mode = 'known' WHERE id = $1`, [TIER_ONE_ID])
    await expectRejected(db, leave, MSG_CANNOT_LEAVE)
    await resetRole(db)
  })
})
