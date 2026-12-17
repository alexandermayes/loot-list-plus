import { describe, it, expect } from 'vitest'
import { rankingEntryKey, bestEntryPerCharacter, aggregateListStats, sharedPlaces, tiedForLead } from '../ranking-entries'

describe('rankingEntryKey', () => {
  it('gives each entry of one raider its own key', () => {
    const keys = [
      rankingEntryKey({ character_id: 'bob', rank: 50, slot: 1 }),
      rankingEntryKey({ character_id: 'bob', rank: 30, slot: 2 }),
      rankingEntryKey({ character_id: 'bob', rank: 50, slot: 2 }),
    ]
    expect(new Set(keys).size).toBe(3)
  })

  it('treats a missing slot as 0', () => {
    expect(rankingEntryKey({ character_id: 'bob', rank: 50 })).toBe(rankingEntryKey({ character_id: 'bob', rank: 50, slot: 0 }))
    expect(rankingEntryKey({ character_id: 'bob', rank: 50, slot: null })).toBe('bob:50:0')
  })
})

describe('bestEntryPerCharacter', () => {
  it('keeps the first entry per raider and the raider order', () => {
    const rankings = [
      { character_id: 'bob', marker: 'bob-best' },
      { character_id: 'alice', marker: 'alice-best' },
      { character_id: 'bob', marker: 'bob-second' },
      { character_id: 'carol', marker: 'carol-best' },
    ]
    expect(bestEntryPerCharacter(rankings).map(r => r.marker)).toEqual(['bob-best', 'alice-best', 'carol-best'])
  })
})

describe('aggregateListStats', () => {
  it('counts lists, not entries, and averages each list\'s best rank', () => {
    expect(aggregateListStats([
      { character_id: 'bob', item_rank: 50 },
      { character_id: 'bob', item_rank: 30 },
      { character_id: 'alice', item_rank: 40 },
    ])).toEqual({ total_lists: 2, average_rank: 45 })
  })

  it('returns zeros for no players', () => {
    expect(aggregateListStats([])).toEqual({ total_lists: 0, average_rank: 0 })
  })
})

describe('sharedPlaces', () => {
  const at = (...scores: number[]) => sharedPlaces(scores.map(loot_score => ({ loot_score })))

  it('gives equal scores the same place and skips the next one', () => {
    expect(at(54, 54, 50)).toEqual([1, 1, 3])
    expect(at(54, 50, 50, 50, 49)).toEqual([1, 2, 2, 2, 5])
    expect(at(54, 53, 52)).toEqual([1, 2, 3])
    expect(at()).toEqual([])
  })

  it('treats rounding noise as a tie but not a real gap', () => {
    expect(at(54.1 + 0.2, 54.3)).toEqual([1, 1])
    expect(at(54.02, 54)).toEqual([1, 2])
  })

  it('compares with the first of the group, so small steps do not chain', () => {
    expect(at(10, 9.994, 9.988)).toEqual([1, 1, 3])
  })
})

describe('tiedForLead', () => {
  const r = (character_id: string, loot_score: number, is_eligible = true) => ({ character_id, loot_score, is_eligible })
  const ids = (...list: ReturnType<typeof r>[]) => tiedForLead(list).map(x => x.character_id)

  it('returns the eligible raiders who share the best eligible score', () => {
    expect(ids(r('a', 54), r('b', 54), r('c', 53))).toEqual(['a', 'b'])
    expect(ids(r('a', 56, false), r('b', 54), r('c', 54))).toEqual(['b', 'c'])
    expect(ids(r('a', 54), r('b', 54, false), r('c', 54))).toEqual(['a', 'c'])
  })

  it('returns nothing when nobody eligible shares the lead', () => {
    expect(ids(r('a', 54), r('b', 53), r('c', 53))).toEqual([])
    expect(ids(r('a', 54, false), r('b', 54))).toEqual([])
    expect(ids(r('a', 54, false), r('b', 54, false))).toEqual([])
    expect(ids(r('a', 54))).toEqual([])
    expect(ids()).toEqual([])
  })

  it('counts a raider once, by their best entry, and returns the entries it was given', () => {
    expect(ids(r('a', 54), r('a', 54), r('b', 53))).toEqual([])
    const list = [r('a', 54), r('a', 54), r('b', 54)]
    const tied = tiedForLead(list)
    expect(tied[0]).toBe(list[0])
    expect(tied[1]).toBe(list[2])
    expect(tied).toHaveLength(2)
  })
})
