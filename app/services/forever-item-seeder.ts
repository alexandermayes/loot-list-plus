/**
 * Forever item seeder: gives a Forever raid tier a loot_items row for every
 * known drop, so a guild can record, import and (in a Known tier) rank it.
 *
 * Insert only. A row that is already there is never updated, renamed or moved,
 * so an officer's classification, notes and availability stay as they were. An
 * item is matched by its Wowhead id inside the tier, hidden rows included, so
 * an item an officer turned off is not added a second time.
 *
 * loot_items has no unique index on (raid_tier_id, wowhead_id), so like the tier
 * sync this is read-then-insert: two runs at the same moment could both insert.
 * The callers are guild creation and the owner-run sync script (D-08).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { foreverItemRows, type ForeverItemRow } from '@/data/expansions/forever/item-rows'
import type { ManifestRaid } from '@/domain/expansion/manifest-schema'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'

export interface ItemRowInsert {
  raid_tier_id: string
  kind: 'item'
  name: string
  boss_name: string
  item_slot: string
  wowhead_id: number
  armor_type: string | null
  weapon_type: string | null
  classification: 'Unlimited'
  allocation_cost: 0
  is_available: true
  roles: string[]
}

export interface ItemSeedTier {
  id: string
  raid: ManifestRaid
}

type ItemIdsByTier = ReadonlyMap<string, ReadonlySet<number>>

/** Pure: the rows still missing, in tier order, then encounter order. */
export function planItemRows(
  tiers: readonly ItemSeedTier[],
  existingIdsByTier: ItemIdsByTier
): Array<{ insert: ItemRowInsert; source: ForeverItemRow }> {
  return tiers.flatMap(({ id, raid }) =>
    foreverItemRows(raid)
      .filter(row => !existingIdsByTier.get(id)?.has(row.wowheadId))
      .map(row => ({
        source: row,
        insert: {
          raid_tier_id: id,
          kind: 'item',
          name: row.name,
          boss_name: row.bossName,
          item_slot: row.slot,
          wowhead_id: row.wowheadId,
          armor_type: row.armorType,
          weapon_type: row.weaponType,
          classification: 'Unlimited',
          allocation_cost: 0,
          is_available: true,
          roles: [],
        },
      }))
  )
}

/** Wowhead ids each tier already holds. A failed read throws. */
export async function readItemIdsByTier(
  supabase: SupabaseClient,
  tierIds: readonly string[]
): Promise<Map<string, Set<number>>> {
  const ids = new Map<string, Set<number>>()
  if (tierIds.length === 0) return ids

  const rows = await selectAllPagesOrThrow<{ id: string; raid_tier_id: string; wowhead_id: number | null }>(
    'loot_items wowhead ids',
    (start, end) =>
      supabase
        .from('loot_items')
        .select('id, raid_tier_id, wowhead_id')
        .eq('kind', 'item')
        .in('raid_tier_id', [...tierIds])
        .order('id', { ascending: true })
        .range(start, end)
  )
  for (const row of rows) {
    if (row.wowhead_id === null) continue
    const held = ids.get(row.raid_tier_id) ?? new Set<number>()
    held.add(row.wowhead_id)
    ids.set(row.raid_tier_id, held)
  }
  return ids
}

/**
 * Inserts the missing drops, then the class rows of the tier tokens among them,
 * which is how every other expansion stores a token (loot brackets read them).
 * If the class rows fail, the tokens just inserted are taken out again: a rerun
 * skips an item that exists, so it would never come back to finish them.
 */
export async function seedItemRows(
  supabase: SupabaseClient,
  tiers: readonly ItemSeedTier[],
  existingIdsByTier: ItemIdsByTier
): Promise<number> {
  const planned = planItemRows(tiers, existingIdsByTier)
  if (planned.length === 0) return 0

  const { data, error } = await supabase
    .from('loot_items')
    .insert(planned.map(({ insert }) => insert))
    .select('id, wowhead_id')
  if (error) throw new Error(`Failed to insert Forever items: ${error.message}`)

  const classesById = new Map(
    planned.filter(({ source }) => source.slot === 'Token').map(({ source }) => [source.wowheadId, source.classes])
  )
  const tokens = ((data ?? []) as Array<{ id: string; wowhead_id: number }>).filter(row =>
    classesById.has(row.wowhead_id)
  )
  if (tokens.length === 0) return planned.length

  try {
    const { data: classRows, error: classError } = await supabase.from('wow_classes').select('id, name')
    if (classError) throw new Error(classError.message)
    const classIdByName = new Map(
      ((classRows ?? []) as Array<{ id: string; name: string }>).map(row => [row.name, row.id])
    )

    const entries = tokens.flatMap(token =>
      (classesById.get(token.wowhead_id) ?? []).map(name => {
        const classId = classIdByName.get(name)
        if (classId === undefined) throw new Error(`wow_classes has no row named ${name}`)
        return { loot_item_id: token.id, class_id: classId, spec_id: null, spec_type: 'primary' }
      })
    )
    const { error: insertError } = await supabase.from('loot_item_classes').insert(entries)
    if (insertError) throw new Error(insertError.message)
  } catch (cause) {
    const { error: undoError } = await supabase
      .from('loot_items')
      .delete()
      .in('id', tokens.map(token => token.id))
    const reason = cause instanceof Error ? cause.message : String(cause)
    throw new Error(
      `Failed to set the classes of the Forever tier tokens: ${reason}` +
        (undoError ? `. Removing those tokens failed too: ${undoError.message}` : '')
    )
  }
  return planned.length
}
