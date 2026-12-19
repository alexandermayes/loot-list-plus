import { describe, expect, it } from 'vitest'

import { pickWonRows } from '@/domain/loot/won-rows'

const ring = { id: 'ring', wowhead_id: 100, kind: 'item' }
const helm = { id: 'helm', wowhead_id: 200, kind: 'item' }

describe('pickWonRows', () => {
  it('marks the row of an item the raider won, with the award date', () => {
    const rows = [{ rank: 50, slot: 1, item: ring }, { rank: 50, slot: 2, item: helm }]
    expect(pickWonRows(rows, [{ item: ring, awardedDate: '2026-12-18' }])).toEqual({ '50-1': '2026-12-18' })
  })

  it('marks nothing without an award, and ignores an award for an item not on the list', () => {
    const rows = [{ rank: 50, slot: 1, item: ring }]
    expect(pickWonRows(rows, [])).toEqual({})
    expect(pickWonRows(rows, [{ item: helm, awardedDate: '2026-12-18' }])).toEqual({})
  })

  it('uses up one row per award, the best-ranked copy first', () => {
    const rows = [{ rank: 31, slot: 1, item: ring }, { rank: 48, slot: 2, item: ring }]
    expect(pickWonRows(rows, [{ item: ring, awardedDate: '2026-12-11' }])).toEqual({ '48-2': '2026-12-11' })
    expect(pickWonRows(rows, [
      { item: ring, awardedDate: '2026-12-18' },
      { item: ring, awardedDate: '2026-12-11' },
    ])).toEqual({ '48-2': '2026-12-11', '31-1': '2026-12-18' })
  })

  it('matches an award from another raid that drops the same item', () => {
    const rows = [{ rank: 50, slot: 1, item: ring }]
    expect(pickWonRows(rows, [{ item: { ...ring, id: 'other-raid' }, awardedDate: '2026-12-18' }])).toEqual({ '50-1': '2026-12-18' })
  })

  it('never pools gear needs, which have no wowhead id', () => {
    const need = (id: string) => ({ id, wowhead_id: null, kind: 'need' })
    const rows = [{ rank: 5, slot: 1, item: need('n1') }, { rank: 4, slot: 1, item: need('n2') }]
    expect(pickWonRows(rows, [{ item: need('n2'), awardedDate: '2026-12-18' }])).toEqual({ '4-1': '2026-12-18' })
  })
})
