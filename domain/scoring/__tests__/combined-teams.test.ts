import { describe, expect, it } from 'vitest'
import { combineRaids, computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, type RaiderTeamSchedule } from '..'
import type { AttendanceInput, RaidEvent } from '../../types'

// A guild with a 10-man team on Tuesday, a 20-man on Thursday and a 40-man on
// Sunday. Weeks run Tuesday to Monday, and the four that count end on 2026-12-21.
const TUESDAYS = ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15']
const THURSDAYS = ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17']
const SUNDAYS = ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']
const [SUN, TUE, WED, THU] = [0, 2, 3, 4]

const raid = (raid_team_id: string | null, raid_date: string, over: Partial<RaidEvent> = {}): RaidEvent =>
  ({ id: `${raid_team_id}-${raid_date}`, raid_date, raid_team_id, ...over })
const mark = (raid_event_id: string, over: Partial<AttendanceInput['records'][number]> = {}) =>
  ({ raid_event_id, signed_up: false, attended: true, no_call_no_show: false, ...over })
const came = (team: string | null, dates: string[]) => dates.map(date => mark(`${team}-${date}`))
const team = (id: string, raidDays: number[], over: Partial<RaiderTeamSchedule> = {}): RaiderTeamSchedule =>
  ({ id, raidDays, raidsPerWeek: raidDays.length, ...over })

const [TEN, TWENTY, FORTY] = [team('ten', [TUE]), team('twenty', [THU]), team('forty', [SUN])]
const ALL = [TEN, TWENTY, FORTY]
const RAIDS = [
  ...TUESDAYS.flatMap(date => [raid('ten', date), raid('tenB', date)]),
  ...THURSDAYS.map(date => raid('twenty', date)),
  ...SUNDAYS.map(date => raid('forty', date)),
]
const config = { attendance_type: 'linear' as const, max_attendance_bonus: 12, use_signups: false, rolling_attendance_weeks: 4 }
const input = (records: AttendanceInput['records'], over: Partial<AttendanceInput> = {}) =>
  ({ raidEvents: RAIDS, records, config, asOfDate: '2026-12-22', ...over })
const score = (records: AttendanceInput['records'], teams = ALL, over: Partial<AttendanceInput> = {}) =>
  computeCombinedAttendance(input(records, over), teams)

describe('computeCombinedAttendance', () => {
  it('lowers the one score for a raid missed with any of their teams', () => {
    const everything = [...came('ten', TUESDAYS), ...came('twenty', THURSDAYS), ...came('forty', SUNDAYS)]
    const noTens = [...came('twenty', THURSDAYS), ...came('forty', SUNDAYS)]
    expect(score(everything)).toMatchObject({ score: 12, raidsAttended: 12, raidsInWindow: 12 })
    expect(score(noTens)).toMatchObject({ score: 8, raidsAttended: 8, raidsInWindow: 12, coveredEventIds: [] })
    expect(score(came('ten', TUESDAYS))).toMatchObject({ score: 4, raidsAttended: 4, raidsInWindow: 12 })
    // Without the setting, their best team hides every raid they missed with the others.
    expect(computeBestTeamAttendance(input(noTens), ALL).score).toBe(12)
  })

  it('asks a raider only for the raids of teams they are on', () => {
    expect(score(came('forty', SUNDAYS), [FORTY])).toMatchObject({ score: 12, raidsInWindow: 4 })
    expect(score([...came('ten', TUESDAYS), ...came('forty', SUNDAYS)], [TEN, FORTY])).toMatchObject({ score: 12, raidsInWindow: 8 })
  })

  it('scores a raider on one team as that team does', () => {
    const records = [...came('twenty', THURSDAYS.slice(1)), mark(`twenty-${THURSDAYS[0]}`, { attended: false, was_benched: true }), ...came('tenB', TUESDAYS.slice(2))]
    const alone = computeAttendance({
      ...input(records), raidEvents: RAIDS.filter(r => r.raid_team_id === 'twenty'), raiderTeamId: 'twenty', raidDays: [THU],
      teamRaidDays: 1, weeklyAttendanceCap: 1, fillInEvents: RAIDS.filter(r => r.raid_team_id !== 'twenty'), fillInRecords: records,
    })
    expect(score(records, [TWENTY])).toEqual(alone)
  })

  it('takes a standby or excused mark on any of their raids for what it is', () => {
    const rest = [...came('ten', TUESDAYS.slice(1)), ...came('twenty', THURSDAYS), ...came('forty', SUNDAYS)]
    const missed = { attended: false }
    expect(score([...rest, mark(`ten-${TUESDAYS[0]}`, { ...missed, was_benched: true })])).toMatchObject({ score: 12, raidsAttended: 12 })
    expect(score([...rest, mark(`ten-${TUESDAYS[0]}`, { ...missed, is_excused: true })]).score).toBe(12)
    expect(score([...rest, mark(`ten-${TUESDAYS[0]}`, { ...missed, no_call_no_show: true })]).score).toBeLessThan(12)
  })

  describe('when two of their teams raid the same night', () => {
    const both = [TEN, team('tenB', [TUE])]

    it('counts one raid that night, whichever they came to', () => {
      const records = [...came('ten', TUESDAYS.slice(0, 2)), ...came('tenB', TUESDAYS.slice(2))]
      expect(score(records, both)).toMatchObject({ score: 12, raidsAttended: 4, raidsInWindow: 4 })
      expect(combineRaids(RAIDS, records, both).raidsPerWeek).toBe(1)
    })

    it('goes by their better mark', () => {
      const noShows = TUESDAYS.map(date => mark(`ten-${date}`, { attended: false, no_call_no_show: true }))
      expect(score([...noShows, ...came('tenB', TUESDAYS)], both)).toMatchObject({ score: 12, raidsInWindow: 4 })
    })
  })

  describe('a raid with a team they are not on', () => {
    it('still makes up for one they missed that night', () => {
      const records = [...came('tenB', TUESDAYS), ...came('forty', SUNDAYS)]
      expect(score(records, [TEN, FORTY])).toMatchObject({
        score: 12, raidsAttended: 8, raidsInWindow: 8, fillInEventIds: TUESDAYS.map(date => `tenB-${date}`), coveredEventIds: TUESDAYS.map(date => `ten-${date}`),
      })
    })

    it('is not a raid they owe', () => {
      expect(score([...came('ten', TUESDAYS), ...came('forty', SUNDAYS)], [TEN, FORTY]).raidsInWindow).toBe(8)
    })
  })

  it("counts each team's raids on its own raid days, and the raids on its old nights", () => {
    // Off the 10-man's raid days, though the 20-man raids on Thursdays.
    const stray = raid('ten', THURSDAYS[0])
    const bonus = raid('ten', '2026-12-05', { is_bonus: true })
    const owedIds = (teams: RaiderTeamSchedule[], extra: RaidEvent[]) => combineRaids([...RAIDS, ...extra], [], teams).owed.map(r => r.id)
    expect(owedIds([TEN, FORTY], [stray])).not.toContain(stray.id)
    expect(owedIds([TEN, FORTY], [bonus])).toContain(bonus.id)

    // The 10-man raids on Wednesdays now.
    const moved = team('ten', [WED], { oldNightRaidIds: new Set(TUESDAYS.slice(0, 2).map(date => `ten-${date}`)) })
    expect(score([...came('ten', TUESDAYS.slice(0, 2)), ...came('forty', SUNDAYS)], [moved, FORTY])).toMatchObject({ score: 12, raidsInWindow: 6 })
  })

  it('asks for a raid with no team once, on the raid days of any of their teams', () => {
    const raidEvents = [...RAIDS, raid(null, SUNDAYS[0]), raid(null, '2026-12-05')]
    expect(score([], ALL, { raidEvents }).raidsInWindow).toBe(12)
    // They came to the raid with no team, and the 40-man that night has no mark for them.
    const records = [mark(`null-${SUNDAYS[0]}`), ...came('forty', SUNDAYS.slice(1))]
    expect(score(records, [FORTY], { raidEvents })).toMatchObject({ score: 12, raidsInWindow: 4 })
    expect(score(records, [TEN, FORTY], { raidEvents })).toMatchObject({ raidsAttended: 4, raidsInWindow: 8 })
  })

  it("uses the guild's number of weeks, not a team's own", () => {
    const teams = [team('ten', [TUE], { rollingWeeks: 1 }), team('forty', [SUN], { rollingWeeks: 2 })]
    expect(score([], teams).raidsInWindow).toBe(8)
  })

  it("applies the guild's weekly minimum to the raids of all their teams together", () => {
    const records = [...came('ten', TUESDAYS), ...came('forty', SUNDAYS)]
    expect(score(records).score).toBe(8)
    expect(score(records, ALL, { config: { ...config, weekly_attendance_minimum: 2 } }).score).toBe(12)
    // Points per raid pay 0.75 for a raid they did not sign up for: 8 raids, then all 12.
    const points = { ...config, attendance_type: 'points-per-raid' as const }
    expect(score(records, ALL, { config: points }).score).toBe(6)
    expect(score(records, ALL, { config: { ...points, weekly_attendance_minimum: 2 } }).score).toBe(9)
  })

  it('checks the minimum raids against all their teams together', () => {
    const gate = { config: { ...config, minimum_raid_days_enabled: true, minimum_raid_days: 5 }, newMemberMode: 'minimum_gate' as const }
    expect(score([...came('ten', TUESDAYS), ...came('forty', SUNDAYS.slice(0, 1))], ALL, gate).isEligible).toBe(true)
    expect(score(came('ten', TUESDAYS), ALL, gate).isEligible).toBe(false)
  })

  it('gives nothing when no raid counts', () => {
    expect(score([], ALL, { raidEvents: [] })).toMatchObject({ score: 0, raidsInWindow: 0 })
  })
})
