/**
 * The known Forever drops in the words the loot_items table and the class rules
 * use. Wowhead's tooltip words differ from the ones the other expansions are
 * stored with ("Axe" against "One-Handed Axe", no slot at all for a tier
 * token), so every conversion lives here.
 *
 * Pure. Loads the details file, so keep it out of client bundles.
 */
import type { ArmorType, WeaponType, WowClassName } from '@/data/class-proficiencies'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import { raidLootFor, type RaidLootItem } from '@/data/expansions/forever/raid-loot'
import type { ManifestRaid } from '@/domain/expansion/manifest-schema'

/** The boss_name trash drops carry in every expansion. */
export const TRASH_BOSS_NAME = 'Trash'

export interface ForeverItemRow {
  wowheadId: number
  name: string
  bossName: string
  slot: string
  armorType: ArmorType | null
  weaponType: WeaponType | null
  /** Classes that can use it; empty when any class can. */
  classes: readonly WowClassName[]
}

const ARMOR_TYPES: ReadonlySet<string> = new Set<ArmorType>(['Cloth', 'Leather', 'Mail', 'Plate'])

// Types the tooltip names without saying how many hands they take.
const HANDED_TYPES: ReadonlySet<string> = new Set(['Axe', 'Mace', 'Sword'])

const PLAIN_WEAPON_TYPES: ReadonlySet<string> = new Set<WeaponType>([
  'Dagger', 'Fist Weapon', 'Polearm', 'Staff', 'Bow', 'Crossbow', 'Gun', 'Thrown', 'Wand', 'Shield',
])

// The tooltip of a relic does not carry a "Classes:" line.
const RELIC_CLASS: Readonly<Record<string, WowClassName>> = {
  Idol: 'Druid',
  Libram: 'Paladin',
  Totem: 'Shaman',
}

// Items with no slot on the tooltip, by what their name says they are.
const SLOTLESS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Corrupted (?:Helm|Pauldrons|Chestguard|Boots|Gloves|Leggings|Bracers|Belt) of the |^Mature Black Dragon Sinew$/, 'Token'],
  [/^(?:Plans|Pattern|Schematic|Formula|Recipe): /, 'Recipe'],
  [/^(?:Tome|Grimoire|Codex|Tablet|Libram) of |^(?:Book|Codex|Tome|Grimoire): /, 'Book'],
  [/ (?:Backpack|Bag|Satchel|Sack)$/, 'Bag'],
  [/ Mount$|^Mossmane Groverunner$/, 'Mount'],
]

function slotOf(item: RaidLootItem): string {
  if (item.slot === null) return SLOTLESS.find(([pattern]) => pattern.test(item.name))?.[1] ?? 'Quest'
  if (item.slot === 'Relic' && item.type !== null && item.type in RELIC_CLASS) return item.type
  return item.slot
}

function weaponTypeOf({ slot, type }: RaidLootItem): WeaponType | null {
  if (type === null) return null
  if (HANDED_TYPES.has(type)) {
    return `${slot === 'Two-Hand' ? 'Two' : 'One'}-Handed ${type}` as WeaponType
  }
  return PLAIN_WEAPON_TYPES.has(type) ? (type as WeaponType) : null
}

export function toItemRow(item: RaidLootItem, bossName: string): ForeverItemRow {
  const relicClass = item.slot === 'Relic' && item.type !== null ? RELIC_CLASS[item.type] : undefined
  return {
    wowheadId: item.id,
    name: item.name,
    bossName,
    slot: slotOf(item),
    armorType: item.type !== null && ARMOR_TYPES.has(item.type) ? (item.type as ArmorType) : null,
    weaponType: weaponTypeOf(item),
    classes: item.classes.length > 0 ? (item.classes as WowClassName[]) : relicClass ? [relicClass] : [],
  }
}

/** Every known drop of one raid, bosses in encounter order, then trash. */
export function foreverItemRows(raid: ManifestRaid): ForeverItemRow[] {
  const { bosses, trash } = raidLootFor(raid)
  return [
    ...bosses.flatMap(({ boss, items }) => items.map(item => toItemRow(item, boss.name))),
    ...trash.map(item => toItemRow(item, TRASH_BOSS_NAME)),
  ]
}

export function allForeverItemRows(): ForeverItemRow[] {
  return FOREVER_MANIFEST.raids.flatMap(foreverItemRows)
}
