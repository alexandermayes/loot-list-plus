import { describe, expect, it } from 'vitest'
import { findOldNightRaids } from '../old-nights'

// December 2026: the 1st is a Tuesday (2), the 2nd a Wednesday (3), the 3rd a Thursday (4).
const raid = (date: number, raid_team_id: string | null = 'blue') => ({
  id: `${raid_team_id}-${date}`, raid_date: `2026-12-${String(date).padStart(2, '0')}`, raid_team_id,
})
// Blue raided Tuesday and Thursday, then moved to Wednesday and Sunday on the 14th.
const blue = {
  id: 'blue',
  raidDays: [3, 0],
  history: [{ days: [2, 4], effective_from: '2026-11-01' }, { days: [0, 3], effective_from: '2026-12-14' }],
}

describe('findOldNightRaids', () => {
  it("finds the team's raids on the nights it had then", () => {
    expect(findOldNightRaids([raid(1), raid(3), raid(8, null)], blue)).toEqual(['blue-1', 'blue-3', 'null-8'])
  })

  it('leaves out raids after the change, on nights it never had, on its nights now, and of other teams', () => {
    const raids = [raid(15), raid(4), raid(2), raid(1, 'red')]
    expect(findOldNightRaids(raids, blue)).toEqual([])
  })

  it('uses the nights that applied on the day, with more than one change', () => {
    const twice = { ...blue, history: [{ days: [1], effective_from: '2026-11-01' }, { days: [2], effective_from: '2026-12-07' }, blue.history[1]] }
    // Monday the 7th and Tuesday the 1st are each on the other schedule.
    expect(findOldNightRaids([raid(1), raid(7), raid(8)], twice)).toEqual(['blue-8'])
  })

  it('finds nothing before the history starts', () => {
    const late = { ...blue, history: [{ days: [2], effective_from: '2026-12-05' }, blue.history[1]] }
    expect(findOldNightRaids([raid(1), raid(8)], late)).toEqual(['blue-8'])
  })

  it('never trusts the latest entry, which can be out of date', () => {
    const neverMoved = { ...blue, history: [{ days: [2, 4], effective_from: '2026-11-01' }] }
    expect(findOldNightRaids([raid(1), raid(15)], neverMoved)).toEqual([])
  })

  it.each([null, undefined, []])('finds nothing without a history (%s)', history => {
    expect(findOldNightRaids([raid(1)], { ...blue, history })).toEqual([])
  })
})
