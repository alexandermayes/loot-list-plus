import { describe, expect, it } from 'vitest'
import { diffAttendance, diffLoot, lootToText } from '../import-diff'
import type { RaidLootEntry } from '../types'

const award = (id: string, item: number | null, name: string): RaidLootEntry => ({
  id, character_id: `char-${name}`, character_name: name, character_class_color: '#fff', item_name: 'x', item_wowhead_id: item, awarded_date: '2026-12-16',
})
const saved = [award('a', 1, 'Aldra'), award('b', 2, 'Borin'), award('need', null, 'Borin')]

describe('diffLoot', () => {
  it('changes nothing when the text was not edited, and never lists a need award', () => {
    const text = lootToText(saved, '2026-12-16')
    expect(text).toBe('16/12/2026;[1];Aldra\n16/12/2026;[2];Borin')
    expect(diffLoot(saved, '2026-12-16', text)).toEqual({ addLines: [], removeIds: [] })
  })

  it('adds a new line and removes a deleted one, leaving the rest and the need award', () => {
    expect(diffLoot(saved, '2026-12-16', '16/12/2026;[1];Aldra\n\n 16/12/2026;[3];Borin ')).toEqual({
      addLines: ['16/12/2026;[3];Borin'],
      removeIds: ['b'],
    })
  })

  it('pairs repeated awards one to one', () => {
    const twice = [award('a', 1, 'Aldra'), award('b', 1, 'Aldra')]
    expect(diffLoot(twice, '2026-12-16', '16/12/2026;[1];Aldra')).toEqual({ addLines: [], removeIds: ['b'] })
    expect(diffLoot([twice[0]], '2026-12-16', '16/12/2026;[1];Aldra\n16/12/2026;[1];Aldra').addLines).toHaveLength(1)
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
  it('removes only attendees whose name is gone, and keeps no-shows and excused raiders', () => {
    const result = diffAttendance(records, ['late', 'new'], ['Late', 'New', 'pug'])
    expect(result.removeIds).toEqual(['2', '5'])
    expect([...result.unchangedCharacterIds]).toEqual(['late'])
  })
})
