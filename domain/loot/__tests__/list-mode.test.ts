import { describe, it, expect } from 'vitest'
import {
  DISCOVERY_FOREVER_ONLY_REASON,
  DISCOVERY_ITEMS_RANKED_REASON,
  ITEM_LIST_NOTE,
  LIST_MODES,
  canSwitchToDiscovery,
  isListMode,
  noItemsToRankReason,
  tiersSwitchingToItems,
} from '@/domain/loot/list-mode'

const EM_DASH = String.fromCharCode(0x2014)
const EN_DASH = String.fromCharCode(0x2013)

describe('isListMode', () => {
  it('accepts exactly known and discovery', () => {
    expect(LIST_MODES).toEqual(['known', 'discovery'])
    expect(isListMode('known')).toBe(true)
    expect(isListMode('discovery')).toBe(true)
    for (const value of ['Known', 'DISCOVERY', '', null, undefined, 1, 'item']) {
      expect(isListMode(value)).toBe(false)
    }
  })
})

describe('canSwitchToDiscovery (D-17)', () => {
  it('allows only the exact Forever expansion name', () => {
    expect(canSwitchToDiscovery({ expansionName: 'Forever', rankedItemCount: 0 })).toEqual({ allowed: true })
  })

  it('blocks every other value, including prototype-shaped ones', () => {
    const blocked = { allowed: false, reason: DISCOVERY_FOREVER_ONLY_REASON }
    for (const expansionName of ['Classic', 'forever', '', 'constructor', undefined]) {
      expect(canSwitchToDiscovery({ expansionName, rankedItemCount: 0 })).toEqual(blocked)
    }
  })

  it('[DISC-01 adjacency] blocks from one ranked item, and fails closed on a malformed count', () => {
    const blocked = { allowed: false, reason: DISCOVERY_ITEMS_RANKED_REASON }
    for (const rankedItemCount of [1, -1, 0.5, NaN, Infinity, '0', null, undefined]) {
      expect(
        canSwitchToDiscovery({ expansionName: 'Forever', rankedItemCount: rankedItemCount as number }),
      ).toEqual(blocked)
    }
  })
})

describe('tiersSwitchingToItems', () => {
  const tiers = [
    { id: 'a', phase: 1, list_mode: 'discovery' },
    { id: 'b', phase: 1, list_mode: 'discovery' },
    { id: 'c', phase: 1, list_mode: 'known' },
    { id: 'd', phase: 2, list_mode: 'discovery' },
  ]
  const ids = (phaseGroups: number[][] | null, tierId: string) =>
    tiersSwitchingToItems(tiers, phaseGroups, tierId).map(t => t.id)

  it('takes every Discovery raid of the phase, and leaves other phases alone', () => {
    expect(ids(null, 'a')).toEqual(['a', 'b'])
    expect(ids(null, 'd')).toEqual(['d'])
  })

  it('follows merged phases, because they share one list', () => {
    expect(ids([[1, 2]], 'd')).toEqual(['a', 'b', 'd'])
  })

  it('takes a raid without a phase on its own, and nothing for an unknown raid', () => {
    const noPhase = [...tiers, { id: 'e', phase: null, list_mode: 'discovery' }]
    expect(tiersSwitchingToItems(noPhase, null, 'e').map(t => t.id)).toEqual(['e'])
    expect(ids(null, 'missing')).toEqual([])
  })
})

describe('list mode copy', () => {
  it('contains no em dash or en dash', () => {
    for (const text of [
      DISCOVERY_FOREVER_ONLY_REASON,
      DISCOVERY_ITEMS_RANKED_REASON,
      ITEM_LIST_NOTE,
      noItemsToRankReason('Raid One'),
    ]) {
      expect(text).not.toContain(EM_DASH)
      expect(text).not.toContain(EN_DASH)
    }
  })
})
