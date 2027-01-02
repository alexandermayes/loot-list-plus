import { describe, expect, it } from 'vitest'
import { calculateAttendanceScore } from '@/domain/scoring'
import { summarizeAddonAttendance } from '../attendance-summary'

const events = [1, 2, 3, 4, 5].map(day => ({
  id: `ev${day}`, raid_date: `2026-12-0${day}`, raid_team_id: null, is_bonus: false,
}))
const settings = { attendance_type: 'points-per-raid', signup_weight: 0.25, max_attendance_bonus: 10, late_early_penalty_enabled: true, late_early_penalty_value: 0.5 }

describe('summarizeAddonAttendance', () => {
  it('sends the marks the score depends on, and only when they are set', () => {
    const plain = { signed_up: true, attended: true, status: 'attended', was_late: false, was_benched: false, is_excused: false, points_override: null }
    const summary = summarizeAddonAttendance({
      events,
      start: { guild: '2026-12-01', teams: new Map(), earliest: '2026-12-01' },
      markedRaidIds: new Set(events.map(event => event.id)),
      teams: [{ id: null, raidDays: [], raidsPerWeek: undefined }],
      vacationWeeks: undefined,
      settings,
      records: [
        { ...plain, raid_event_id: 'ev1' },
        { ...plain, raid_event_id: 'ev2', status: 'late', was_late: true },
        { ...plain, raid_event_id: 'ev3', attended: false, status: 'benched', was_benched: true },
        { ...plain, raid_event_id: 'ev4', attended: false, status: 'excused', is_excused: true },
        { ...plain, raid_event_id: 'ev5', points_override: 0 },
      ],
    })

    const sent = { signed_up: true, attended: true, no_call_no_show: false }
    expect(summary.totalRaids).toBe(5)
    expect(summary.records).toHaveLength(5)
    expect(summary.records).toEqual(expect.arrayContaining([
      sent,
      { ...sent, was_late: true },
      { ...sent, attended: false, was_benched: true },
      { ...sent, attended: false, is_excused: true },
      { ...sent, points_override: 0 },
    ]))
    // 1 + (0.25 + 0.25 late) + 1 benched + 0 excused + 0 override
    expect(calculateAttendanceScore(summary.records, summary.totalRaids, settings as never)).toBeCloseTo(2.5)
  })

  it('sends a raid missed in a vacation week as one they made, so the game needs to know nothing about them', () => {
    const summary = (vacationWeeks: string[] | undefined) => summarizeAddonAttendance({
      events,
      start: { guild: '2026-12-01', teams: new Map(), earliest: '2026-12-01' },
      markedRaidIds: new Set(events.map(event => event.id)),
      teams: [{ id: null, raidDays: [], raidsPerWeek: undefined }],
      vacationWeeks,
      settings,
      records: [],
    })
    expect(summary(undefined)).toMatchObject({ records: [], totalRaids: 5 })
    expect(summary(['2026-12-01'])).toMatchObject({
      records: Array(5).fill({ signed_up: false, attended: true, no_call_no_show: false }), totalRaids: 5,
    })
  })
})
