import { describe, expect, it } from 'vitest'
import { diffAttendance, diffLoot, lootToText, numberNewAwards } from '../import-diff'
import type { LootItem, RaidLootEntry } from '../types'

const award = (id: string, item: number | null, name: string, extra: Partial<RaidLootEntry> = {}): RaidLootEntry => ({
  id, character_id: `char-${name}`, character_name: name, character_class_color: '#fff', item_name: 'x', item_wowhead_id: item, awarded_date: '2026-12-16',
  loot_item_id: `item-${item}`, award_copy: 1, ...extra,
})
const item = (id: number): LootItem => ({ id: `item-${id}`, name: 'x', wowhead_id: id, boss_name: 'x', raid_tier_id: 'tier' })
const saved = [award('a', 1, 'Aldra'), award('b', 2, 'Borin'), award('need', null, 'Borin')]
const roster: Record<string, string> = { aldra: 'char-Aldra', aldy: 'char-Aldra', borin: 'char-Borin' }
const diff = (entries: RaidLootEntry[], text: string, items = [item(1), item(2), item(3)]) => {
  const { addLines, removeIds } = diffLoot(entries, text, { resolveCharacterId: name => roster[name.toLowerCase()] ?? null, items })
  return { addLines, removeIds }
}
const unchanged = { addLines: [], removeIds: [] }

describe('diffLoot', () => {
  it('changes nothing when the text was not edited, and never lists a need award', () => {
    const text = lootToText(saved, '2026-12-16')
    expect(text).toBe('16/12/2026;[1];Aldra\n16/12/2026;[2];Borin')
    expect(diff(saved, text)).toEqual(unchanged)
  })

  it('adds a new line and removes a deleted one, leaving the rest and the need award', () => {
    expect(diff(saved, '16/12/2026;[1];Aldra\n\n 16/12/2026;[3];Borin ')).toEqual({
      addLines: ['16/12/2026;[3];Borin'],
      removeIds: ['b'],
    })
  })

  it('pairs repeated awards one to one', () => {
    const twice = [award('a', 1, 'Aldra'), award('b', 1, 'Aldra', { award_copy: 2 })]
    expect(diff(twice, '16/12/2026;[1];Aldra')).toEqual({ addLines: [], removeIds: ['b'] })
    expect(diff([twice[0]], '16/12/2026;[1];Aldra\n16/12/2026;[1];Aldra').addLines).toHaveLength(1)
  })

  it('knows the same awards pasted again with another date format, letter case, alias or faction id', () => {
    expect(diff(saved, '2026-12-16;[1];aldra\n12/16/2026;[2];Borin')).toEqual(unchanged)
    expect(diff(saved, '16/12/2026;[1];Aldy\n16/12/2026;[2];Borin')).toEqual(unchanged)
    // 18422 is the Horde id of the same head the loot tables hold as 18423.
    expect(diff([award('head', 18423, 'Aldra')], '16/12/2026;[18422];Aldra')).toEqual(unchanged)
  })

  it('keeps an award whose raider has left the roster', () => {
    expect(diff([award('old', 1, 'Gone')], '16/12/2026;[1];Gone')).toEqual(unchanged)
  })

  it('saves an award again once its unmatched name is known, unless the item is gone', () => {
    const unlinked = [award('u', 1, 'Aldra', { character_id: null })]
    expect(diff(unlinked, '16/12/2026;[1];Aldra')).toEqual({ addLines: ['16/12/2026;[1];Aldra'], removeIds: ['u'] })
    expect(diff(unlinked, '16/12/2026;[1];Aldra', [item(2)])).toEqual(unchanged)
    expect(diff([award('u', 1, 'Pug', { character_id: null })], '16/12/2026;[1];Pug')).toEqual(unchanged)
  })
})

describe('numberNewAwards', () => {
  const added = (name: string, wowheadId = 1) => ({ loot_item_id: `item-${wowheadId}`, character_id: `char-${name}` })

  it('numbers a second copy after the one that stays', () => {
    expect(numberNewAwards([award('a', 1, 'Aldra')], [added('Aldra'), added('Aldra'), added('Borin')])).toEqual([2, 3, 1])
  })

  it('reuses the number of a copy that was taken out', () => {
    expect(numberNewAwards([award('b', 1, 'Aldra', { award_copy: 2 })], [added('Aldra')])).toEqual([1])
  })

  it('leaves the number out past the tenth copy', () => {
    const ten = Array.from({ length: 10 }, (_, i) => award(`a${i}`, 1, 'Aldra', { award_copy: i + 1 }))
    expect(numberNewAwards(ten, [added('Aldra')])).toEqual([undefined])
  })
})

describe('diffAttendance', () => {
  const records = [
    { id: '1', character_id: 'late', character_name: null, attended: true },
    { id: '2', character_id: 'gone', character_name: null, attended: true },
    { id: '3', character_id: 'excused', character_name: null, attended: false },
    { id: '4', character_id: null, character_name: 'Pug', attended: true },
    { id: '5', character_id: null, character_name: 'Left', attended: true },
  ]
  const names: Record<string, string> = { late: 'Late', gone: 'Gone', excused: 'Excused', twin: 'Late', new: 'New', unseen: 'Unseen' }
  const nameOf = (id: string) => names[id]

  it('removes only attendees whose name is gone, and keeps no-shows and excused raiders', () => {
    const result = diffAttendance(records, ['late', 'new'], ['Late', 'New', 'pug'], ['Late', 'Gone', 'Pug', 'Left'], nameOf)
    expect(result.removeIds).toEqual(['2', '5'])
    expect([...result.unchangedCharacterIds]).toEqual(['late'])
  })

  it('leaves attendees the text never showed', () => {
    const hidden = [
      { id: '6', character_id: 'other-team', character_name: null, attended: true },
      { id: '7', character_id: 'unseen', character_name: null, attended: true },
      { id: '8', character_id: null, character_name: 'Walk-in', attended: true },
    ]
    expect(diffAttendance([...records, ...hidden], ['late'], ['Late'], ['Late', 'Gone', 'Pug', 'Left'], nameOf).removeIds).toEqual(['2', '4', '5'])
  })

  it('keeps both raiders when two share a name, and one listed under an alias', () => {
    const twin = { id: '9', character_id: 'twin', character_name: null, attended: true }
    const result = diffAttendance([records[0], twin, records[1]], ['late', 'gone'], ['Late', 'Late', 'Goney'], ['Late', 'Late', 'Gone'], nameOf)
    expect(result.removeIds).toEqual([])
    expect([...result.unchangedCharacterIds].sort()).toEqual(['gone', 'late', 'twin'])
  })
})
