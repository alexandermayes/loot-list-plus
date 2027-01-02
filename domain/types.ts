/**
 * Canonical domain types for the loot scoring system.
 *
 * These types are the single source of truth for scoring inputs/outputs.
 * They replace the non-exported interfaces in utils/calculations.ts
 * and the various inline type definitions across page components.
 */

// ─── Scoring Configuration ──────────────────────────────────

/**
 * Scoring-relevant subset of guild_settings.
 * Replaces the non-exported GuildSettings interface in calculations.ts.
 *
 * Named ScoringConfig to distinguish from the full guild_settings DB row.
 * Re-exported as GuildSettings for backward compatibility.
 */
export interface ScoringConfig {
  attendance_type: 'linear' | 'breakpoint' | 'points-per-raid'
  rolling_attendance_weeks: number
  use_signups: boolean
  signup_weight: number
  max_attendance_bonus: number
  max_attendance_threshold: number
  middle_attendance_bonus: number
  middle_attendance_threshold: number
  bottom_attendance_bonus: number
  bottom_attendance_threshold: number
  guild_rank_bonuses_enabled: boolean
  rank_modifiers: Record<string, number>
  raid_roles_overall_bonus_priority: boolean
  role_modifiers: Record<string, number>
  /** Toggle for per-character score modifiers (permanent and per-week). */
  single_raider_overall_bonus: boolean
  /**
   * Per-character score modifiers, keyed by character id. Each raider can stack
   * multiple entries; the engine sums all currently-active ones. Entries can
   * have a start date and an end date, so a bonus can begin next week. Applied
   * to every item's score. See {@link RaiderBonusEntry}.
   */
  single_raider_modifiers: Record<string, RaiderBonusEntry[]>
  minimum_raid_days_enabled: boolean
  minimum_raid_days: number
  /** Raids in a reset week that make it a full week of credit. Null or absent means every raid counts. */
  weekly_attendance_minimum?: number | null
  /**
   * Score each raider once, on the raids of every team they are on
   * (computeCombinedAttendance). Off or absent: each team on its own, and their
   * best team where there is room for one number. computeAttendance does not
   * read it: whoever scores a raider on teams picks the function.
   */
  combined_team_attendance?: boolean
  /** Raiders can bank a week off (domain/scoring/vacation.ts). Off or absent: the weeks below do nothing. */
  vacation_weeks_enabled?: boolean
  /** Weeks a raider has to make in a row to bank one. */
  vacation_weeks_required?: number
  /** The most they can have banked. */
  vacation_weeks_max_banked?: number
  late_early_penalty_enabled: boolean
  late_early_penalty_value: number
  // Trial system
  trial_penalty_enabled: boolean
  trial_penalty_value: number
  trial_auto_promote_enabled: boolean
  trial_auto_promote_weeks: number
  new_members_start_as_trial: boolean
  // BLP
  blp_enabled: boolean
  blp_increment: number
  blp_maximum: number
  /** When true, benched raiders accrue BLP alongside attendees. Off = attendees only. */
  blp_includes_benched: boolean
  // Donations
  donation_bonuses_enabled: boolean
  donation_cap_enabled: boolean
  donation_cap_points: number
  donation_bonus_type: 'permanent' | 'rolling' | 'hard-reset'
  /** Window for rolling-decay mode. Null = fall back to rolling_attendance_weeks. */
  donation_rolling_weeks: number | null
  /** Anchor date for hard-reset mode (YYYY-MM-DD). Null = no reset yet, include all. */
  donation_reset_at: string | null
  /**
   * Loot list rule, not a scoring input: when true, an item awarded from a
   * raider's approved list locks the rank it held for the rest of the tier.
   * Lives here because ScoringConfig mirrors the guild_settings row; the
   * scoring engine never reads it.
   */
  award_slot_lock_enabled?: boolean
}

/** Backward-compatible alias */
export type GuildSettings = ScoringConfig

/**
 * One per-raider score modifier. Positive = bonus, negative = penalty.
 * `expires_at` null means permanent; a YYYY-MM-DD date means the entry only
 * applies while the evaluation date is on or before it (used for "this week"
 * boosts/penalties that fall off at the next reset). `starts_at` delays the
 * entry until that date (used for "next week" rewards). Both ends are inclusive.
 */
export interface RaiderBonusEntry {
  amount: number
  /** YYYY-MM-DD last day the entry counts, or null for no end. */
  expires_at: string | null
  /** YYYY-MM-DD first day the entry counts. Null or absent means it counts now. */
  starts_at?: string | null
  /** Officer-written reason, shown to raiders in their score breakdown. Max 60 characters. */
  label?: string | null
  /** Shared by every entry added from one pasted list, so the list can be removed together. */
  batch_id?: string | null
}

// ─── Attendance ──────────────────────────────────────────────

export interface AttendanceRecord {
  signed_up: boolean
  attended: boolean
  no_call_no_show: boolean
  was_late?: boolean
  was_benched?: boolean
  is_excused?: boolean
  points_override?: number | null
}

// ─── Donations ───────────────────────────────────────────────

/**
 * Minimal donation record for scoring.
 * The full DB row (kind, amount_text, note, character_id, etc.) is irrelevant
 * to score computation — only the signed point value and award date matter.
 */
export interface DonationRecord {
  /** Signed score impact. Negative = clawback / revocation. */
  points: number
  /** YYYY-MM-DD */
  awarded_at: string
}

// ─── Item Priority ───────────────────────────────────────────

export interface ItemPriority {
  role_priorities: Record<string, number | null>
  class_priorities: Record<string, number | null>
  character_priorities: Record<string, number | null>
  priority_bonuses: { role: number; class: number; character: number }
}

// ─── Attendance Engine Types ─────────────────────────────────

/** Canonical attendance status, derived from 5 boolean flags */
export type AttendanceStatus =
  | 'attended'    // Full credit
  | 'late'        // Attended but late
  | 'benched'     // Available but sat out
  | 'no_show'     // Unexcused absence (excluded from totals)
  | 'excused'     // Excused absence (excluded from totals, like NCNS)
  | 'signed_up'   // Signed up but didn't attend
  | 'absent'      // Not present, no signup

/** A raid event for attendance computation */
export interface RaidEvent {
  id: string
  raid_date: string  // YYYY-MM-DD
  /**
   * Officer-created off-schedule raid. When true, the scoring engine
   * bypasses the day-of-week filter so the event counts even on a date
   * that isn't part of the configured schedule.
   */
  is_bonus?: boolean
  /**
   * Owning raid team. null = guild-wide (legacy or untagged) event.
   * Optional for backward compatibility with callers that don't model teams.
   */
  raid_team_id?: string | null
}

/** Input for computeAttendance() */
export interface AttendanceInput {
  /** Raw attendance records with raid event IDs */
  records: {
    raid_event_id: string
    signed_up: boolean
    attended: boolean
    no_call_no_show: boolean
    was_late?: boolean
    was_benched?: boolean
    is_excused?: boolean
    points_override?: number | null
  }[]
  /** All raid events in the period (pre-filtered by guild_id, is_skipped) */
  raidEvents: RaidEvent[]
  config: Partial<ScoringConfig>
  /** Configured raid days as JS day numbers (0=Sun, 6=Sat). Empty = no filtering. */
  raidDays: number[]
  /** For fair/minimum_gate mode: character's guild join date (YYYY-MM-DD). */
  memberJoinedAt?: string
  /** Defaults to today. Pass explicitly for deterministic tests. */
  asOfDate?: string  // YYYY-MM-DD
  /**
   * Expansion raid start date (YYYY-MM-DD). When set, the rolling window's
   * lower bound is clamped to this date so events from before the expansion
   * started (e.g., auto-created blanks from `/api/raid-events/ensure`) don't
   * leak into the denominator.
   */
  raidStartDate?: string
  /** New member mode: 'raw' | 'fair' | 'minimum_gate'. Defaults to 'raw'. */
  newMemberMode?: 'raw' | 'fair' | 'minimum_gate'
  /**
   * Fill-in credit: additional guild events (from other teams) where
   * the character has attendance. These contribute to the numerator
   * (raids attended) but NOT the denominator (expected raids).
   * Capped per week at the team's raids_per_week.
   */
  fillInEvents?: RaidEvent[]
  /** Attendance records for fill-in events. Only needs raid_event_id + attended. */
  fillInRecords?: { raid_event_id: string; attended: boolean }[]
  /**
   * Max attendance credits per week: a team's raid days. Omit when scoring the
   * whole guild. The guild's own weekly minimum comes from `config`.
   */
  weeklyAttendanceCap?: number
  /**
   * How many days a week the raider's team raids, or the busiest team for a
   * raider on no team. Pass it whatever the page shows, and leave it out only in
   * a guild with no teams. With points per raid, a week that reaches the guild's
   * weekly minimum pays for at most this many raids, so every page pays
   * the same. Unlike weeklyAttendanceCap, it never leaves out a raid the raider
   * made, and it does nothing when the minimum is blank.
   */
  teamRaidDays?: number
  /**
   * Day of week (0=Sun..6=Sat) that anchors the WoW reset week. Default 2 (Tue, NA).
   * The current reset week is treated as in-progress and excluded from scoring;
   * raids from that week start counting after the next reset. Also anchors the
   * per-week capping windows.
   */
  weekResetDay?: number
  /**
   * Raider's raid team. Enables team-aware event filtering:
   *  - `undefined` (omitted): legacy behavior. Dedup by date, no team filter.
   *  - `string`: raider is on this team. Events on other teams are excluded;
   *    same-date team + null-team events are deduped, preferring the event
   *    that holds the raider's record (tiebreak: team > null).
   *  - `null`: raider has no team membership. One raid per night counts,
   *    whichever team ran it, preferring the one they are marked on.
   */
  raiderTeamId?: string | null
  /**
   * Raids held on nights the raider's team has since moved away from
   * (findOldNightRaids, only those someone is marked on). They count although
   * they are off the team's raid days now.
   */
  oldNightRaidIds?: ReadonlySet<string>
  /**
   * The weeks this raider takes off, as the first day of each (YYYY-MM-DD). A raid
   * they miss in one counts as made. Read them with readVacationWeeks, which gives
   * none in a guild that has vacation weeks off.
   */
  vacationWeeks?: readonly string[]
}

/** Result from computeAttendance() */
export interface AttendanceResult {
  score: number
  raidsAttended: number
  raidsInWindow: number
  isEligible: boolean  // false when minimum_gate and raids < minimum_raid_days
  /** Which raids make up raidsInWindow, so a page can show them. Never an input to the score. */
  countedEventIds?: string[]
  /** Raids with another team that count toward raidsAttended. */
  fillInEventIds?: string[]
  /** Which of countedEventIds they missed, and made up for with one of those raids. */
  coveredEventIds?: string[]
}

// ─── Score Engine Types ─────────────────────────────────────

/** Character context needed for score computation */
export interface CharacterContext {
  characterId: string
  specId: string | null
  /** Spec roles: e.g. ['tank'], ['physical', 'tank'], ['healer'] */
  specRoles: string[]
  /** Guild rank name: e.g. 'Officer', 'Raider' */
  guildRank: string
  /** 'trial' | 'full' */
  membershipStatus: string
}

/** Structured input for computeScore() */
export interface ScoreInput {
  itemRank: number
  character: CharacterContext
  /** Attendance result — at minimum needs { score: number } */
  attendance: { score: number }
  config: Partial<ScoringConfig>
  /** Item priority config from guild_item_priorities, or null */
  itemPriority: ItemPriority | null
  /** BLP times_passed for this character+item, or 0 */
  timesPassed: number
  /**
   * Pre-computed donation bonus for this character.
   * Compute once per character with `calculateDonationBonus(records, config)`,
   * then pass the result here for every item that character is scored on.
   * Pass 0 when donations are disabled or the character has no records.
   */
  donationBonus: number
  /**
   * Evaluation date (YYYY-MM-DD) for time-sensitive modifiers like per-week
   * raider bonuses. When omitted, only permanent raider entries are applied
   * (temporary ones are treated as expired — fails toward not granting).
   */
  asOfDate?: string
}

/** Breakdown of all score components */
export interface ScoreComponents {
  itemRank: number
  attendanceScore: number
  rankModifier: number
  roleBonus: number
  badLuckBonus: number
  priorityBonus: number
  trialPenalty: number
  donationBonus: number
  raiderBonus: number
}

/**
 * Result from computeScore().
 *
 * `interest` is the item rank (what the raider asked for) and `standing` is
 * everything else (what the guild gives them), so standing + interest = total.
 * Build hand-made results with toScoreResult() so the two never drift.
 */
export interface ScoreResult {
  total: number
  components: ScoreComponents
  /** Total minus interest: attendance, rank, role, priority, bonuses and penalties. */
  standing: number
  /** The item rank, the raider's own pick position expressed as points. */
  interest: number
}

/** One line of a score explanation */
export interface ScoreLine {
  label: string
  value: number
  detail: string
  /** Optional key identifying the component (for UI styling/icons) */
  key?: 'itemRank' | 'attendance' | 'rankModifier' | 'roleBonus' | 'priorityBonus' | 'trialPenalty' | 'badLuckBonus' | 'donationBonus' | 'raiderBonus'
  /** Optional context for richer UI rendering (e.g., rank name, role label) */
  context?: Record<string, string | number | boolean>
}

/** Human-readable score breakdown from explainScore() */
export interface ScoreExplanation {
  total: number
  lines: ScoreLine[]
  /** Unrounded value for tiles, plus one plain sentence naming the non-zero parts. */
  standing: { value: number; sentence: string }
  /** Unrounded value for tiles, plus one plain sentence naming the pick position. */
  interest: { value: number; sentence: string }
}

// ─── Award Decision Receipt ─────────────────────────────────

/** Officer-selected reason at the moment of award. Empty string = default "score winner". */
export type AwardReason = '' | 'score' | 'loot_council' | 'override' | 'offspec' | 'roll'

/** Canonical outcome categories stored in the audit receipt. */
export type AwardOutcomeType = 'score' | 'roll' | 'loot_council' | 'override' | 'offspec'

/** Compact per-candidate snapshot captured at award time for the audit receipt. */
export interface DecisionCandidateSummary {
  character_id: string
  player_name: string
  loot_score: number
  is_trial: boolean
  is_eligible: boolean
  has_received: boolean
  bad_luck_bonus: number
  components: ScoreComponents
}

/**
 * Structured "why this award happened" snapshot sent from the officer UI
 * to the award API and persisted in audit_logs.new_data. Lets us reconstruct
 * the decision later without rerunning scoring.
 */
export interface DecisionContext {
  outcome_type: AwardOutcomeType
  was_score_winner: boolean
  tied_at_top: boolean
  gap_to_next: number | null
  awarded_character_id: string
  winner_score: number
  winner_components: ScoreComponents
  /** Up to 3 candidates, ordered by loot_score desc. */
  top_candidates: DecisionCandidateSummary[]
}
