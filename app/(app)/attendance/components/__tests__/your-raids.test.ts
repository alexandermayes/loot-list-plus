import { describe, expect, it } from 'vitest'
import { computeAttendance } from '@/domain/scoring'
import { describeYourRaids } from '../your-raids'

// Wednesday; the last completed reset week ends Monday 14 December.
const today = '2026-12-16'
const raids = [
  { id: 'old', raid_date: '2026-11-10', raid_team_id: null },
  { id: 'in', raid_date: '2026-12-08', raid_team_id: null },
  { id: 'missing', raid_date: '2026-12-10', raid_team_id: null },
  { id: 'other', raid_date: '2026-12-11', raid_team_id: 'team-b' },
  { id: 'current', raid_date: '2026-12-15', raid_team_id: null },
  { id: 'future', raid_date: '2026-12-17', raid_team_id: null },
]
const flags = { signed_up: false, attended: true, no_call_no_show: false }

describe('describeYourRaids', () => {
  const records = [{ raid_event_id: 'in', ...flags }, { raid_event_id: 'current', ...flags }]
  const result = computeAttendance({
    records,
    raidEvents: raids.map(r => ({ ...r, is_skipped: false })),
    config: { rolling_attendance_weeks: 4 },
    raidDays: [],
    asOfDate: today,
    raiderTeamId: 'team-a',
  } as Parameters<typeof computeAttendance>[0])
  const rows = describeYourRaids({
    raids,
    attendance: new Map(records.map(r => [r.raid_event_id, r])),
    countedEventIds: result.countedEventIds ?? [],
    raidTeamId: 'team-a',
    today,
    rollingWeeks: 4,
    weekResetDay: 2,
  })

  it('agrees with the number of raids the engine scored', () => {
    expect(rows.filter(r => r.counts)).toHaveLength(result.raidsInWindow)
  })

  it('says an excused raid is left out of the credit', () => {
    const [row] = describeYourRaids({
      raids: [raids[1]],
      attendance: new Map([['in', { ...flags, attended: false, is_excused: true }]]),
      countedEventIds: ['in'],
      raidTeamId: null,
      today,
      rollingWeeks: 4,
      weekResetDay: 2,
    })
    expect([row.state, row.reason]).toEqual(['excused', 'Left out of your credit'])
  })

  it('names each raid, its record and why it does or does not count, newest first', () => {
    expect(rows.map(r => [r.id, r.state, r.reason])).toEqual([
      ['current', 'attended', 'Counts after the weekly reset'],
      ['missing', 'empty', 'Counts'],
      ['in', 'attended', 'Counts'],
      ['old', 'empty', 'Too old to count'],
    ])
  })
})
