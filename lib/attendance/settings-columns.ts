/**
 * The guild_settings columns an attendance score depends on: every setting the
 * engine reads for it, whether a raider's teams are scored together, whether
 * raiders can take weeks off, the new member mode, the reset day and the guild's
 * own raid days. A route that scores attendance reads this list. For a setting
 * that is not read, the engine uses its default, so the score would differ from
 * the website's with no error.
 */
export const ATTENDANCE_SETTINGS_COLUMNS =
  'attendance_type, rolling_attendance_weeks, use_signups, signup_weight, max_attendance_bonus, max_attendance_threshold, middle_attendance_bonus, middle_attendance_threshold, bottom_attendance_bonus, bottom_attendance_threshold, late_early_penalty_enabled, late_early_penalty_value, minimum_raid_days_enabled, minimum_raid_days, weekly_attendance_minimum, combined_team_attendance, vacation_weeks_enabled, new_member_mode, week_reset_day, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day'
