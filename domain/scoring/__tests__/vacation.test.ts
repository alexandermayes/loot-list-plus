import { describe, expect, it } from 'vitest'
import {
  addWeeks, computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, countVacationWeeks, getResetWeekStart,
  isInVacationWeek, judgeRaidWeeks, type RaiderTeamSchedule,
} from '..'
import type { AttendanceInput, RaidEvent } from '../../types'

// Two raids a week, Tuesday and Thursday. Weeks run Tuesday to Monday, and the
// four that count end on 2026-12-21.
const WEEKS = ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15']
const OFF = WEEKS[2]
const thursday = (week: string) => `${week.slice(0, 8)}${String(Number(week.slice(8)) + 2).padStart(2, '0')}`
const [TUE, THU] = [2, 4]

const raid = (raid_date: string, raid_team_id: string | null = null, over: Partial<RaidEvent> = {}): RaidEvent =>
  ({ id: `${raid_team_id}-${raid_date}`, raid_date, raid_team_id, ...over })
const mark = (raid_date: string, over: Partial<AttendanceInput['records'][number]> = {}, team: string | null = null) =>
  ({ raid_event_id: `${team}-${raid_date}`, signed_up: true, attended: true, no_call_no_show: false, ...over })
const nights = (weeks: string[]) => weeks.flatMap(week => [week, thursday(week)])

const RAIDS = nights(WEEKS).map(date => raid(date))
const base = { max_attendance_bonus: 8, use_signups: false, rolling_attendance_weeks: 4 }
const input = (records: AttendanceInput['records'], over: Partial<AttendanceInput> = {}, config: object = {}): AttendanceInput =>
  ({ raidEvents: RAIDS, raidDays: [TUE, THU], records, config: { ...base, attendance_type: 'linear', ...config } as AttendanceInput['config'], asOfDate: '2026-12-22', ...over })

const everyNight = nights(WEEKS).map(date => mark(date))
const allButOff = nights(WEEKS.filter(week => week !== OFF)).map(date => mark(date))

describe('a raid missed in a vacation week', () => {
  const vacationWeeks = [OFF]

  it.each([
    ['linear', {}],
    ['points-per-raid', { max_attendance_bonus: 20 }],
    ['breakpoint', { max_attendance_threshold: 0.9, middle_attendance_threshold: 0.5, middle_attendance_bonus: 4, bottom_attendance_threshold: 0.25, bottom_attendance_bonus: 2 }],
  ])('counts as made in %s, the same as being there', (attendance_type, more) => {
    const config = { attendance_type, ...more }
    const there = computeAttendance(input(everyNight, {}, config))
    const away = computeAttendance(input(allButOff, {}, config))
    const onVacation = computeAttendance(input(allButOff, { vacationWeeks }, config))
    expect(onVacation.score).toBe(there.score)
    expect(onVacation).toMatchObject({ raidsAttended: 8, raidsInWindow: 8 })
    expect(away.score).toBeLessThan(there.score)
  })

  it.each([
    ['a no-show', { attended: false, no_call_no_show: true }],
    ['an excused one', { attended: false, is_excused: true }],
    ['one they signed up for and missed', { attended: false }],
    ['one with points taken off', { attended: false, points_override: 0 }],
  ])('covers %s', (_name, over) => {
    const records = [...allButOff, mark(OFF, over), mark(thursday(OFF), over)]
    expect(computeAttendance(input(records, { vacationWeeks })).score).toBe(8)
  })

  it('pays for a sign-up only to a raider who signs up', () => {
    const config = { use_signups: true, signup_weight: 0.5, attendance_type: 'points-per-raid', max_attendance_bonus: 100 }
    const walkIns = (records: typeof everyNight) => records.map(record => ({ ...record, signed_up: false }))
    for (const [there, away] of [[everyNight, allButOff], [walkIns(everyNight), walkIns(allButOff)]]) {
      expect(computeAttendance(input(away, { vacationWeeks }, config)).score).toBe(computeAttendance(input(there, {}, config)).score)
    }
  })

  it('leaves a raid they came to in that week as it was', () => {
    const config = { late_penalty_enabled: true, late_penalty_value: 1, attendance_type: 'points-per-raid', max_attendance_bonus: 100 }
    const late = [...allButOff, mark(OFF, { was_late: true })]
    const both = computeAttendance(input([...late, mark(thursday(OFF))], {}, config))
    expect(computeAttendance(input(late, { vacationWeeks }, config))).toEqual(both)
  })

  it('changes nothing in other weeks, or for a raider who made every raid', () => {
    const missedLast = nights(WEEKS.slice(0, 3)).map(date => mark(date))
    expect(computeAttendance(input(missedLast, { vacationWeeks }))).toEqual(computeAttendance(input(missedLast)))
    expect(computeAttendance(input(everyNight, { vacationWeeks }))).toEqual(computeAttendance(input(everyNight)))
  })

  it('gives a raider with no records at all credit for that week alone', () => {
    expect(computeAttendance(input([], { vacationWeeks }))).toMatchObject({ score: 2, raidsAttended: 2, raidsInWindow: 8 })
  })

  it('counts with the weekly minimum', () => {
    const config = { weekly_attendance_minimum: 1 }
    const oneANight = WEEKS.filter(week => week !== OFF).map(week => mark(week))
    expect(computeAttendance(input(oneANight, {}, config)).score).toBe(6)
    expect(computeAttendance(input(oneANight, { vacationWeeks }, config)).score).toBe(8)
  })

  it('counts with every one of their teams', () => {
    const team = (id: string, day: number): RaiderTeamSchedule => ({ id, raidDays: [day], raidsPerWeek: 1 })
    const teams = [team('ten', TUE), team('forty', THU)]
    const raidEvents = WEEKS.flatMap(week => [raid(week, 'ten'), raid(thursday(week), 'forty')])
    const records = WEEKS.filter(week => week !== OFF).flatMap(week => [mark(week, {}, 'ten'), mark(thursday(week), {}, 'forty')])
    for (const score of [computeBestTeamAttendance, computeCombinedAttendance]) {
      expect(score(input(records, { raidEvents }), teams).score).toBe(6)
      expect(score(input(records, { raidEvents, vacationWeeks }), teams).score).toBe(8)
    }
  })
})

describe('isInVacationWeek', () => {
  it.each([
    ['2026-12-07', false],
    ['2026-12-08', true],
    ['2026-12-14', true],
    ['2026-12-15', false],
  ])('has the seven days from the first one (%s)', (date, inWeek) => {
    expect(isInVacationWeek(date, [OFF])).toBe(inWeek)
    expect(isInVacationWeek(date, undefined)).toBe(false)
  })
})

describe('the reset week a date is in', () => {
  it.each([
    ['2026-12-08', 2, '2026-12-08'],
    ['2026-12-07', 2, '2026-12-01'],
    ['2026-12-08', 3, '2026-12-02'],
    // Across a new year, and the days a US clock changes.
    ['2027-01-01', 2, '2026-12-29'],
    ['2026-11-02', 2, '2026-10-27'],
    ['2027-03-15', 2, '2027-03-09'],
  ])('%s with reset day %i starts on %s', (date, resetDay, start) => {
    expect(getResetWeekStart(date, resetDay)).toBe(start)
  })

  it('moves by whole weeks across clock changes', () => {
    expect(addWeeks('2026-10-27', 1)).toBe('2026-11-03')
    expect(addWeeks('2027-03-09', 1)).toBe('2027-03-16')
    expect(addWeeks('2026-12-29', -52)).toBe('2025-12-30')
  })
})

describe('judgeRaidWeeks', () => {
  const judge = (records: AttendanceInput['records'], over: Partial<Parameters<typeof judgeRaidWeeks>[0]> = {}) =>
    Object.fromEntries(judgeRaidWeeks({ raids: RAIDS, records, teams: [], raidsPerWeek: 2, weekResetDay: 2, ...over }))
  const week = (...records: AttendanceInput['records']) => judge(records, { raids: RAIDS.slice(0, 2) })[WEEKS[0]]
  const [tue, thu] = nights(WEEKS.slice(0, 1))

  it('asks for every raid of the week', () => {
    expect(judge(everyNight)).toEqual(Object.fromEntries(WEEKS.map(start => [start, 'made'])))
    expect(judge(allButOff)).toEqual({ ...Object.fromEntries(WEEKS.map(start => [start, 'made'])), [OFF]: 'missed' })
    expect(week(mark(tue))).toBe('missed')
  })

  it.each([
    ['late', { was_late: true }, 'made'],
    ['benched', { attended: false, was_benched: true }, 'made'],
    ['excused', { attended: false, is_excused: true }, 'made'],
    ['signed up and absent', { attended: false }, 'missed'],
    ['a no-show', { attended: false, no_call_no_show: true }, 'missed'],
  ])('takes %s as %s', (_name, over, result) => {
    expect(week(mark(tue), mark(thu, over))).toBe(result)
  })

  it('says nothing about a week they were excused from, or one with no raids', () => {
    const excused = { attended: false, is_excused: true }
    expect(week(mark(tue, excused), mark(thu, excused))).toBeUndefined()
    expect(judge(everyNight, { raids: RAIDS.slice(0, 2) })).toEqual({ [WEEKS[0]]: 'made' })
  })

  it("asks for the guild's weekly minimum where that is fewer", () => {
    const one = judge([mark(tue)], { weeklyMinimum: 1 })
    expect(one[WEEKS[0]]).toBe('made')
    expect(one[WEEKS[1]]).toBe('missed')
  })

  it('asks for no more raids than a week has, so an extra night costs nobody', () => {
    const extra = raid('2026-11-28')
    expect(judge(everyNight, { raids: [...RAIDS, extra] })[WEEKS[0]]).toBe('made')
    expect(judge([mark(tue), mark(extra.raid_date)], { raids: [...RAIDS, extra] })[WEEKS[0]]).toBe('made')
  })

  describe('with teams', () => {
    const ten: RaiderTeamSchedule = { id: 'ten', raidDays: [TUE], raidsPerWeek: 1 }
    const forty: RaiderTeamSchedule = { id: 'forty', raidDays: [THU], raidsPerWeek: 1 }
    const raids = [raid(tue, 'ten'), raid(thu, 'forty')]
    const made = (teams: RaiderTeamSchedule[], records: AttendanceInput['records'], combined = false) =>
      judge(records, { raids, teams, combined })[WEEKS[0]]

    it('asks only for the raids of their own team', () => {
      expect(made([ten], [mark(tue, {}, 'ten')])).toBe('made')
      expect(made([ten], [])).toBe('missed')
    })

    it('lets a raid with another team make up for one they missed', () => {
      expect(made([ten], [mark(thu, {}, 'forty')])).toBe('made')
    })

    it('asks for one of their teams, or all of them when the guild scores teams together', () => {
      const onlyTen = [mark(tue, {}, 'ten')]
      expect(made([ten, forty], onlyTen)).toBe('made')
      expect(made([ten, forty], onlyTen, true)).toBe('missed')
      expect(made([ten, forty], [...onlyTen, mark(thu, {}, 'forty')], true)).toBe('made')
    })

    it('keeps the weeks a team raided on other nights', () => {
      const moved = { ...ten, raidDays: [0] }
      expect(made([moved], [mark(tue, {}, 'ten')])).toBe('made')
      expect(made([moved], [mark(tue, {}, 'ten'), mark(thu, {}, 'forty')], true)).toBe('made')
    })
  })
})

describe('countVacationWeeks', () => {
  const FIRST = '2026-09-01'
  /** One letter a week from the first: m made, x missed, - no raids. Today is in the week after the last. */
  const count = (pattern: string, uses: [week: number, given?: number][] = [], rules = { weeksRequired: 3, maxBanked: 1 }) =>
    countVacationWeeks({
      results: new Map([...pattern].flatMap((letter, i) => letter === '-' ? [] : [[addWeeks(FIRST, i), letter === 'm' ? 'made' : 'missed'] as const])),
      uses: uses.map(([week, given = week]) => ({ week_start: addWeeks(FIRST, week), given_on: addWeeks(FIRST, given) })),
      rules, firstDay: FIRST, today: addWeeks(FIRST, pattern.length), weekResetDay: 2,
    })

  it.each([
    ['', 0, 0],
    ['mm', 0, 2],
    ['mmm', 1, 0],
    ['mmxmm', 0, 2],
    ['mm-m', 1, 0],
    // A full bank waits: the weeks made meanwhile don't count toward another.
    ['mmmmm', 1, 0],
    ['mmmx', 1, 0],
  ])('after %s has %i banked and %i toward the next', (pattern, banked, streak) => {
    expect(count(pattern)).toEqual({ banked, streak })
  })

  it('banks as many as the guild allows', () => {
    expect(count('mmmmmmm', [], { weeksRequired: 3, maxBanked: 2 })).toEqual({ banked: 2, streak: 0 })
    expect(count('mmmmm', [], { weeksRequired: 3, maxBanked: 2 })).toEqual({ banked: 1, streak: 2 })
    expect(count('mm', [], { weeksRequired: 1, maxBanked: 4 })).toEqual({ banked: 2, streak: 0 })
  })

  it('spends one, and starts on the next after it', () => {
    expect(count('mmmxm', [[3]])).toEqual({ banked: 0, streak: 1 })
    expect(count('mmmxmmm', [[3]])).toEqual({ banked: 1, streak: 0 })
  })

  it('does not count the week off itself, made or missed', () => {
    const rules = { weeksRequired: 2, maxBanked: 2 }
    expect(count('mmmxm', [[3]], rules)).toEqual({ banked: 1, streak: 0 })
    expect(count('mmmmm', [[3]], rules)).toEqual({ banked: 1, streak: 0 })
  })

  it('pays for a week booked ahead when it is given, so the next one can start', () => {
    expect(count('mmmmm', [[9, 3]])).toEqual({ banked: 0, streak: 2 })
  })

  it('pays for a past week in that week', () => {
    expect(count('mmmxmm', [[3, 5]])).toEqual({ banked: 0, streak: 2 })
  })

  it('ignores one paid for before this expansion, and the week in progress', () => {
    expect(count('mmm', [[-2]])).toEqual({ banked: 1, streak: 0 })
    expect(countVacationWeeks({
      results: new Map([[FIRST, 'missed']]), uses: [], rules: { weeksRequired: 3, maxBanked: 1 }, firstDay: FIRST, today: '2026-09-07', weekResetDay: 2,
    })).toEqual({ banked: 0, streak: 0 })
  })
})
