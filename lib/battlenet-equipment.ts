import { SLOT_MAPPING, readEquippedItemLevel } from '@/lib/battlenet'

// Battle.net returns a localized string as plain text or as an object with
// locale keys (e.g. { en_US: "Helm", es_MX: "Yelmo" }).
type LocalizedString = string | Record<string, string>

/**
 * One item of GET /profile/wow/character/{realm}/{name}/equipment. The item's
 * name sits beside `item`, not inside it: `item` holds only an id and a link.
 */
export interface BattlenetEquippedItem {
  slot: { type: string }
  item: { id: number }
  name?: LocalizedString
  enchantments?: Array<{ enchantment_id: number }>
  sockets?: Array<{ item?: { id: number } }>
  level?: { value: number }
}

export interface BattlenetEquipmentResponse {
  equipped_items?: BattlenetEquippedItem[]
}

export interface EquippedItemRow {
  character_id: string
  slot: string
  wowhead_id: number
  item_name: string | null
  enchant_id: number | null
  gem_ids: number[] | null
  item_level: number | null
}

/** Null when Battle.net sends no name: a missing name must not fail the whole sync. */
function readItemName(name: LocalizedString | undefined): string | null {
  if (!name) return null
  if (typeof name === 'string') return name
  return name.en_US || name.en_GB || Object.values(name)[0] || null
}

/**
 * character_equipped_items rows for a Battle.net equipment response, for the
 * slots we track. The profile level wins, else the Game Data base level. Used
 * by gear sync, import and link; build the rows before deleting saved gear.
 */
export function toEquippedItemRows(
  characterId: string,
  items: readonly BattlenetEquippedItem[],
  baseLevels: ReadonlyMap<number, number>,
): EquippedItemRow[] {
  return items
    .filter((item) => !!SLOT_MAPPING[item.slot.type])
    .map((item) => ({
      character_id: characterId,
      slot: SLOT_MAPPING[item.slot.type],
      wowhead_id: item.item.id,
      item_name: readItemName(item.name),
      enchant_id: item.enchantments?.[0]?.enchantment_id || null,
      gem_ids: item.sockets?.map((s) => s.item?.id).filter((id): id is number => !!id) || null,
      item_level: readEquippedItemLevel(item) ?? baseLevels.get(item.item.id) ?? null,
    }))
}
