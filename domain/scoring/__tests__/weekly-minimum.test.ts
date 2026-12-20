import { describe, expect, it } from 'vitest'
import { computeAttendance } from '../attendance'
import type { AttendanceInput, ScoringConfig } from '../../types'

// "Minimum raids per week for full credit": a week with that many raids counts
// as a full week. Made-up guild: raids on Tuesday, Thursday and Saturday, with
// a Tuesday reset, so Dec 31 counts Dec 1 to Dec 28.

const WEEKS = [
  ['2026-12-01', '2026-12-03', '2026-12-05'],
  ['2026-12-08', '2026-12-10', '2026-12-12'],
  ['2026-12-15', '2026-12-17', '2026-12-19'],
  ['2026-12-22', '2026-12-24', '2026-12-26'],
]
const MODES = ['points-per-raid', 'linear', 'breakpoint'] as const
type Mark = AttendanceInput['records'][number]

const raid = (date: string) => ({ id: date, raid_date: date })
const mark = (date: string, over: Partial<Mark> = {}): Mark => ({
  raid_event_id: date, signed_up: true, attended: true, no_call_no_show: false, ...over,
})
/** Attended the first `count` raids of every week. */
const attended = (count: number) => WEEKS.flatMap(week => week.slice(0, count)).map(date => mark(date))

const scored = (
  records: Mark[],
  config: Partial<ScoringConfig> & { weekly_attendance_minimum?: number | null },
  over: Partial<AttendanceInput> = {},
) => computeAttendance({
  records,
  raidEvents: WEEKS.flat().map(raid),
  raidDays: [],
  asOfDate: '2026-12-31',
  config: {
    max_attendance_bonus: 12, middle_attendance_bonus: 6, bottom_attendance_bonus: 3, use_signups: false, ...config,
  },
  ...over,
})

describe('a weekly minimum of 2, with 3 raids a week', () => {
  const guilds = [['no team', {}], ['a team', { weeklyAttendanceCap: 3 }]] as const

  describe.each(guilds)('for a raider on %s', (_name, over) => {
    it.each(MODES)('gives 2 raids a week the same credit as all 3 (%s)', attendance_type => {
      const config = { attendance_type, weekly_attendance_minimum: 2 }
      expect(scored(attended(2), config, over)).toMatchObject({ score: 12, raidsAttended: 8, raidsInWindow: 8 })
      expect(scored(attended(3), config, over)).toMatchObject({ score: 12, raidsAttended: 12, raidsInWindow: 12 })
    })

    it('counts 1 raid a week as half a week when credit is a percentage, and as 1 raid when it is points', () => {
      expect(scored(attended(1), { attendance_type: 'linear', weekly_attendance_minimum: 2 }, over).score).toBe(6)
      expect(scored(attended(1), { attendance_type: 'points-per-raid', weekly_attendance_minimum: 2 }, over).score).toBe(4)
    })

    it('gives points only for the weeks that reach it', () => {
      const records = [...WEEKS[0].slice(0, 2), WEEKS[1][0], ...WEEKS[2]].map(date => mark(date))
      // A full week, 1 raid, a full week, nothing.
      expect(scored(records, { attendance_type: 'points-per-raid', weekly_attendance_minimum: 2 }, over).score).toBe(7)
    })
  })

  it('fills the rest of a week at the raider\'s own rate', () => {
    const unsigned = attended(2).map(record => ({ ...record, signed_up: false }))
    const config = { attendance_type: 'points-per-raid', weekly_attendance_minimum: 2, signup_weight: 0.25 } as const
    expect(scored(unsigned, config).score).toBe(9)
    expect(scored(attended(3).map(record => ({ ...record, signed_up: false })), config).score).toBe(9)
  })

  it('counts Standby toward the minimum, and a signup or a no-show not', () => {
    const second = (over: Partial<Mark>) => WEEKS.flatMap(([first, next]) => [mark(first), mark(next, { attended: false, ...over })])
    const config = { attendance_type: 'linear', weekly_attendance_minimum: 2 } as const
    expect(scored(second({ was_benched: true }), config).score).toBe(12)
    expect(scored(second({}), config).score).toBe(6)
    expect(scored(second({ no_call_no_show: true }), config).score).toBe(6)
  })

  it('counts a raid with another team toward the minimum', () => {
    const over = {
      weeklyAttendanceCap: 3,
      fillInEvents: WEEKS.map(([, , date]) => ({ id: `other-${date}`, raid_date: date })),
      fillInRecords: WEEKS.map(([, , date]) => ({ raid_event_id: `other-${date}`, attended: true })),
    }
    for (const attendance_type of MODES) {
      const unsigned = attended(1).map(record => ({ ...record, signed_up: attendance_type !== 'points-per-raid' }))
      const credit = scored(unsigned, { attendance_type, weekly_attendance_minimum: 2 }, over).score
      expect(credit).toBe(attendance_type === 'points-per-raid' ? 9 : 12)
    }
  })

  it('says which raids counted', () => {
    const result = scored(attended(2), { attendance_type: 'linear', weekly_attendance_minimum: 2 })
    expect(result.countedEventIds?.slice().sort()).toEqual(WEEKS.flatMap(week => week.slice(0, 2)))
  })

  it('goes by reset weeks, not calendar weeks', () => {
    // Saturday Dec 5 and Monday Dec 7 share a Tuesday reset week; with a Monday reset they do not.
    const events = ['2026-12-03', '2026-12-05', '2026-12-07', '2026-12-08'].map(raid)
    const records = ['2026-12-05', '2026-12-07'].map(date => mark(date))
    const config = { attendance_type: 'linear', weekly_attendance_minimum: 2, max_attendance_bonus: 12 } as const
    expect(scored(records, config, { raidEvents: events, weekResetDay: 2 })).toMatchObject({ raidsAttended: 2, raidsInWindow: 3 })
    expect(scored(records, config, { raidEvents: events, weekResetDay: 1 })).toMatchObject({ raidsAttended: 2, raidsInWindow: 4 })
  })
})

describe('an excused raid', () => {
  const excused = { attended: false, signed_up: false, is_excused: true }
  const places = [0, 1, 2]

  // One raid made, one excused and one skipped, with the excused raid on each night of the week in turn.
  it.each(['linear', 'breakpoint'] as const)('does not make up for a skipped one (%s)', attendance_type => {
    for (const place of places) {
      for (const over of [{}, { weeklyAttendanceCap: 3 }]) {
        const records = WEEKS.flatMap(week => [mark(week[place], excused), mark(week[(place + 1) % 3])])
        expect(scored(records, { attendance_type, weekly_attendance_minimum: 2 }, over)).toMatchObject({ score: 6, raidsAttended: 4, raidsInWindow: 8 })
      }
    }
  })

  it('leaves a week with skipped raids in the total', () => {
    const records = [mark(WEEKS[0][2], excused), ...WEEKS.slice(1).flat().map(date => mark(date))]
    expect(scored(records, { attendance_type: 'linear', weekly_attendance_minimum: 1 })).toMatchObject({ score: 9.818181818181818 })
  })

  it('lowers what the week asks for when too few raids are left', () => {
    const records = WEEKS.flatMap(([first, ...rest]) => [mark(first), ...rest.map(date => mark(date, excused))])
    expect(scored(records, { attendance_type: 'linear', weekly_attendance_minimum: 2 }).score).toBe(12)
  })
})

describe('points per raid', () => {
  const points = { attendance_type: 'points-per-raid', weekly_attendance_minimum: 2 } as const

  it('shows every raid the raider made, and leaves out only the ones a full week did not need', () => {
    const made = [WEEKS[0], WEEKS[1], WEEKS[2].slice(0, 2), WEEKS[3].slice(0, 1)].flat()
    const result = scored(made.map(date => mark(date)), points)
    // Three full weeks and 1 of 3 raids.
    expect(result).toMatchObject({ score: 10, raidsAttended: 9, raidsInWindow: 11 })
    expect(result.countedEventIds?.slice().sort()).toEqual([...WEEKS[0], ...WEEKS[1], ...WEEKS[2].slice(0, 2), ...WEEKS[3]])
  })

  it('never pays a week less than the raids made in it, fill-ins included', () => {
    const [[own, ...others], busy] = WEEKS
    const result = scored([own, busy[0], busy[1]].map(date => mark(date)), { ...points, signup_weight: 0 }, {
      raidEvents: [own, ...busy].map(raid),
      weeklyAttendanceCap: 3,
      fillInEvents: others.map(date => ({ id: `other-${date}`, raid_date: date })),
      fillInRecords: others.map(date => ({ raid_event_id: `other-${date}`, attended: true })),
    })
    // 1 raid and 2 fill-ins, then 2 of 3 raids.
    expect(result.score).toBe(6)
  })

  it("pays a full week for the team's raid days, not for a bonus raid the raider missed", () => {
    for (const over of [{ teamRaidDays: 2 }, { teamRaidDays: 2, weeklyAttendanceCap: 2 }]) {
      expect(scored(attended(2), points, over).score).toBe(8)
    }
    expect(scored(attended(2), points, { teamRaidDays: 3 }).score).toBe(12)
    // A bonus raid the raider made still counts where it did without the setting.
    expect(scored(attended(3), points, { teamRaidDays: 2 }).score).toBe(12)
    expect(scored(attended(3), { ...points, weekly_attendance_minimum: null }, { teamRaidDays: 2 }).score).toBe(12)
  })
})

describe('a weekly minimum never costs a raider', () => {
  it('credit for raiding more than the minimum', () => {
    const config = { attendance_type: 'points-per-raid', weekly_attendance_minimum: 1, max_attendance_bonus: 20 } as const
    for (const over of [{}, { weeklyAttendanceCap: 3 }]) expect(scored(attended(3), config, over).score).toBe(12)
  })

  it('credit for a busy week when they miss a quiet one', () => {
    const [busy, [quiet]] = WEEKS
    const raidEvents = [...busy, quiet].map(raid)
    const records = busy.map(date => mark(date))
    // 3 of 4 raids. Counting one raid a week would make it 1 of 2.
    expect(scored(records, { attendance_type: 'linear', weekly_attendance_minimum: 1 }, { raidEvents }))
      .toMatchObject({ score: 9, raidsAttended: 3, raidsInWindow: 4 })
  })

  it('credit for being late to a raid they did not need', () => {
    const records = WEEKS.flatMap(([first, ...rest]) => [mark(first, { was_late: true }), ...rest.map(date => mark(date))])
    const config = { late_early_penalty_enabled: true, late_early_penalty_value: 0.25, weekly_attendance_minimum: 2 }
    for (const attendance_type of MODES) expect(scored(records, { ...config, attendance_type }).score).toBe(12)
  })

  it.each(['linear', 'breakpoint'] as const)('credit for signing up to the raid they were late to (%s)', attendance_type => {
    const records = WEEKS.flatMap(([first, ...rest]) => [mark(first, { was_late: true }), ...rest.map(date => mark(date, { signed_up: false }))])
    const config = { attendance_type, late_early_penalty_enabled: true, late_early_penalty_value: 0.25, max_attendance_threshold: 1 }
    expect(scored(records, { ...config, weekly_attendance_minimum: 2 }).score).toBe(12)
  })

  it('their place past the minimum raids check', () => {
    const config = { minimum_raid_days_enabled: true, minimum_raid_days: 3, weekly_attendance_minimum: 1 }
    const result = scored(WEEKS[0].map(date => mark(date)), { ...config, attendance_type: 'linear' }, { newMemberMode: 'minimum_gate' })
    expect(result.isEligible).toBe(true)
  })

  it('anything, over random raids, marks, teams and settings', () => {
    let seed = 7
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)]
    let higher = 0

    for (let round = 0; round < 4000; round++) {
      const dates = Array.from({ length: 28 }, (_, day) => `2026-12-${String(day + 1).padStart(2, '0')}`).filter(() => random() < 0.4)
      const records = dates.filter(() => random() < 0.8).map(date => {
        const status = pick(['attended', 'attended', 'attended', 'late', 'benched', 'excused', 'no-show', 'signed-up'])
        return mark(date, {
          signed_up: random() < 0.6,
          attended: status === 'attended' || status === 'late',
          was_late: status === 'late',
          was_benched: status === 'benched',
          is_excused: status === 'excused',
          no_call_no_show: status === 'no-show',
          points_override: random() < 0.05 ? pick([0, 0.5, 1]) : null,
        })
      })
      const fillIns = dates.filter(() => random() < 0.2)
      const over: Partial<AttendanceInput> = {
        raidEvents: dates.map(raid),
        weekResetDay: pick([0, 1, 2, 3, 4, 5, 6]),
        newMemberMode: 'minimum_gate',
        teamRaidDays: pick([undefined, 1, 2, 3, 4]),
        ...(random() < 0.5 && {
          weeklyAttendanceCap: pick([1, 2, 3, 4]),
          fillInEvents: fillIns.map(date => ({ id: `other-${date}`, raid_date: date })),
          fillInRecords: fillIns.map(date => ({ raid_event_id: `other-${date}`, attended: true })),
        }),
      }
      const config: Partial<ScoringConfig> = {
        attendance_type: pick(MODES),
        use_signups: random() < 0.5,
        signup_weight: pick([0, 0.25, 0.5]),
        max_attendance_bonus: pick([12, 20, 100]),
        late_early_penalty_enabled: random() < 0.5,
      }
      const blank = scored(records, config, over)
      expect(scored(records, { ...config, weekly_attendance_minimum: null }, over)).toEqual(blank)

      const withMinimum = scored(records, { ...config, weekly_attendance_minimum: pick([1, 2, 3, 4, 5, 6, 7]) }, over)
      expect(withMinimum.score).toBeGreaterThanOrEqual(blank.score)
      expect(withMinimum.score).toBeLessThanOrEqual(config.max_attendance_bonus!)
      if (blank.isEligible) expect(withMinimum.isEligible).toBe(true)
      expect(withMinimum.raidsInWindow).toBe(withMinimum.countedEventIds?.length)
      // Points never hide a raid that was made, up to the raids shown.
      if (config.attendance_type === 'points-per-raid') {
        expect(withMinimum.raidsAttended).toBe(Math.min(blank.raidsAttended, withMinimum.raidsInWindow || Infinity))
      }
      if (withMinimum.score > blank.score) higher++
    }
    expect(higher).toBeGreaterThan(500)
  })
})

describe('a weekly minimum that asks for nothing new', () => {
  it.each(MODES)('changes no number when every week has that many raids or fewer (%s)', attendance_type => {
    for (const count of [0, 1, 2, 3]) {
      for (const minimum of [3, 7]) {
        expect(scored(attended(count), { attendance_type, weekly_attendance_minimum: minimum })).toEqual(scored(attended(count), { attendance_type }))
      }
    }
  })
})
