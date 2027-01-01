import type { AttendanceRecord, ScoringConfig } from '../types'
import { DEFAULT_SETTINGS } from './defaults'

/** What one raid is worth in points-per-raid mode, from 0 to 1. */
export function raidPoints(record: AttendanceRecord, config: ScoringConfig): number {
  if (record.no_call_no_show || record.is_excused) return 0

  // Officer override: use exact points value instead of computed
  if (record.points_override != null) return Math.min(record.points_override, 1.0)

  const attendancePointsPerRaid = 1 - config.signup_weight
  let points = record.signed_up ? config.signup_weight : 0
  // Benched = full attendance credit (available but not needed)
  if (record.was_benched) {
    points += attendancePointsPerRaid
  } else if (record.attended) {
    // Late penalty: reduce attendance portion
    points += record.was_late && config.late_early_penalty_enabled
      ? Math.max(0, attendancePointsPerRaid - (config.late_early_penalty_value || 0))
      : attendancePointsPerRaid
  }
  return Math.min(points, 1.0)
}

/**
 * What one raid adds to the score next to the other raids of its week, for
 * picking the best ones. Only comparable within one guild's settings: the
 * percentage modes give every raid the same weight, take off the late penalty,
 * and count a signup only where the score does.
 */
export function raidWorth(record: AttendanceRecord, config: ScoringConfig): number {
  if (config.attendance_type === 'points-per-raid') return raidPoints(record, config)
  if (record.no_call_no_show || record.is_excused) return 0
  const signup = record.signed_up && config.attendance_type === 'linear' && config.use_signups ? config.signup_weight : 0
  if (record.was_benched) return 1 + signup
  if (!record.attended) return signup
  return 1 + signup - (record.was_late && config.late_early_penalty_enabled ? config.late_early_penalty_value || 0 : 0)
}

/**
 * Calculate attendance score based on guild settings.
 *
 * Three modes:
 * - points-per-raid: flat points per attended/signed-up raid (default)
 * - linear: percentage-based scaling
 * - breakpoint: tiered bonuses at thresholds
 *
 * NCNS raids are excluded entirely (not counted as 0, just skipped).
 */
export function calculateAttendanceScore(
  records: AttendanceRecord[],
  totalRaids: number,
  settings: Partial<ScoringConfig> = {}
): number {
  const config = { ...DEFAULT_SETTINGS, ...settings } as ScoringConfig

  if (records.length === 0 || totalRaids === 0) return 0

  const latePenaltyEnabled = config.late_early_penalty_enabled
  const latePenaltyValue = config.late_early_penalty_value || 0

  // Count attended raids (benched counts as attended for scoring)
  // Excused absences excluded from both numerator and denominator.
  // NCNS excluded from numerator only (missing a raid still hurts your percentage).
  // Late attended raids (not benched) are tracked separately so linear and
  // breakpoint modes can subtract the per-raid penalty from the numerator.
  let attendedCount = 0
  let signedUpCount = 0
  let excusedCount = 0
  let lateCount = 0

  records.forEach(r => {
    if (r.is_excused) { excusedCount++; return }
    if (r.no_call_no_show) return
    if (r.attended || r.was_benched) attendedCount++
    if (r.signed_up) signedUpCount++
    if (r.attended && !r.was_benched && r.was_late && latePenaltyEnabled) lateCount++
  })

  const effectiveTotal = totalRaids - excusedCount
  if (effectiveTotal <= 0) return 0
  const adjustedAttended = Math.max(0, attendedCount - lateCount * latePenaltyValue)
  const attendancePercentage = adjustedAttended / effectiveTotal

  if (config.attendance_type === 'points-per-raid') {
    const totalScore = records.reduce((sum, record) => sum + raidPoints(record, config), 0)
    return Math.min(totalScore, config.max_attendance_bonus)
  } else if (config.attendance_type === 'linear') {
    const baseScore = attendancePercentage * config.max_attendance_bonus

    if (config.use_signups) {
      const signupPercentage = signedUpCount / effectiveTotal
      const signupBonus = signupPercentage * config.max_attendance_bonus * config.signup_weight
      return Math.min(baseScore + signupBonus, config.max_attendance_bonus)
    }

    return Math.min(baseScore, config.max_attendance_bonus)
  } else {
    if (attendancePercentage >= config.max_attendance_threshold) {
      return config.max_attendance_bonus
    } else if (attendancePercentage >= config.middle_attendance_threshold) {
      return config.middle_attendance_bonus
    } else if (attendancePercentage >= config.bottom_attendance_threshold) {
      return config.bottom_attendance_bonus
    }
    return 0
  }
}
