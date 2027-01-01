/**
 * What each WoW Forever boss drops. Read by the raid loot view, and by
 * item-rows.ts, which turns it into the rows every Forever guild holds.
 * Client-safe, but the details file is large, so load it lazily.
 *
 * The game files hide raid drops, so which boss drops what comes from player
 * reports. The first lists were entered by hand from Method (2026-12-14 and
 * 2026-12-16) and Conquest Capped (2026-12-12) and checked against the "Dropped
 * by" line on Wowhead. Since then scripts/expansions/track-raid-loot.ts checks
 * That's My BIS's published Forever table every day and opens a pull request
 * when something changed. To add a drop by hand, edit
 * reference/raid-loot-drops.json and run `npm run loot:forever`.
 *
 * Eight boss drops the feed does not have were added by hand from Method on
 * 2026-12-30, after raiders reported them missing. The tracker now also looks
 * for unlisted epics on Wowhead, which had all eight.
 *
 * Legplates of Predatory Instinct is under Council of Thorns although the feed
 * says Tracker Stillwind: Method lists it there, and Wowhead has it dropping from
 * Mave Whisperwind, one of the council (checked 2026-12-31).
 *
 * Profession recipes drop off trash in Hyjal Summit and Barrow Deeps alike. 17
 * that the feed lists in only one of the two were added to the other's trash by
 * hand, from the "Dropped by" lists on Wowhead (checked 2026-12-21). The
 * tracker keeps them, because it never takes a drop away.
 */
import type { ManifestBoss, ManifestRaid } from '@/domain/expansion/manifest-schema'
import dropsFile from '@/data/expansions/forever/reference/raid-loot-drops.json'
import itemsFile from '@/data/expansions/forever/reference/raid-loot-items.json'

/** Key for drops that come from the raid's trash, not a boss. */
export const TRASH_KEY = 'trash'

/**
 * Manifest raid name, then manifest boss key, then item ids. The daily tracker
 * (scripts/expansions/track-raid-loot.ts) edits the file behind this.
 */
export const FOREVER_DROPS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = dropsFile.raids

/**
 * Likely raid drops nobody has tied to a boss yet, by raid, or under "Unknown
 * raid". They stay off every page and out of every guild until the tracker can
 * place them.
 */
export const FOREVER_UNPLACED_DROPS: Readonly<Record<string, readonly number[]>> = dropsFile.unplaced

/**
 * The boss raiders see, where the game names the encounter after something
 * else. Guides and Wowhead list these by the character.
 */
export const BOSS_ALSO_KNOWN_AS: Readonly<Record<string, string>> = {
  'torment-of-the-sayaad': 'Ravus and Darlissa',
  'priestess-of-the-eclipse': 'Anara Chillwind',
  'the-restoration-of-alaro': 'Elder Minderel',
}

export interface RaidLootItem {
  id: number
  name: string
  itemLevel: number
  /** As the tooltip words it, such as "Two-Hand"; null for quest items, tomes and tokens. */
  slot: string | null
  /** Armor or weapon type, such as "Mail" or "Polearm". */
  type: string | null
  /** Classes the item is locked to; empty when any class can use it. */
  classes: string[]
}

export const SLOT_GROUPS = [
  'Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet',
  'Finger', 'Trinket', 'Weapon', 'Off hand', 'Ranged', 'Relic', 'Other',
] as const
export type SlotGroup = (typeof SLOT_GROUPS)[number]

// Tier tokens carry no slot of their own; the name says which piece they become.
const TOKEN_SLOTS: ReadonlyArray<readonly [RegExp, SlotGroup]> = [
  [/^Corrupted Helm of the /, 'Head'],
  [/^Corrupted Pauldrons of the /, 'Shoulder'],
  [/^Corrupted Chestguard of the /, 'Chest'],
  [/^Corrupted Gloves of the /, 'Hands'],
  [/^Corrupted Leggings of the /, 'Legs'],
  [/^Corrupted Boots of the /, 'Feet'],
]

function tokenSlot(item: RaidLootItem): SlotGroup | null {
  return TOKEN_SLOTS.find(([pattern]) => pattern.test(item.name))?.[1] ?? null
}

export function slotGroupOf(item: RaidLootItem): SlotGroup {
  switch (item.slot) {
    case null:
      return tokenSlot(item) ?? 'Other'
    case 'Main Hand':
    case 'One-Hand':
    case 'Two-Hand':
      return 'Weapon'
    case 'Off Hand':
      return item.type === 'Shield' ? 'Off hand' : 'Weapon'
    case 'Held In Off-hand':
      return 'Off hand'
    case 'Thrown':
      return 'Ranged'
    default:
      return SLOT_GROUPS.find(group => group === item.slot) ?? 'Other'
  }
}

const ARMOR_TYPES = new Set(['Cloth', 'Leather', 'Mail', 'Plate'])
const HAND_SLOTS = new Set(['Main Hand', 'Off Hand', 'One-Hand', 'Two-Hand'])

function kindOf(item: RaidLootItem): string {
  const { slot, type } = item
  if (slot === null) {
    const token = tokenSlot(item)
    return token ? `${token} token` : ''
  }
  if (type === null) return slot
  if (ARMOR_TYPES.has(type)) return `${type} ${slot}`
  // "Bow" and "Shield" already say where the item goes.
  return HAND_SLOTS.has(slot) && type !== 'Shield' ? `${slot} ${type}` : type
}

/** One line under the item name, such as "Mail Chest" or "Head token: Rogue, Priest". */
export function describeItem(item: RaidLootItem): string {
  return [kindOf(item), item.classes.join(', ')].filter(Boolean).join(': ')
}

const ITEMS = new Map<number, RaidLootItem>(itemsFile.items.map(item => [item.id, item]))

/** The day the details were last read from Wowhead, as YYYY-MM-DD. */
export const RAID_LOOT_CHECKED_ON: string = itemsFile.fetchedAt.slice(0, 10)

export interface RaidLoot {
  /** Bosses with known drops, in encounter order. */
  bosses: Array<{ boss: ManifestBoss; items: RaidLootItem[] }>
  trash: RaidLootItem[]
  /** Bosses nobody has reported a drop for yet. */
  unreported: ManifestBoss[]
}

export function raidLootFor(raid: ManifestRaid): RaidLoot {
  const drops = FOREVER_DROPS[raid.name] ?? {}
  const itemsFor = (key: string) =>
    (drops[key] ?? []).flatMap(id => ITEMS.get(id) ?? []).sort(bySlotThenName)

  const bosses = raid.bosses.map(boss => ({ boss, items: itemsFor(boss.key) }))
  return {
    bosses: bosses.filter(({ items }) => items.length > 0),
    trash: itemsFor(TRASH_KEY),
    unreported: bosses.filter(({ items }) => items.length === 0).map(({ boss }) => boss),
  }
}

function bySlotThenName(a: RaidLootItem, b: RaidLootItem): number {
  return (
    SLOT_GROUPS.indexOf(slotGroupOf(a)) - SLOT_GROUPS.indexOf(slotGroupOf(b)) ||
    a.name.localeCompare(b.name)
  )
}
