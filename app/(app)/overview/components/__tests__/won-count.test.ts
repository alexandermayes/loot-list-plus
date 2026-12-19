import { describe, expect, it } from 'vitest'

import { countWonListItems, type CountedListItem } from '@/app/(app)/overview/components/won-count'

const item = (id: string, wowhead_id: number | null): CountedListItem => ({ id, wowhead_id })
const need = (key: string, raid: number): CountedListItem => ({
  id: `${key}-${raid}`,
  wowhead_id: null,
  kind: 'need',
  need_key: key,
})
const count = (items: CountedListItem[], received: string[] = []) => countWonListItems(items, new Set(received))

describe('countWonListItems', () => {
  it('counts an award only when the item is on the list', () => {
    // One ranked item won, plus a gear need awarded before the guild switched to items.
    expect(count([item('a', 100), item('b', 200)], ['200', 'need:chest-1'])).toEqual({ received: 1, total: 2 })
  })

  it('never says more items were won than the list has', () => {
    expect(count([item('a', 100)], ['100', '300', '400', '500'])).toEqual({ received: 1, total: 1 })
  })

  it('counts five gear needs in three raids as five, not fifteen', () => {
    const list = ['head', 'chest', 'legs', 'feet', 'ring'].flatMap(key => [1, 2, 3].map(raid => need(key, raid)))
    expect(count(list)).toEqual({ received: 0, total: 5 })
  })

  it('counts a gear need once however many raids it was won in', () => {
    const list = [1, 2, 3].flatMap(raid => [need('chest', raid), need('ring', raid)])
    expect(count(list, ['need:chest-1'])).toEqual({ received: 1, total: 2 })
    expect(count(list, ['need:chest-1', 'need:chest-3'])).toEqual({ received: 1, total: 2 })
  })

  it('keeps items without a Wowhead id apart and never counts them as won', () => {
    expect(count([item('a', null), item('b', null)], ['null', '0'])).toEqual({ received: 0, total: 2 })
  })
})
