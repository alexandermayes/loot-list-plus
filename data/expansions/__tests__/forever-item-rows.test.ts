import { describe, expect, it } from 'vitest'
import { CLASS_PROFICIENCIES } from '@/data/class-proficiencies'
import { allForeverItemRows, toItemRow } from '@/data/expansions/forever/item-rows'
import type { RaidLootItem } from '@/data/expansions/forever/raid-loot'
import { getTokenClasses } from '@/data/token-class-mapping'
import { getBossOrder } from '@/utils/bossOrder'

const row = (overrides: Partial<RaidLootItem>) =>
  toItemRow({ id: 1, name: 'Test', itemLevel: 65, slot: null, type: null, classes: [], ...overrides }, 'Chillhowl')

describe('toItemRow', () => {
  it.each([
    [{ slot: 'Chest', type: 'Mail' }, { slot: 'Chest', armorType: 'Mail', weaponType: null }],
    [{ slot: 'One-Hand', type: 'Axe' }, { slot: 'One-Hand', weaponType: 'One-Handed Axe' }],
    [{ slot: 'Main Hand', type: 'Sword' }, { slot: 'Main Hand', weaponType: 'One-Handed Sword' }],
    [{ slot: 'Two-Hand', type: 'Mace' }, { slot: 'Two-Hand', weaponType: 'Two-Handed Mace' }],
    [{ slot: 'Two-Hand', type: 'Polearm' }, { slot: 'Two-Hand', weaponType: 'Polearm' }],
    [{ slot: 'Off Hand', type: 'Shield' }, { slot: 'Off Hand', weaponType: 'Shield', armorType: null }],
    [{ slot: 'Ranged', type: 'Wand' }, { slot: 'Ranged', weaponType: 'Wand' }],
    [{ slot: 'Trinket' }, { slot: 'Trinket', armorType: null, weaponType: null, classes: [] }],
    [{ slot: 'Relic', type: 'Totem' }, { slot: 'Totem', weaponType: null, classes: ['Shaman'] }],
    [{ name: 'Corrupted Helm of the Warden', classes: ['Hunter', 'Mage', 'Druid'] }, { slot: 'Token', classes: ['Hunter', 'Mage', 'Druid'] }],
    [{ name: 'Plans: Greenhammer' }, { slot: 'Recipe' }],
    [{ name: 'Codex: Prayer of Fortitude II', classes: ['Priest'] }, { slot: 'Book', classes: ['Priest'] }],
    [{ name: 'Tome of Frost Ward V', classes: ['Mage'] }, { slot: 'Book' }],
    [{ name: 'Onyxia Hide Backpack' }, { slot: 'Bag' }],
    [{ name: 'Gray Druid Moose Mount' }, { slot: 'Mount' }],
    [{ name: 'Mossmane Groverunner' }, { slot: 'Mount' }],
    [{ name: 'Head of Onyxia' }, { slot: 'Quest' }],
  ] as const)('%o', (overrides, expected) => {
    expect(row(overrides as unknown as Partial<RaidLootItem>)).toMatchObject(expected)
  })
})

describe('the committed drops', () => {
  const rows = allForeverItemRows()

  it('gives every armor piece and weapon a type the class rules know', () => {
    const armorSlots = ['Head', 'Shoulder', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet']
    const weaponSlots = ['Main Hand', 'Off Hand', 'One-Hand', 'Two-Hand', 'Ranged', 'Thrown']
    expect(rows.filter(r => armorSlots.includes(r.slot) && r.armorType === null).map(r => r.name)).toEqual([])
    expect(rows.filter(r => weaponSlots.includes(r.slot) && r.weaponType === null).map(r => r.name)).toEqual([])
    expect(rows.filter(r => r.slot === 'Relic').map(r => r.name)).toEqual([])
  })

  it('holds every recipe as a recipe, not as the gear it makes', () => {
    const recipes = rows.filter(r => /^(?:Plans|Pattern|Schematic|Formula|Recipe): /.test(r.name))
    expect(recipes.length).toBeGreaterThanOrEqual(8)
    for (const recipe of recipes) {
      expect(recipe, recipe.name).toMatchObject({ slot: 'Recipe', armorType: null, weaponType: null, classes: [] })
    }
  })

  it('names only real classes, and the token rule matches the tooltips', () => {
    expect(rows.flatMap(r => r.classes).filter(name => !(name in CLASS_PROFICIENCIES))).toEqual([])
    const tokens = rows.filter(r => r.slot === 'Token')
    expect(tokens.length).toBeGreaterThanOrEqual(12)
    for (const token of tokens) {
      expect([...(getTokenClasses(token.name) ?? [])].sort(), token.name).toEqual([...token.classes].sort())
    }
  })

  it('sorts every boss before the unknown-name fallback', () => {
    expect([...new Set(rows.map(r => r.bossName))].filter(name => getBossOrder(name) === 999)).toEqual([])
  })
})
