import { describe, it, expect } from 'vitest'
import { buildItemCompetition } from '../item-competition'

const VIEWER = 'viewer-1'
const ITEM_X = 'item-x'
const rank = (character_id: string, rank: number, loot_item_id = ITEM_X) => ({ loot_item_id, character_id, rank })

describe('buildItemCompetition', () => {
  it('counts the other raiders and places the viewer below those who ranked the item higher', () => {
    const result = buildItemCompetition([rank(VIEWER, 30), rank('a', 40), rank('b', 45), rank('c', 10)], VIEWER)
    expect(result).toEqual({ [ITEM_X]: { totalWanting: 3, userRank: 3 } })
  })

  it('says nobody else wants an item only when the viewer is the one raider on it', () => {
    expect(buildItemCompetition([rank(VIEWER, 10)], VIEWER)).toEqual({ [ITEM_X]: { totalWanting: 0, userRank: 1 } })
  })

  it('shares a position at the same rank', () => {
    expect(buildItemCompetition([rank(VIEWER, 30), rank('a', 30)], VIEWER)[ITEM_X]).toEqual({ totalWanting: 1, userRank: 1 })
  })

  it('GH #58 kept: an item listed twice counts by its best rank, for the viewer and for others', () => {
    const viewerTwice = buildItemCompetition([rank(VIEWER, 10), rank(VIEWER, 40), rank('a', 20)], VIEWER)
    expect(viewerTwice[ITEM_X]).toEqual({ totalWanting: 1, userRank: 1 })
    const otherTwice = buildItemCompetition([rank('a', 45), rank('a', 40), rank(VIEWER, 20)], VIEWER)
    expect(otherTwice[ITEM_X]).toEqual({ totalWanting: 1, userRank: 2 })
  })

  it("gives no answer for an item without the viewer's own rank, and none for no rankings", () => {
    expect(buildItemCompetition([rank('a', 15), rank(VIEWER, 5, 'item-y')], VIEWER)).toEqual({ 'item-y': { totalWanting: 0, userRank: 1 } })
    expect(buildItemCompetition([], VIEWER)).toEqual({})
  })
})
