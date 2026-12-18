import { describe, it, expect } from 'vitest'
import { bossNames, filterLootItems, splitRaidersByPresence } from '../record-loot'
import type { AttendanceStatus, LootItem, Member } from '../types'

function item(name: string, boss: string): LootItem {
  return { id: name, name, wowhead_id: 1, boss_name: boss, raid_tier_id: 't1' }
}

function member(id: string): Member {
  return {
    character_id: id,
    user_id: `u-${id}`,
    character_name: id,
    class_name: 'Mage',
    class_color: '#69ccf0',
    role: 'Member',
  }
}

function status(overrides: Partial<AttendanceStatus>): AttendanceStatus {
  return {
    signed_up: false,
    attended: false,
    no_call_no_show: false,
    was_late: false,
    was_benched: false,
    ...overrides,
  }
}

const ITEMS = [
  item('Perdition\'s Blade', 'Ragnaros'),
  item('Azuresong Mageblade', 'Golemagg the Incinerator'),
  item('Band of Sulfuras', 'Ragnaros'),
  item('Lost Trinket', '  '),
]

describe('bossNames', () => {
  it('lists each boss once, A to Z, without blanks', () => {
    expect(bossNames(ITEMS)).toEqual(['Golemagg the Incinerator', 'Ragnaros'])
  })

  it('is empty for an empty loot table', () => {
    expect(bossNames([])).toEqual([])
  })
})

describe('filterLootItems', () => {
  it('returns every item with no boss and no search', () => {
    expect(filterLootItems(ITEMS, '', '')).toHaveLength(4)
  })

  it('keeps one boss\'s items', () => {
    expect(filterLootItems(ITEMS, 'Ragnaros', '').map((i) => i.name)).toEqual([
      'Perdition\'s Blade',
      'Band of Sulfuras',
    ])
  })

  it('searches item names without regard to case or outer spaces', () => {
    expect(filterLootItems(ITEMS, '', '  BLADE ').map((i) => i.name)).toEqual([
      'Perdition\'s Blade',
      'Azuresong Mageblade',
    ])
  })

  it('applies the boss and the search together', () => {
    expect(filterLootItems(ITEMS, 'Ragnaros', 'blade').map((i) => i.name)).toEqual([
      'Perdition\'s Blade',
    ])
  })
})

describe('splitRaidersByPresence', () => {
  const members = [member('a'), member('b'), member('c'), member('d'), member('e')]

  it('puts attended, late and standby raiders first, in roster order', () => {
    const split = splitRaidersByPresence(members, {
      a: status({ attended: true }),
      b: status({ no_call_no_show: true }),
      c: status({ attended: true, was_late: true }),
      d: status({ was_benched: true }),
    })
    expect(split.present.map((m) => m.character_id)).toEqual(['a', 'c', 'd'])
    expect(split.others.map((m) => m.character_id)).toEqual(['b', 'e'])
  })

  it('treats everyone as not present when no attendance is recorded', () => {
    const split = splitRaidersByPresence(members, undefined)
    expect(split.present).toEqual([])
    expect(split.others).toHaveLength(5)
  })
})
