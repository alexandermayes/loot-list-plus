import { describe, expect, it } from 'vitest'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import itemsFile from '@/data/expansions/forever/reference/raid-loot-items.json'
import {
  BOSS_ALSO_KNOWN_AS,
  FOREVER_DROPS,
  FOREVER_UNPLACED_DROPS,
  TRASH_KEY,
  describeItem,
  raidLootFor,
  slotGroupOf,
  type RaidLootItem,
} from '@/data/expansions/forever/raid-loot'
import { getItemIconUrl } from '@/data/item-icons'

const raidNamed = (name: string) => {
  const raid = FOREVER_MANIFEST.raids.find(r => r.name === name)
  if (!raid) throw new Error(`no raid ${name}`)
  return raid
}
const item = (overrides: Partial<RaidLootItem>): RaidLootItem => ({
  id: 1, name: 'Test', itemLevel: 65, slot: null, type: null, classes: [], ...overrides,
})

describe('Forever raid loot data', () => {
  const allIds = Object.values(FOREVER_DROPS).flatMap(raid => Object.values(raid).flat())

  it('names only raids and bosses the manifest has', () => {
    for (const [raidName, bosses] of Object.entries(FOREVER_DROPS)) {
      const keys = new Set([...raidNamed(raidName).bosses.map(boss => boss.key), TRASH_KEY])
      expect(Object.keys(bosses).filter(key => !keys.has(key)), raidName).toEqual([])
    }
    const bossKeys = new Set(FOREVER_MANIFEST.raids.flatMap(raid => raid.bosses.map(boss => boss.key)))
    expect(Object.keys(BOSS_ALSO_KNOWN_AS).filter(key => !bossKeys.has(key))).toEqual([])
  })

  it('lists each item under one boss, in a second raid only as trash, with details and an icon', () => {
    const raidsListing = (id: number) =>
      Object.values(FOREVER_DROPS).filter(bosses => Object.values(bosses).some(ids => ids.includes(id))).length
    for (const [raidName, bosses] of Object.entries(FOREVER_DROPS)) {
      const ids = Object.values(bosses).flat()
      expect(new Set(ids).size, raidName).toBe(ids.length)
      // Recipes and other trash drops fall in more than one raid; a boss drop does not.
      const bossIds = Object.entries(bosses).flatMap(([key, list]) => (key === TRASH_KEY ? [] : list))
      expect(bossIds.filter(id => raidsListing(id) > 1), raidName).toEqual([])
    }
    // Equal both ways: an id without details would vanish from the page, and
    // details without a boss mean the list was edited without a refresh.
    expect(itemsFile.items.map(({ id }) => id)).toEqual([...new Set(allIds)].sort((a, b) => a - b))
    expect(allIds.filter(id => !getItemIconUrl(id))).toEqual([])
  })

  // The daily tracker edits the list, so nothing here may pin how many drops or
  // which items there are, only what must always hold.
  it('has drops for every boss, trash in the raids that have it, and reports an empty boss', () => {
    for (const raid of FOREVER_MANIFEST.raids) expect(raidLootFor(raid).unreported, raid.name).toEqual([])
    expect(raidLootFor(raidNamed('Barrow Deeps')).trash.length).toBeGreaterThan(0)
    expect(raidLootFor(raidNamed('Hyjal Summit')).trash.length).toBeGreaterThan(0)

    const raid = { ...raidNamed('Barrow Deeps'), bosses: [{ ...raidNamed('Barrow Deeps').bosses[0], key: 'new-boss' }] }
    expect(raidLootFor(raid).unreported.map(boss => boss.key)).toEqual(['new-boss'])
  })

  it('keeps the unplaced ids off the drop list', () => {
    const unplaced = Object.values(FOREVER_UNPLACED_DROPS).flat()
    expect(unplaced.filter(id => allIds.includes(id))).toEqual([])
  })

  it('puts every equippable item in a slot group', () => {
    const stray = itemsFile.items.filter(i => i.slot !== null && slotGroupOf(i) === 'Other')
    expect(stray.map(i => `${i.name}: ${i.slot}`)).toEqual([])
  })

  // regression: the glove and legging tokens had no slot group, so choosing
  // Hands or Legs on the raid loot page left them out.
  it('puts every tier token under the slot it becomes, and says so', () => {
    const tokens = itemsFile.items.filter(i => /^Corrupted .+ of the (?:Harbinger|Sentinel|Warden)$/.test(i.name))
    expect(new Set(tokens.map(slotGroupOf))).toEqual(new Set(['Head', 'Shoulder', 'Chest', 'Hands', 'Legs', 'Feet']))
    expect(tokens.filter(i => !describeItem(i).startsWith(`${slotGroupOf(i)} token: `)).map(i => i.name)).toEqual([])
  })
})

describe('slotGroupOf and describeItem', () => {
  it.each([
    [{ slot: 'Chest', type: 'Mail' }, 'Chest', 'Mail Chest'],
    [{ slot: 'Back' }, 'Back', 'Back'],
    [{ slot: 'Two-Hand', type: 'Staff' }, 'Weapon', 'Two-Hand Staff'],
    [{ slot: 'Off Hand', type: 'Fist Weapon' }, 'Weapon', 'Off Hand Fist Weapon'],
    [{ slot: 'Off Hand', type: 'Shield' }, 'Off hand', 'Shield'],
    [{ slot: 'Held In Off-hand' }, 'Off hand', 'Held In Off-hand'],
    [{ slot: 'Ranged', type: 'Bow' }, 'Ranged', 'Bow'],
    [{ slot: 'Thrown', type: 'Thrown' }, 'Ranged', 'Thrown'],
    [{ slot: 'Waist', type: 'Plate', classes: ['Warrior'] }, 'Waist', 'Plate Waist: Warrior'],
    [{ name: 'Corrupted Pauldrons of the Warden', classes: ['Hunter', 'Mage'] }, 'Shoulder', 'Shoulder token: Hunter, Mage'],
    [{ name: 'Tome of Frost Ward V', classes: ['Mage'] }, 'Other', 'Mage'],
    [{ name: 'Head of Onyxia' }, 'Other', ''],
  ] as const)('%o', (overrides, group, line) => {
    const subject = item({ ...overrides, classes: 'classes' in overrides ? [...overrides.classes] : [] })
    expect(slotGroupOf(subject)).toBe(group)
    expect(describeItem(subject)).toBe(line)
  })
})
