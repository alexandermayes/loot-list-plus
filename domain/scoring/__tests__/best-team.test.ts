import { describe, expect, it } from 'vitest'
import { computeAttendance, computeBestTeamAttendance, type RaiderTeamSchedule } from '..'
import type { AttendanceInput } from '../../types'

// GH #619: a raider on several teams. Weeks run Tuesday to Monday, and the four
// that count end on Monday 2026-12-21.
const TUESDAYS = ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15']
const WEDNESDAYS = ['2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16']
const [TUE, WED] = [2, 3]

const raid = (raid_team_id: string | null, raid_date: string) => ({ id: `${raid_team_id}-${raid_date}`, raid_date, raid_team_id })
const mark = (raid_event_id: string, over: Partial<AttendanceInput['records'][number]> = {}) =>
  ({ raid_event_id, signed_up: false, attended: true, no_call_no_show: false, ...over })
const came = (team: string, dates: string[]) => dates.map(date => mark(`${team}-${date}`))
const team = (id: string, raidDays: number[], over: Partial<RaiderTeamSchedule> = {}): RaiderTeamSchedule =>
  ({ id, raidDays, raidsPerWeek: raidDays.length, ...over })

const config = { attendance_type: 'linear' as const, max_attendance_bonus: 4, use_signups: false, rolling_attendance_weeks: 4 }
const score = (records: AttendanceInput['records'], teams = [team('red', [TUE]), team('blue', [WED])], over: Partial<AttendanceInput> = {}) =>
  computeBestTeamAttendance({
    raidEvents: [...TUESDAYS.map(date => raid('red', date)), ...WEDNESDAYS.map(date => raid('blue', date))],
    records, config, asOfDate: '2026-12-22', ...over,
  }, teams)

describe('computeBestTeamAttendance', () => {
  it('gives full credit to a raider who alternates between their two teams', () => {
    const records = [...came('red', [TUESDAYS[0], TUESDAYS[2]]), ...came('blue', [WEDNESDAYS[1], WEDNESDAYS[3]])]
    expect(score(records)).toMatchObject({
      score: 4, raidsAttended: 4, raidsInWindow: 4, teamId: 'red',
      fillInEventIds: ['blue-2026-12-02', 'blue-2026-12-16'],
      coveredEventIds: ['red-2026-12-01', 'red-2026-12-15'],
    })
  })

  it('does not charge them for two raids a week, and does not hide the weeks they missed', () => {
    expect(score(came('red', TUESDAYS)).score).toBe(4)
    expect(score([...came('red', [TUESDAYS[0]]), ...came('blue', [WEDNESDAYS[1]])]).score).toBe(2)
    expect(score([]).score).toBe(0)
  })

  it('takes the team they do better on, whichever comes first', () => {
    // Red raids twice a week, so one Blue raid only covers half of a week there.
    const teams = [team('red', [TUE, WED]), team('blue', [WED])]
    const raidEvents = [...TUESDAYS, ...WEDNESDAYS].map(date => raid('red', date)).concat(WEDNESDAYS.map(date => raid('blue', date)))
    const records = came('blue', WEDNESDAYS)
    expect(score(records, teams, { raidEvents })).toMatchObject({ teamId: 'blue', score: 4 })
    expect(score(records, [...teams].reverse(), { raidEvents })).toMatchObject({ teamId: 'blue', score: 4 })
  })

  it('names the team they raid with when raids elsewhere bring another to the same score', () => {
    const records = [...came('red', [TUESDAYS[0]]), ...came('blue', WEDNESDAYS)]
    expect(score(records)).toMatchObject({ teamId: 'blue', score: 4, fillInEventIds: [] })
  })

  it('counts only one raid when they came to both teams on one night', () => {
    const raidEvents = TUESDAYS.flatMap(date => [raid('red', date), raid('blue', date)])
    const both = [...came('red', TUESDAYS.slice(0, 2)), ...came('blue', TUESDAYS.slice(0, 2))]
    expect(score(both, [team('red', [TUE]), team('blue', [TUE])], { raidEvents })).toMatchObject({ score: 2, raidsAttended: 2, raidsInWindow: 4 })
  })

  it('scores each team as its own page does, with its own weeks and old nights', () => {
    const records = came('blue', WEDNESDAYS.slice(2))
    expect(score(records).score).toBe(2)
    expect(score(records, [team('red', [TUE]), team('blue', [WED], { rollingWeeks: 2 })])).toMatchObject({ teamId: 'blue', score: 4, raidsInWindow: 2 })
    const moved = team('blue', [5], { oldNightRaidIds: new Set(WEDNESDAYS.map(date => `blue-${date}`)) })
    expect(score(came('blue', WEDNESDAYS), [moved])).toMatchObject({ teamId: 'blue', score: 4 })
    expect(score(records, [team('blue', [WED])])).toMatchObject(computeAttendance({
      raidEvents: WEDNESDAYS.map(date => raid('blue', date)), records, config, asOfDate: '2026-12-22',
      raidDays: [WED], raiderTeamId: 'blue', weeklyAttendanceCap: 1, teamRaidDays: 1,
    }))
  })

  it('ignores a team that has not raided yet', () => {
    const records = came('red', TUESDAYS.slice(0, 1))
    expect(score(records, [team('new', [TUE]), team('red', [TUE])])).toMatchObject({ teamId: 'red', score: 1 })
    // Even when the raider is not eligible on the team that has.
    const gate = { config: { ...config, minimum_raid_days_enabled: true, minimum_raid_days: 3 }, newMemberMode: 'minimum_gate' as const }
    expect(score(records, [team('new', [TUE]), team('red', [TUE])], gate)).toMatchObject({ teamId: 'red', isEligible: false })
  })

  it('gives nothing when none of their teams has a raid that counts', () => {
    expect(score([], undefined, { raidEvents: [] })).toMatchObject({ teamId: 'red', score: 0, raidsInWindow: 0 })
    // They joined after every raid.
    expect(score([], undefined, { newMemberMode: 'fair', memberJoinedAt: '2026-12-20' })).toMatchObject({ teamId: 'red', score: 0, raidsInWindow: 0 })
  })

  it('leaves an excused raid out, and does not call it covered', () => {
    const records = [mark('red-2026-11-24', { attended: false, is_excused: true }), ...came('red', TUESDAYS.slice(1)), ...came('blue', [WEDNESDAYS[0]])]
    expect(score(records)).toMatchObject({ score: 4, coveredEventIds: [] })
  })
})
