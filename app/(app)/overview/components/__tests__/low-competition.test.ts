import { describe, expect, it } from 'vitest'

import { pickLowCompetitionItems, type RankedListItem } from '@/app/(app)/overview/components/low-competition'

const item = (id: string, wowhead_id: number | null, extra: Partial<RankedListItem> = {}): RankedListItem => ({
  id,
  name: `Item ${id}`,
  wowhead_id,
  boss_name: 'Onyxia',
  ...extra,
})

const pick = (
  items: RankedListItem[],
  { shown = [], received = [], competition = {} }: {
    shown?: string[]
    received?: string[]
    competition?: Record<string, { totalWanting: number }>
  } = {},
) =>
  pickLowCompetitionItems(items, {
    shownItemIds: new Set(shown),
    receivedIdentityKeys: new Set(received),
    competition,
  }).map(entry => entry.item_id)

/** Nobody else ranked any of these. */
const alone = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { totalWanting: 0 }]))

describe('pickLowCompetitionItems', () => {
  it('leaves out an item the raider already won', () => {
    expect(pick([item('a', 100), item('b', 200)], { received: ['100'], competition: alone('a', 'b') })).toEqual(['b'])
  })

  it('leaves out the same item from another raid, matched by its wowhead id', () => {
    expect(pick([item('raid-1', 100), item('raid-2', 100)], { received: ['100'], competition: alone('raid-1', 'raid-2') })).toEqual([])
  })

  it('matches a won gear need by its own row, not by a missing wowhead id', () => {
    const needs = [item('n1', null, { kind: 'need' }), item('n2', null, { kind: 'need' })]
    expect(pick(needs, { received: ['need:n1'], competition: alone('n1', 'n2') })).toEqual(['n2'])
  })

  it('keeps items at most one other raider ranked, fewest first, and shows three', () => {
    const items = [item('a', 1), item('b', 2), item('c', 3), item('d', 4), item('e', 5)]
    const competition = { ...alone('c', 'd', 'e'), a: { totalWanting: 1 }, b: { totalWanting: 2 } }
    expect(pick(items, { competition })).toEqual(['c', 'd', 'e'])
    expect(pick(items.slice(0, 3), { competition })).toEqual(['c', 'a'])
  })

  it('leaves out loot council items and items already shown under Priorities', () => {
    expect(pick([item('a', 1, { is_loot_council: true }), item('b', 2), item('c', 3)], { shown: ['b'], competition: alone('a', 'b', 'c') })).toEqual(['c'])
  })

  it('leaves out an item whose rankings are hidden or could not be read, instead of calling it uncontested', () => {
    expect(pick([item('hidden', 1), item('b', 2)], { competition: alone('b') })).toEqual(['b'])
    expect(pick([item('a', 1), item('b', 2)])).toEqual([])
  })
})
