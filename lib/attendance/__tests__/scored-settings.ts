/**
 * One case for each guild setting that changes an attendance score. A route that
 * names the settings it reads has to give `score` in all of them: with the
 * setting left out, the engine uses its default and the score is `without`.
 */

type Mark = 'made' | 'made, no signup' | 'late' | 'missed'

/** The guild raids on Wednesdays. On 31 December with a Tuesday reset, the last one does not count yet. */
export const WEDNESDAYS = ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']

/** The database's own defaults for a new guild. */
export const SETTINGS_ROW = {
  attendance_type: 'points-per-raid', rolling_attendance_weeks: 4, week_reset_day: 2, new_member_mode: 'raw',
  use_signups: true, signup_weight: 0.25,
  max_attendance_bonus: 4, max_attendance_threshold: 0.9,
  middle_attendance_bonus: 2, middle_attendance_threshold: 0.5,
  bottom_attendance_bonus: 1, bottom_attendance_threshold: 0.25,
  late_early_penalty_enabled: true, late_early_penalty_value: 0.25,
  minimum_raid_days_enabled: true, minimum_raid_days: 2, weekly_attendance_minimum: null,
  raid_days_per_week: 1, first_raid_day: 3, second_raid_day: null, third_raid_day: null, fourth_raid_day: null, fifth_raid_day: null,
}

interface SettingCase {
  setting: keyof typeof SETTINGS_ROW
  over: Partial<Record<keyof typeof SETTINGS_ROW, unknown>>
  marks: Mark[]
  score: number
  without: number
}

const every = (mark: Mark): Mark[] => WEDNESDAYS.map(() => mark)
const firstMade = (count: number): Mark[] => WEDNESDAYS.map((_date, i) => (i < count ? 'made' : 'missed'))
const linear = { attendance_type: 'linear' }
const breakpoint = { attendance_type: 'breakpoint' }

export const SCORED_SETTINGS: SettingCase[] = [
  { setting: 'attendance_type', over: linear, marks: every('made, no signup'), score: 4, without: 3 },
  { setting: 'rolling_attendance_weeks', over: { rolling_attendance_weeks: 2 }, marks: every('made'), score: 2, without: 4 },
  { setting: 'week_reset_day', over: { ...linear, use_signups: false, week_reset_day: 4 }, marks: ['missed', 'made', 'made', 'made', 'made'], score: 4, without: 3 },
  { setting: 'use_signups', over: { ...linear, use_signups: false }, marks: firstMade(3), score: 3, without: 3.75 },
  { setting: 'signup_weight', over: { signup_weight: 0.5 }, marks: every('made, no signup'), score: 2, without: 3 },
  { setting: 'max_attendance_bonus', over: { ...breakpoint, max_attendance_bonus: 6 }, marks: every('made'), score: 6, without: 4 },
  { setting: 'max_attendance_threshold', over: { ...breakpoint, max_attendance_threshold: 0.75 }, marks: firstMade(3), score: 4, without: 2 },
  { setting: 'middle_attendance_bonus', over: { ...breakpoint, middle_attendance_bonus: 3 }, marks: firstMade(2), score: 3, without: 2 },
  { setting: 'middle_attendance_threshold', over: { ...breakpoint, middle_attendance_threshold: 0.75 }, marks: firstMade(2), score: 1, without: 2 },
  { setting: 'bottom_attendance_bonus', over: { ...breakpoint, bottom_attendance_bonus: 0 }, marks: firstMade(1), score: 0, without: 1 },
  { setting: 'bottom_attendance_threshold', over: { ...breakpoint, bottom_attendance_threshold: 0.4 }, marks: firstMade(1), score: 0, without: 1 },
  { setting: 'late_early_penalty_enabled', over: { late_early_penalty_enabled: false }, marks: every('late'), score: 4, without: 3 },
  { setting: 'late_early_penalty_value', over: { late_early_penalty_value: 0.5 }, marks: every('late'), score: 2, without: 3 },
]

/** The raider's marks as attendance_records rows. */
export const markRows = (characterId: string, marks: Mark[]) => WEDNESDAYS.flatMap((date, i) => marks[i] === 'missed' ? [] : [{
  character_id: characterId, raid_event_id: date, attended: true, signed_up: marks[i] !== 'made, no signup', was_late: marks[i] === 'late',
  no_call_no_show: false, was_benched: false, is_excused: false, points_override: null,
}])
