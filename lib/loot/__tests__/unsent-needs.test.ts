import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { forgetUnsentNeeds, keepUnsentNeeds, readUnsentNeeds, unsentNeedsKey } from '@/lib/loot/unsent-needs'

const PICKS = ['head.cloth.spell-damage', null, 'ring.spell-damage', null, null]
const KEY = unsentNeedsKey({ guildId: 'g', characterId: 'c', specId: 's', expansionId: 'e', phase: 1 })

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('unsent needs', () => {
  it('reads back what it kept, with and without a saved list under it', () => {
    expect(keepUnsentNeeds(KEY, { positions: PICKS, base: null })).toBe(true)
    expect(readUnsentNeeds(KEY)).toEqual({ positions: PICKS, base: null })

    keepUnsentNeeds(KEY, { positions: PICKS, base: [...PICKS].reverse() })
    expect(readUnsentNeeds(KEY)).toEqual({ positions: PICKS, base: [...PICKS].reverse() })

    forgetUnsentNeeds(KEY)
    expect(readUnsentNeeds(KEY)).toBeNull()
  })

  it('gives every list its own key', () => {
    const list = { guildId: 'g', characterId: 'c', specId: 's', expansionId: 'e', phase: 1 }
    const keys = [
      list,
      { ...list, guildId: 'g2' },
      { ...list, characterId: 'c2' },
      { ...list, specId: null },
      { ...list, expansionId: 'e2' },
      { ...list, phase: 2 },
    ].map(unsentNeedsKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it.each([
    ['not JSON', '{'],
    ['something else', '"text"'],
    ['too few picks', JSON.stringify({ positions: ['ring.spell-damage'], base: null })],
    ['an unknown need', JSON.stringify({ positions: [...PICKS.slice(0, 4), 'gone'], base: null })],
    ['a missing base', JSON.stringify({ positions: PICKS })],
    ['a broken base', JSON.stringify({ positions: PICKS, base: ['gone'] })],
  ])('ignores %s', (_what, stored) => {
    window.localStorage.setItem(KEY, stored)
    expect(readUnsentNeeds(KEY)).toBeNull()
  })

  it('says so when the browser will not store them, and never throws', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('blocked')
      })
    }
    expect(keepUnsentNeeds(KEY, { positions: PICKS, base: null })).toBe(false)
    expect(readUnsentNeeds(KEY)).toBeNull()
    expect(() => forgetUnsentNeeds(KEY)).not.toThrow()
  })
})
