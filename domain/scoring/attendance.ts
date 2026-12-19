/**
 * Attendance Engine — centralized attendance computation.
 *
 * Owns rolling window calculation, raid-day filtering, date deduplication,
 * new member mode, and attendance scoring. Replaces ~100 lines of logic
 * duplicated across master-sheet, overview, and attendance pages.
 *
 * Matches the master-sheet implementation (canonical source):
 * - app/(app)/master-sheet/page.tsx lines 248-441
 *
 * Known divergence from overview page:
 * - Master sheet checks for retroactive attendance imports (attendance
 *   records before join date) and adjusts effective start date accordingly.
 *   Overview page does not. This engine matches master sheet behavior.
 *
 * Pure function. No I/O. Takes pre-fetched data, returns computed result.
 */

import type {
  AttendanceInput,
  AttendanceResult,
  AttendanceRecord,
  AttendanceStatus,
  RaidEvent,
} from '../types'
import { calculateAttendanceScore } from './attendance-score'
import { withDefaults } from './defaults'

// ─── Date helpers (timezone-safe, mirrors utils/date.ts) ────

function parseDateLocal(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function formatDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const DEFAULT_WEEK_RESET_DAY = 2 // Tuesday (NA WoW reset)

/**
 * Last day of the most recently completed reset week, relative to `asOf`.
 *
 * A reset week runs [resetDay, resetDay + 6 days]. We return the day just
 * before the most recent reset boundary on/before `asOf`, then step back one
 * more day so that today itself (or any day in the in-progress reset week)
 * never appears in the scoring window. This is the "only count finished
 * weeks + 1-day delay" rule the engine enforces.
 */
function lastCompletedResetWeekEnd(asOf: Date, resetDay: number): Date {
  const dow = asOf.getDay()
  const daysSinceReset = (dow - resetDay + 7) % 7
  const end = new Date(asOf)
  end.setDate(asOf.getDate() - daysSinceReset - 1)
  return end
}

/**
 * Last day (YYYY-MM-DD) of the most recently completed reset week, relative
 * to `asOfDate`. Use this to drop in-progress-week events from any attendance
 * summary that consumers compute outside of `computeAttendance` — e.g. the
 * addon export endpoint, which ships a pre-summarized `{records, totalRaids}`
 * payload to the WoW client.
 */
export function getAttendanceWindowEnd(asOfDate: string | undefined, weekResetDay?: number | null): string {
  const asOf = asOfDate ? parseDateLocal(asOfDate) : new Date()
  const resetDay = weekResetDay ?? DEFAULT_WEEK_RESET_DAY
  return formatDate(lastCompletedResetWeekEnd(asOf, resetDay))
}

/**
 * Last day of the CURRENT (in-progress) reset week, relative to `asOf`.
 * A reset week runs [resetDay, resetDay + 6 days]; this returns that 7th day.
 * Used to date a "this week" raider bonus so it falls off at the next reset.
 */
function currentResetWeekEnd(asOf: Date, resetDay: number): Date {
  const dow = asOf.getDay()
  const daysSinceReset = (dow - resetDay + 7) % 7
  const end = new Date(asOf)
  end.setDate(asOf.getDate() - daysSinceReset + 6)
  return end
}

/**
 * Last day (YYYY-MM-DD) of the current reset week, relative to `asOfDate`.
 * A per-week raider bonus added today should stay active through this date and
 * expire at the next weekly reset.
 */
export function getCurrentResetWeekEnd(asOfDate: string | undefined, weekResetDay?: number | null): string {
  const asOf = asOfDate ? parseDateLocal(asOfDate) : new Date()
  const resetDay = weekResetDay ?? DEFAULT_WEEK_RESET_DAY
  return formatDate(currentResetWeekEnd(asOf, resetDay))
}

/**
 * The next full reset week after the current one, relative to `asOfDate`, as
 * YYYY-MM-DD first and last days. Used to date a "next week" raider bonus so
 * it starts at the next reset and lasts one reset week. Steps by whole local
 * days (setDate), so daylight-saving changes never shift it.
 */
export function getNextResetWeek(
  asOfDate: string | undefined,
  weekResetDay?: number | null,
): { starts_at: string; expires_at: string } {
  const asOf = asOfDate ? parseDateLocal(asOfDate) : new Date()
  const resetDay = weekResetDay ?? DEFAULT_WEEK_RESET_DAY
  const start = currentResetWeekEnd(asOf, resetDay)
  start.setDate(start.getDate() + 1)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return { starts_at: formatDate(start), expires_at: formatDate(end) }
}

/**
 * First day (YYYY-MM-DD) of the rolling attendance window, relative to
 * `asOfDate`. Mirrors the engine's `windowStart` computation so callers that
 * render attendance grids visually match what `computeAttendance` actually
 * scores. The in-progress reset week is excluded (window ends at the last
 * completed reset week).
 */
export function getAttendanceWindowStart(
  asOfDate: string | undefined,
  rollingWeeks: number,
  weekResetDay?: number | null,
): string {
  const asOf = asOfDate ? parseDateLocal(asOfDate) : new Date()
  const resetDay = weekResetDay ?? DEFAULT_WEEK_RESET_DAY
  const windowEnd = lastCompletedResetWeekEnd(asOf, resetDay)
  const start = new Date(windowEnd)
  start.setDate(start.getDate() - rollingWeeks * 7 + 1)
  return formatDate(start)
}

function weekKey(dateStr: string, resetDay: number): string {
  const d = parseDateLocal(dateStr)
  const dow = d.getDay()
  const daysSinceReset = (dow - resetDay + 7) % 7
  const startOfWeek = new Date(d)
  startOfWeek.setDate(d.getDate() - daysSinceReset)
  return formatDate(startOfWeek)
}

// ─── resolveOwnedEvents ─────────────────────────────────────

/** A raider's record on one raid, in whichever shape the caller read it. */
type RaiderRecord = { raid_event_id: string } & Parameters<typeof resolveStatus>[0]

/** Best for the raider first. Settles which of two raids on one night counts. */
const BEST_RECORD_FIRST: AttendanceStatus[] = [
  'attended', 'benched', 'late', 'signed_up', 'excused', 'no_show', 'absent',
]

/**
 * Keep the raids held on the configured raid days. Bonus raids always stay:
 * officers created them on purpose. So does a team's raid that a raider on no
 * team is marked on, because a team can raid on days the guild does not.
 */
export function filterByRaidDay<E extends RaidEvent>(
  events: E[],
  raidDays: number[],
  records: RaiderRecord[],
  raiderTeamId: string | null | undefined
): E[] {
  if (raidDays.length === 0) return events
  const marked = new Set(records.filter(r => resolveStatus(r) !== 'absent').map(r => r.raid_event_id))
  return events.filter(e =>
    e.is_bonus
    || raidDays.includes(parseDateLocal(e.raid_date).getDay())
    || (raiderTeamId === null && e.raid_team_id != null && marked.has(e.id))
  )
}

/**
 * Resolve which raid events a raider "owes" — one per raid_date.
 *
 * Three modes, controlled by `raiderTeamId`. All of them prefer an event that
 * holds the raider's record over one that does not.
 *  - `undefined` (legacy): dedup events by date. Multi-team guilds silently
 *    lose cross-team events here.
 *  - a team: exclude events belonging to other teams, so legacy null-team
 *    records still count after teams are adopted. Tiebreak: team > null.
 *  - `null` (on no team): any team's raid counts, so a backup is scored on the
 *    raids they join. Tiebreak: the record that earns more, then null-team,
 *    then id, so every page picks the same raid.
 *
 * Exported so non-engine consumers (e.g. the addon export route) can compute
 * per-raider denominators without duplicating dedup logic.
 */
export function resolveOwnedEvents<E extends RaidEvent>(
  events: E[],
  records: RaiderRecord[],
  raiderTeamId: string | null | undefined
): E[] {
  const recordRank = new Map(
    records.map(r => [r.raid_event_id, BEST_RECORD_FIRST.indexOf(resolveStatus(r))])
  )

  const beats = (event: E, existing: E): boolean => {
    const hasRecord = recordRank.has(event.id)
    if (hasRecord !== recordRank.has(existing.id)) return hasRecord
    if (raiderTeamId === undefined) return false
    if (raiderTeamId !== null) {
      return event.raid_team_id === raiderTeamId && existing.raid_team_id !== raiderTeamId
    }
    const rankGap = (recordRank.get(event.id) ?? 0) - (recordRank.get(existing.id) ?? 0)
    if (rankGap !== 0) return rankGap < 0
    const isNullTeam = event.raid_team_id == null
    if (isNullTeam !== (existing.raid_team_id == null)) return isNullTeam
    return event.id < existing.id
  }

  const byDate = new Map<string, E>()
  for (const event of events) {
    const isOtherTeams = raiderTeamId != null && event.raid_team_id != null && event.raid_team_id !== raiderTeamId
    if (isOtherTeams) continue
    const existing = byDate.get(event.raid_date)
    if (!existing || beats(event, existing)) byDate.set(event.raid_date, event)
  }
  return Array.from(byDate.values())
}

// ─── resolveStatus ──────────────────────────────────────────

/**
 * Resolve attendance status from the `status` column (preferred) or
 * legacy boolean flags (fallback during dual-write transition).
 *
 * Single source of truth — replaces 3+ inline implementations.
 *
 * Boolean priority order (first match wins):
 *   no_call_no_show > is_excused > was_benched > (attended && was_late) > attended > signed_up > absent
 */
export function resolveStatus(record: {
  status?: string | null
  attended?: boolean | null
  was_late?: boolean | null
  was_benched?: boolean | null
  no_call_no_show?: boolean | null
  signed_up?: boolean | null
  is_excused?: boolean | null
}): AttendanceStatus {
  // Prefer pre-computed status column if present and valid
  const validStatuses: AttendanceStatus[] = ['attended', 'late', 'benched', 'no_show', 'excused', 'signed_up', 'absent']
  if (record.status && validStatuses.includes(record.status as AttendanceStatus)) {
    return record.status as AttendanceStatus
  }

  // Fallback: resolve from boolean flags
  if (record.no_call_no_show) return 'no_show'
  if (record.is_excused) return 'excused'
  if (record.was_benched) return 'benched'
  if (record.attended && record.was_late) return 'late'
  if (record.attended) return 'attended'
  if (record.signed_up) return 'signed_up'
  return 'absent'
}

// ─── computeAttendance ──────────────────────────────────────

/**
 * Compute attendance score from raw events + records.
 *
 * Pipeline:
 * 1. Apply rolling window (rolling_attendance_weeks * 7 days)
 * 2. Filter by configured raid days
 * 3. Apply new member effective start date (fair/minimum_gate)
 *    - Includes retroactive attendance check (earliest attended raid
 *      can push start date earlier than join date, matching master sheet)
 * 4. Resolve one event per raid_date for the raider via resolveOwnedEvents
 *    (legacy date-dedup when `raiderTeamId` is omitted, team-aware otherwise)
 * 5. Score using calculateAttendanceScore (3 modes)
 * 6. Check eligibility (minimum_gate mode)
 */
export function computeAttendance(input: AttendanceInput): AttendanceResult {
  const config = withDefaults(input.config)
  const newMemberMode = input.newMemberMode || 'raw'
  const resetDay = input.weekResetDay ?? DEFAULT_WEEK_RESET_DAY

  // 1. Rolling window
  // Right edge is the last day of the last completed reset week relative to
  // today. The in-progress reset week (and "today") never count, so officers
  // can finish entering attendance for a night's raid without it shifting
  // priorities until the next reset.
  const asOf = input.asOfDate ? parseDateLocal(input.asOfDate) : new Date()
  const windowEnd = lastCompletedResetWeekEnd(asOf, resetDay)
  let windowStart = new Date(windowEnd)
  windowStart.setDate(windowStart.getDate() - config.rolling_attendance_weeks * 7 + 1)
  // Clamp to expansion's raid start date so pre-expansion events (e.g., blanks
  // auto-created by /api/raid-events/ensure before the expansion launched)
  // don't inflate the denominator.
  if (input.raidStartDate) {
    const startDate = parseDateLocal(input.raidStartDate)
    if (startDate > windowStart) windowStart = startDate
  }
  const windowStartStr = formatDate(windowStart)
  const windowEndStr = formatDate(windowEnd)

  // Filter events to window
  let eventsInWindow = input.raidEvents.filter(e =>
    e.raid_date >= windowStartStr && e.raid_date <= windowEndStr
  )

  // 2. Raid-day filter
  eventsInWindow = filterByRaidDay(eventsInWindow, input.raidDays, input.records, input.raiderTeamId)

  if (eventsInWindow.length === 0) {
    return { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
  }

  // 3. New member effective start date
  let effectiveStart = windowStart
  if (newMemberMode !== 'raw' && input.memberJoinedAt) {
    const joinDate = parseDateLocal(input.memberJoinedAt)
    if (joinDate > windowStart) {
      effectiveStart = joinDate
    }

    // Retroactive attendance check (matches master sheet lines 382-393):
    // If member has attendance records before their join date (from import),
    // use the earliest attended raid as the effective start date
    const eventIdsWithRecords = new Set(input.records.map(r => r.raid_event_id))
    const attendedRaidDates = eventsInWindow
      .filter(e => eventIdsWithRecords.has(e.id))
      .map(e => parseDateLocal(e.raid_date))

    if (attendedRaidDates.length > 0) {
      const earliestAttendance = new Date(Math.min(...attendedRaidDates.map(d => d.getTime())))
      if (earliestAttendance < effectiveStart) {
        effectiveStart = earliestAttendance
      }
    }
  }

  // Filter events to after effective start
  const effectiveEvents = (newMemberMode === 'raw')
    ? eventsInWindow
    : eventsInWindow.filter(e => parseDateLocal(e.raid_date) >= effectiveStart)

  if (effectiveEvents.length === 0) {
    return { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
  }

  // 4. Resolve one event per raid_date for this raider.
  const dedupedEvents = resolveOwnedEvents(effectiveEvents, input.records, input.raiderTeamId)
  const dedupedIds = new Set(dedupedEvents.map(e => e.id))

  let totalRaids = dedupedEvents.length

  // 5a. Fill-in credit: check for cross-team attendance on weeks where team raids were missed
  let fillInCredits = 0
  if (input.fillInEvents?.length && input.fillInRecords?.length && input.weeklyAttendanceCap) {
    const cap = input.weeklyAttendanceCap
    const fillInRecordIds = new Set(
      input.fillInRecords.filter(r => r.attended).map(r => r.raid_event_id)
    )
    // Filter fill-in events to window (same window as team events)
    const fillInsInWindow = input.fillInEvents.filter(e =>
      e.raid_date >= windowStartStr && e.raid_date <= windowEndStr
    )
    // A fill-in only double-counts a night the raider ALREADY earned own-team
    // credit for. Merely OWING a team event that date must not block it: a
    // raider who skipped their own team's raid to cover another team still
    // raided once and should be credited. Gating on the team's event *date*
    // (rather than an *attended* own-team record) silently dropped every
    // cross-team fill-in for guilds whose teams raid the same nights — the
    // home team always has an event that date, so the credit vanished and the
    // raider scored ~0 despite showing up. Match the per-week counter below:
    // "attended and not NCNS" is what counts as own-team credit.
    const attendedTeamDates = new Set(
      dedupedEvents
        .filter(e => {
          const rec = input.records.find(r => r.raid_event_id === e.id)
          return rec?.attended && !rec.no_call_no_show
        })
        .map(e => e.raid_date)
    )
    const extraFillIns = fillInsInWindow.filter(e =>
      !attendedTeamDates.has(e.raid_date) && fillInRecordIds.has(e.id)
    )

    if (extraFillIns.length > 0) {
      // Count attended team events per week
      const teamAttendedPerWeek = new Map<string, number>()
      const recordEventIds = new Set(input.records.map(r => r.raid_event_id))
      for (const event of dedupedEvents) {
        const week = weekKey(event.raid_date, resetDay)
        if (recordEventIds.has(event.id)) {
          // Check if actually attended (not just has a record)
          const rec = input.records.find(r => r.raid_event_id === event.id)
          if (rec && rec.attended && !rec.no_call_no_show) {
            teamAttendedPerWeek.set(week, (teamAttendedPerWeek.get(week) || 0) + 1)
          }
        }
      }

      // For each fill-in event, give credit if the week isn't already at cap
      for (const fillIn of extraFillIns) {
        const week = weekKey(fillIn.raid_date, resetDay)
        const attended = teamAttendedPerWeek.get(week) || 0
        if (attended < cap) {
          fillInCredits++
          teamAttendedPerWeek.set(week, attended + 1)
        }
      }
    }
  }

  // 5b. Apply per-week cap if configured. Caps BOTH the denominator (events
  // counted toward total) AND the numerator (records that earn credit). Per
  // week, prefers to credit attended/benched events over missed ones so a
  // raider hitting the minimum threshold gets full weekly credit.
  let creditedEventIds = dedupedIds
  if (input.weeklyAttendanceCap) {
    const cap = input.weeklyAttendanceCap
    const recordByEventId = new Map(input.records.map(r => [r.raid_event_id, r]))
    const eventsByWeek = new Map<string, RaidEvent[]>()
    for (const event of dedupedEvents) {
      const week = weekKey(event.raid_date, resetDay)
      if (!eventsByWeek.has(week)) eventsByWeek.set(week, [])
      eventsByWeek.get(week)!.push(event)
    }
    // Sort within each week: attended/benched first (most credit), then signed-up,
    // then missed. Within a tier, preserve date order for determinism.
    const eventScore = (e: RaidEvent): number => {
      const r = recordByEventId.get(e.id)
      if (!r) return 0
      if (r.no_call_no_show || r.is_excused) return 0
      if (r.attended || r.was_benched) return 2
      if (r.signed_up) return 1
      return 0
    }
    let cappedTotal = 0
    const kept = new Set<string>()
    for (const events of eventsByWeek.values()) {
      const sorted = [...events].sort((a, b) => {
        const diff = eventScore(b) - eventScore(a)
        return diff !== 0 ? diff : a.raid_date.localeCompare(b.raid_date)
      })
      const keep = sorted.slice(0, cap)
      for (const e of keep) kept.add(e.id)
      cappedTotal += keep.length
    }
    totalRaids = cappedTotal
    creditedEventIds = kept
  }

  // Filter records to only credited events (per-week capped subset of deduped)
  const relevantRecords: AttendanceRecord[] = input.records
    .filter(r => creditedEventIds.has(r.raid_event_id))
    .map(r => ({
      signed_up: r.signed_up,
      attended: r.attended,
      no_call_no_show: r.no_call_no_show,
      was_late: r.was_late,
      was_benched: r.was_benched,
      is_excused: r.is_excused,
      points_override: r.points_override,
    }))

  // Add synthetic records for fill-in credits (plain attended, no modifiers)
  const fillInSyntheticRecords: AttendanceRecord[] = Array.from({ length: fillInCredits }, () => ({
    signed_up: false,
    attended: true,
    no_call_no_show: false,
  }))
  const allRecords = [...relevantRecords, ...fillInSyntheticRecords]

  // 6. Score
  const score = allRecords.length > 0
    ? calculateAttendanceScore(allRecords, totalRaids, config)
    : 0

  // Count attended (excluding NCNS), capped at denominator. Benched counts
  // as attended for this ratio so the dashboard's "X/Y raids" reading lines
  // up with how Loot Score treats benched raiders (full credit, see
  // attendance-score.ts). Without this, benched weeks dragged the dashboard
  // percentage below the underlying attendance sheet.
  let raidsAttended = 0
  for (const r of allRecords) {
    if (!r.no_call_no_show && (r.attended || r.was_benched)) raidsAttended++
  }
  // Never exceed the denominator (handles edge cases with fill-ins or overlapping windows)
  if (totalRaids > 0) {
    raidsAttended = Math.min(raidsAttended, totalRaids)
  }

  // 7. Eligibility check (minimum_gate mode)
  const isEligible = newMemberMode !== 'minimum_gate'
    || !config.minimum_raid_days_enabled
    || raidsAttended >= config.minimum_raid_days

  return {
    score,
    raidsAttended,
    raidsInWindow: totalRaids,
    isEligible,
    countedEventIds: [...creditedEventIds],
  }
}
