/**
 * What each WoW Forever boss drops, for the read-only raid loot view.
 *
 * Nothing here can be ranked or awarded: Forever lists are made of needs until
 * raiders can swap them for items (KNOWN-01). Client-safe, but the details file
 * is large, so load it lazily.
 *
 * Which boss drops what comes from player reports: Method's phase 1 list
 * (2026-12-14) and Conquest Capped's (2026-12-12), checked against the "Dropped
 * by" line on Wowhead. The three never disagreed on a boss. The game files hold
 * the item ids but no drop tables, so this list is edited by hand, then
 * `npm run loot:forever` refreshes the details.
 */
import type { ManifestBoss, ManifestRaid } from '@/domain/expansion/manifest-schema'
import itemsFile from '@/data/expansions/forever/reference/raid-loot-items.json'

/** Key for drops that come from the raid's trash, not a boss. */
export const TRASH_KEY = 'trash'

/** Manifest raid name, then manifest boss key, then item ids. */
export const FOREVER_DROPS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  'Barrow Deeps': {
    chillhowl: [
      278615, 278607, 18204, 278657, 279493, 278616, 278611, 278656, 278555, 278666, 277172,
    ],
    'well-of-sorrow': [
      278929, 278933, 278931, 278928, 279495, 278932, 278930, 278927, 278661, 278667, 277178,
    ],
    amethrax: [
      278914, 278662, 279494, 278918, 278663, 278920, 278919, 278921, 278614, 278658, 277179,
    ],
    'khalith-the-dreadspinner': [
      278936, 278942, 278935, 278938, 278659, 278934, 279496, 278939, 278664, 277174, 278660,
    ],
    'elder-tangleclaw': [
      278960, 278959, 278962, 278947, 279497, 278958, 278961, 278669, 278668, 278963, 277175,
    ],
  },
  'Hyjal Summit': {
    'bandalar-summit-guardian': [
      278206, 278212, 278215, 278509, 278207, 278210, 278213, 278205, 278496, 278204, 278513,
      278203, 278211, 278214, 278519, 278208, 278209, 278202, 18202,
    ],
    'old-gloomlurker': [
      278417, 278421, 278425, 278514, 278420, 278422, 278508, 278413, 278510, 278418, 278416,
      278424, 278414, 278503, 278426, 278419, 278227, 278226,
    ],
    'time-lost-battalion': [
      278258, 278263, 278526, 278539, 278259, 278255, 278257, 278264, 278256, 279489, 278268,
      278520, 278267, 278254, 278266, 278498, 278269, 278218, 278260,
    ],
    'sylvestris-and-stormwraith': [
      278280, 278273, 278546, 278298, 278297, 278275, 278296, 278499, 278537, 278277, 278272,
      278295, 278294, 278274, 278547, 18203, 278220, 278219, 278278,
    ],
    'priestess-of-the-eclipse': [
      278302, 278524, 278538, 279487, 278299, 278307, 278500, 278300, 278310, 278308, 278303,
      278309, 278306, 278301, 278311, 278304, 278221, 278305,
    ],
    'the-restoration-of-alaro': [
      278318, 278313, 278315, 278323, 278312, 278317, 278541, 278314, 278544, 278542, 278321,
      278322, 278320, 278319, 278501, 278480, 278316, 278222,
    ],
    'tracker-stillwind': [
      279042, 279041, 279040, 278451, 278410, 278412, 278502, 278390, 278389, 278411, 278224,
      16665,
    ],
    'ancient-of-decay': [
      278247, 279484, 278237, 278271, 278270, 278236, 278251, 279486, 278250, 279485, 278239,
      278497, 278240, 272403, 278248, 278511, 278238, 278253, 278217, 278216,
    ],
    'gharalis-the-abyssal': [
      278432, 278504, 278442, 278431, 278434, 278435, 278545, 278430, 278438, 278428, 279491,
      278436, 279492, 278439, 278433, 280206, 278228, 278440,
    ],
    'kathris-the-haunted': [
      279030, 279029, 279028, 278450, 278453, 278449, 278505, 278445, 278474, 278463, 278229,
    ],
    'council-of-thorns': [
      278457, 279490, 278458, 278407, 278408, 279488, 278443, 278455, 278409, 278456, 278506,
      278454, 278447,
    ],
    'nythus-the-dreambound': [
      278475, 278441, 278394, 278429, 278473, 278507, 278464, 278448, 278395, 278461, 266151,
      278405,
    ],
    'the-wild-king': [
      279026, 279025, 279024, 278488, 279482, 278481, 280205, 280210, 280211, 280209, 278486,
      280213, 291869, 278487, 280207, 278477, 278427,
    ],
    trash: [
      279515, 279514, 279517, 279516, 279518, 279513,
    ],
  },
  "Onyxia's Lair": {
    onyxia: [
      279033, 279032, 279031, 18205, 278550, 17078, 279047, 278549, 278552, 278548, 278553,
      18813, 17064, 17068, 228162, 228166, 278551, 17075, 17067, 228165, 22890, 22891, 21106,
      18423, 18705, 17966,
    ],
  },
}

/**
 * The boss raiders see, where the game names the encounter after something
 * else. Guides and Wowhead list these two by the character.
 */
export const BOSS_ALSO_KNOWN_AS: Readonly<Record<string, string>> = {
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
