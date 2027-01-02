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
  ScoringConfig,
} from '../types'
import { calculateAttendanceScore, raidPoints, raidWorth } from './attendance-score'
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

/** The expansions.timezone column default, for a guild with no zone stored. */
export const DEFAULT_GUILD_TIME_ZONE = 'America/New_York'

/**
 * Today's date (YYYY-MM-DD) in the guild's raid time zone: the timezone of
 * its active expansion, the zone raid dates are already calendar days in.
 *
 * Every place that scores attendance passes this as `asOfDate`, so the
 * scoring window ends on the same day whatever clock reads it: a browser in
 * any zone, or a server on UTC, where a Monday evening in the US is already
 * the Tuesday reset. A null or empty zone gives America/New_York (the column
 * default); a name Intl rejects gives UTC, as for the addon's raid nights
 * (lib/addon/raid-night.ts).
 */
export function guildToday(timeZone: string | null | undefined, now: Date = new Date()): string {
  const trimmed = typeof timeZone === 'string' ? timeZone.trim() : ''
  const zone = trimmed === '' ? DEFAULT_GUILD_TIME_ZONE : trimmed
  const options = { year: 'numeric', month: '2-digit', day: '2-digit' } as const
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: zone })
  } catch {
    format = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' })
  }
  const parts = format.formatToParts(now)
  const part = (type: string) => parts.find(p => p.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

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

/** First day (YYYY-MM-DD) of the reset week a date falls in. */
export function getResetWeekStart(date: string, weekResetDay?: number | null): string {
  return weekKey(date, weekResetDay ?? DEFAULT_WEEK_RESET_DAY)
}

/**
 * Whether a raid is in a week the raider takes off. `vacationWeeks` are the first
 * days of those weeks (vacation_weeks.week_start). A week is seven days from
 * there, so moving the guild's reset day never moves a week someone has taken.
 */
export function isInVacationWeek(raidDate: string, vacationWeeks: readonly string[] | undefined): boolean {
  return (vacationWeeks ?? []).some(start => {
    const end = parseDateLocal(start)
    end.setDate(end.getDate() + 6)
    return raidDate >= start && raidDate <= formatDate(end)
  })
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
 * team is marked on, because a team can raid on days the guild does not. And so
 * do the raids a team held before it changed its nights
 * (`AttendanceInput.oldNightRaidIds`).
 */
export function filterByRaidDay<E extends RaidEvent>(
  events: E[],
  raidDays: number[],
  records: RaiderRecord[],
  raiderTeamId: string | null | undefined,
  oldNightRaidIds?: ReadonlySet<string>
): E[] {
  if (raidDays.length === 0) return events
  const marked = new Set(records.filter(r => resolveStatus(r) !== 'absent').map(r => r.raid_event_id))
  return events.filter(e =>
    e.is_bonus
    || raidDays.includes(parseDateLocal(e.raid_date).getDay())
    || oldNightRaidIds?.has(e.id)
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

// ─── raidsSinceJoining ──────────────────────────────────────

/**
 * The raids that count for a new member. With `new_member_mode` on `fair` or
 * `minimum_gate` that is every raid since the day they joined, or since the
 * first raid they have a record on when that is earlier (imported attendance).
 * In every other mode, or with no join date, it is all of them.
 *
 * Pass the raids in the attendance window that are on the raider's raid days.
 * For a raider scored on several teams, pass one team's at a time, so an old
 * raid with one team doesn't bring back raids they missed with another.
 *
 * Exported for the addon routes, which don't go through computeAttendance.
 */
export function raidsSinceJoining<E extends RaidEvent>(
  events: E[],
  records: ReadonlyArray<{ raid_event_id: string }>,
  newMemberMode: string | null | undefined,
  /** YYYY-MM-DD */
  memberJoinedAt: string | null | undefined,
): E[] {
  if (!newMemberMode || newMemberMode === 'raw' || !memberJoinedAt) return events
  const recorded = new Set(records.map(r => r.raid_event_id))
  const firstDay = events.reduce(
    (first, e) => (recorded.has(e.id) && e.raid_date < first ? e.raid_date : first),
    memberJoinedAt,
  )
  return events.filter(e => e.raid_date >= firstDay)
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

// ─── creditRaids ────────────────────────────────────────────

/** A raid attended with another team. Plain attendance, with no other marks. */
const FILL_IN_RECORD: AttendanceRecord = { signed_up: false, attended: true, no_call_no_show: false }

/** Scores closer than this are the same score, give or take rounding. */
const SAME_SCORE = 1e-9

interface RaidWeek {
  events: RaidEvent[]
  /** The raids the raider attended with other teams instead. */
  fillIns: RaidEvent[]
}

interface RaidsToCredit {
  /** The raids the raider owes, one per night (resolveOwnedEvents). */
  events: RaidEvent[]
  records: AttendanceInput['records']
  /** Raids attended with another team, on nights their own team gave no credit. */
  fillIns?: RaidEvent[]
  /** Guild settings. The weekly minimum is read from here, so no caller can forget it. */
  config: Partial<ScoringConfig>
  /** The most raids that count in one week. Omit for no limit. */
  weeklyCap?: number
  /** See `AttendanceInput.teamRaidDays`. */
  teamRaidDays?: number
  /** See `AttendanceInput.oldNightRaidIds`. */
  oldNightRaidIds?: ReadonlySet<string>
  /** See `AttendanceInput.vacationWeeks`. */
  vacationWeeks?: readonly string[]
  weekResetDay?: number | null
}

interface CreditedRaids {
  /** The score is worked out from these records, out of `totalRaids`. */
  records: AttendanceRecord[]
  totalRaids: number
  score: number
  /** What to show the raider: the raids that counted, and how many of them they made. */
  countedEventIds: string[]
  /** The raids with another team that count too. */
  fillInEventIds: string[]
  /** Raids in `countedEventIds` they missed, that a raid with another team makes up for. */
  coveredEventIds: string[]
  raidsInWindow: number
  raidsAttended: number
}

function groupByWeek(events: RaidEvent[], fillIns: RaidEvent[], resetDay: number): RaidWeek[] {
  const weeks = new Map<string, RaidWeek>()
  const weekOf = (event: RaidEvent): RaidWeek => {
    const key = weekKey(event.raid_date, resetDay)
    const week = weeks.get(key) ?? { events: [], fillIns: [] }
    weeks.set(key, week)
    return week
  }
  for (const event of events) weekOf(event).events.push(event)
  for (const event of fillIns) weekOf(event).fillIns.push(event)
  return [...weeks.values()]
}

const isCredited = (record: AttendanceRecord): boolean =>
  !record.no_call_no_show && !record.is_excused && Boolean(record.attended || record.was_benched)

const sumPoints = (records: AttendanceRecord[], config: ScoringConfig): number =>
  records.reduce((sum, record) => sum + raidPoints(record, config), 0)

/**
 * The raider's records, with the raids they missed in a week off turned into
 * raids they made: plain attendance, signed up when that is how they come to the
 * raids they make. Excusing them instead would not do. An excused raid pays
 * nothing in points per raid, the same as a missed one, so the week off would
 * still cost them.
 */
function coverVacation({ events, records, vacationWeeks }: RaidsToCredit): AttendanceInput['records'] {
  if (!vacationWeeks?.length) return records
  const made = new Map(records.filter(isCredited).map(record => [record.raid_event_id, record]))
  const missed = events.filter(event => !made.has(event.id) && isInVacationWeek(event.raid_date, vacationWeeks))
  const missedIds = new Set(missed.map(event => event.id))
  const signed_up = events.some(event => made.get(event.id)?.signed_up)
  return [
    ...records.filter(record => !missedIds.has(record.raid_event_id)),
    ...missed.map(event => ({ raid_event_id: event.id, signed_up, attended: true, no_call_no_show: false })),
  ]
}

/**
 * Turn the raids a raider owes into a score.
 *
 * `weeklyCap` limits how many raids of a week count, best marks first. It
 * limits both sides of the percentage, so a bonus raid on top of a team's
 * normal week is never a raid to catch up on. A week with raids on a team's old
 * nights can hold more raids than the team runs now. All of them count, except
 * that bonus raids still don't raise the limit.
 *
 * The guild's `weekly_attendance_minimum` ("Minimum raids per week for full
 * credit") makes a week with that many raids a full week:
 *  - Linear and breakpoint: only that many raids of each week count, the
 *    raider's best ones, so a raider who makes them has 100% of the week. An
 *    excused raid is not part of the week, so it never stands in for a missed one.
 *  - Points per raid: points have no percentage to fill, so the week pays the
 *    same as making every raid in it, up to the team's raid days. The counts
 *    leave out only the raids a full week did not need.
 *
 * The minimum only ever helps. Counting fewer raids can also lower a score
 * (raiding more than the minimum, or missing a week with fewer raids in it),
 * so a raider keeps the score they have without it when that is better.
 *
 * A raid missed in a vacation week counts as one they made (coverVacation).
 *
 * Exported for the addon routes, which send `records` and `totalRaids` to the
 * game instead of a score.
 */
export function creditRaids(raids: RaidsToCredit): CreditedRaids & { attendedWithoutMinimum: number } {
  const { weeklyCap = Infinity, teamRaidDays = Infinity, oldNightRaidIds } = raids
  const records = coverVacation(raids)
  const config = withDefaults(raids.config)
  const weeks = groupByWeek(raids.events, raids.fillIns ?? [], raids.weekResetDay ?? DEFAULT_WEEK_RESET_DAY)
  const recordByEventId = new Map(records.map(r => [r.raid_event_id, r]))

  // Attended or benched first, then signed up, then missed.
  const markRank = (event: RaidEvent): number => {
    const record = recordByEventId.get(event.id)
    if (!record || record.no_call_no_show || record.is_excused) return 0
    if (record.attended || record.was_benched) return 2
    return record.signed_up ? 1 : 0
  }
  const byMark = (a: RaidEvent, b: RaidEvent): number =>
    markRank(b) - markRank(a) || a.raid_date.localeCompare(b.raid_date)
  // As byMark, but being late to an extra raid can't push out a raid on time.
  const byCredit = (a: RaidEvent, b: RaidEvent): number => {
    const [recordA, recordB] = [recordByEventId.get(a.id), recordByEventId.get(b.id)]
    return markRank(b) - markRank(a)
      || (recordB ? raidWorth(recordB, config) : 0) - (recordA ? raidWorth(recordA, config) : 0)
      || a.raid_date.localeCompare(b.raid_date)
  }

  /** The raids of a week that count when at most `limit` do. */
  const pickRaids = (week: RaidWeek, limit: number, bestFirst: typeof byMark): RaidWeek => {
    const attended = week.events.filter(event => {
      const record = recordByEventId.get(event.id)
      return record?.attended && !record.no_call_no_show
    }).length
    return {
      events: [...week.events].sort(bestFirst).slice(0, limit),
      fillIns: week.fillIns.slice(0, Math.max(0, limit - attended)),
    }
  }
  const recordsOf = (picked: RaidWeek[]): AttendanceRecord[] => {
    const ids = new Set(picked.flatMap(week => week.events.map(event => event.id)))
    return [
      ...records.filter(r => ids.has(r.raid_event_id)),
      ...picked.flatMap(week => week.fillIns.map(() => FILL_IN_RECORD)),
    ]
  }
  /** The raids of a week that its fill-ins make up for, the one on the same night first. */
  const coveredBy = ({ events, fillIns }: RaidWeek): RaidEvent[] => {
    const nights = new Set(fillIns.map(event => event.raid_date))
    return events
      .filter(event => markRank(event) < 2 && !recordByEventId.get(event.id)?.is_excused)
      .sort((a, b) => Number(nights.has(b.raid_date)) - Number(nights.has(a.raid_date)) || markRank(a) - markRank(b))
      .slice(0, fillIns.length)
  }
  const credit = (picked: RaidWeek[]): CreditedRaids => {
    const countedEventIds = picked.flatMap(week => week.events.map(event => event.id))
    const counted = recordsOf(picked)
    const totalRaids = countedEventIds.length
    // Benched counts as attended here so "X/Y raids" lines up with how Loot
    // Score treats benched raiders (full credit, see attendance-score.ts).
    const attended = counted.filter(r => !r.no_call_no_show && (r.attended || r.was_benched)).length
    return {
      records: counted,
      totalRaids,
      score: calculateAttendanceScore(counted, totalRaids, config),
      countedEventIds,
      fillInEventIds: picked.flatMap(week => week.fillIns.map(event => event.id)),
      coveredEventIds: picked.flatMap(week => coveredBy(week).map(event => event.id)),
      raidsInWindow: totalRaids,
      // Never more than the raids that count (fill-ins on a night off).
      raidsAttended: totalRaids > 0 ? Math.min(attended, totalRaids) : attended,
    }
  }

  /** `limit` comes from the team's raid days now. A week before it moved nights can have had more. */
  const limitOf = (week: RaidWeek, limit: number): number =>
    week.events.some(event => oldNightRaidIds?.has(event.id))
      ? Math.max(limit, week.events.filter(event => !event.is_bonus).length)
      : limit

  const allRaids = weeks.map(week => pickRaids(week, limitOf(week, weeklyCap), byMark))
  const standard = credit(allRaids)
  const attendedWithoutMinimum = standard.raidsAttended
  const minimum = config.weekly_attendance_minimum
  if (!minimum || weeks.every(week => minimum >= limitOf(week, weeklyCap))) return { ...standard, attendedWithoutMinimum }

  const enoughRaids = weeks.map(week => pickRaids(
    { ...week, events: week.events.filter(event => !recordByEventId.get(event.id)?.is_excused) },
    Math.min(minimum, limitOf(week, weeklyCap)),
    byCredit,
  ))

  /** One week in points per raid: what it pays, and the raids to show for it. */
  const payWeek = (all: RaidWeek, enough: RaidWeek, raidDays: number): { records: AttendanceRecord[]; shown: RaidWeek } => {
    const asMarked = recordsOf([all])
    const best = recordsOf([enough]).filter(isCredited)
      .sort((a, b) => raidPoints(b, config) - raidPoints(a, config))
      .slice(0, minimum)
    if (best.length < minimum) return { records: asMarked, shown: all }
    // The raids they missed pay the same as the ones they made.
    const made = asMarked.filter(isCredited).length
    const length = Math.max(minimum, made, Math.min(all.events.length, raidDays))
    const fullWeek = Array.from({ length }, (_, raid) => best[raid % minimum])
    return {
      records: sumPoints(fullWeek, config) >= sumPoints(asMarked, config) ? fullWeek : asMarked,
      // Sorted best first, so this drops the raids they did not need.
      shown: { ...all, events: all.events.slice(0, made) },
    }
  }

  let withMinimum: CreditedRaids
  if (config.attendance_type === 'points-per-raid') {
    const paid = weeks.map((week, i) => payWeek(allRaids[i], enoughRaids[i], limitOf(week, teamRaidDays)))
    const paidRecords = paid.flatMap(week => week.records)
    withMinimum = {
      ...credit(paid.map(week => week.shown)),
      records: paidRecords,
      totalRaids: standard.totalRaids,
      score: calculateAttendanceScore(paidRecords, standard.totalRaids, config),
    }
  } else {
    withMinimum = credit(enoughRaids)
  }

  const gain = withMinimum.score - standard.score
  const share = (credited: CreditedRaids): number => credited.raidsAttended / (credited.raidsInWindow || 1)
  const isBetter = gain > SAME_SCORE || (gain >= 0 && share(withMinimum) > share(standard))
  return { ...(isBetter ? withMinimum : standard), attendedWithoutMinimum }
}

/**
 * The raids attended with another team that can stand in for a missed one.
 *
 * A fill-in only double-counts a night the raider ALREADY earned own-team
 * credit for. Merely OWING a team event that date must not block it: a
 * raider who skipped their own team's raid to cover another team still
 * raided once and should be credited. Gating on the team's event *date*
 * (rather than an *attended* own-team record) silently dropped every
 * cross-team fill-in for guilds whose teams raid the same nights — the
 * home team always has an event that date, so the credit vanished and the
 * raider scored ~0 despite showing up. Match the per-week count in creditRaids:
 * "attended and not NCNS" is what counts as own-team credit.
 */
export function findFillIns(
  owned: RaidEvent[],
  records: AttendanceInput['records'],
  otherRaids: RaidEvent[],
  otherRecords: ReadonlyArray<{ raid_event_id: string; attended: boolean }>,
): RaidEvent[] {
  const attendedIds = new Set(otherRecords.filter(r => r.attended).map(r => r.raid_event_id))
  const attendedOwn = new Set(records.filter(r => r.attended && !r.no_call_no_show).map(r => r.raid_event_id))
  const attendedNights = new Set(owned.filter(e => attendedOwn.has(e.id)).map(e => e.raid_date))
  return otherRaids.filter(e => attendedIds.has(e.id) && !attendedNights.has(e.raid_date))
}

/** Whether a raider made the raids minimum_gate asks for. Every other mode asks for none. */
export function hasMinimumRaids(raidsAttended: number, partialConfig: Partial<ScoringConfig>, newMemberMode: string | null | undefined): boolean {
  const config = withDefaults(partialConfig)
  return newMemberMode !== 'minimum_gate'
    || !config.minimum_raid_days_enabled
    || raidsAttended >= config.minimum_raid_days
}

// ─── computeAttendance ──────────────────────────────────────

/**
 * Compute attendance score from raw events + records.
 *
 * Pipeline:
 * 1. Apply rolling window (rolling_attendance_weeks * 7 days)
 * 2. Filter by configured raid days
 * 3. Leave out raids from before a new member joined (raidsSinceJoining)
 * 4. Resolve one event per raid_date for the raider via resolveOwnedEvents
 *    (legacy date-dedup when `raiderTeamId` is omitted, team-aware otherwise)
 * 5. Find raids attended with another team instead (fill-in credit)
 * 6. Apply the team's weekly cap and the guild's weekly minimum, then score
 *    (creditRaids)
 * 7. Check eligibility (minimum_gate mode)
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
  eventsInWindow = filterByRaidDay(eventsInWindow, input.raidDays, input.records, input.raiderTeamId, input.oldNightRaidIds)

  if (eventsInWindow.length === 0) {
    return { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
  }

  // 3. New members: only the raids since they joined
  const effectiveEvents = raidsSinceJoining(eventsInWindow, input.records, newMemberMode, input.memberJoinedAt)

  if (effectiveEvents.length === 0) {
    return { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
  }

  // 4. Resolve one event per raid_date for this raider.
  const dedupedEvents = resolveOwnedEvents(effectiveEvents, input.records, input.raiderTeamId)

  // 5. Fill-in credit: raids attended with another team
  let fillIns: RaidEvent[] = []
  if (input.fillInEvents?.length && input.fillInRecords?.length && input.weeklyAttendanceCap) {
    // Same window as the team's own raids
    const fillInsInWindow = input.fillInEvents.filter(e =>
      e.raid_date >= windowStartStr && e.raid_date <= windowEndStr
    )
    fillIns = findFillIns(dedupedEvents, input.records, fillInsInWindow, input.fillInRecords)
  }

  // 6. Weekly cap, weekly minimum and score
  const credited = creditRaids({
    events: dedupedEvents,
    records: input.records,
    fillIns,
    config,
    weeklyCap: input.weeklyAttendanceCap || undefined,
    teamRaidDays: input.teamRaidDays || undefined,
    oldNightRaidIds: input.oldNightRaidIds,
    vacationWeeks: input.vacationWeeks,
    weekResetDay: resetDay,
  })

  // 7. Eligibility check (minimum_gate mode). The weekly minimum can count
  // fewer raids than the raider made, which must not make them ineligible.
  const isEligible = hasMinimumRaids(credited.attendedWithoutMinimum, config, newMemberMode)

  return {
    score: credited.score,
    raidsAttended: credited.raidsAttended,
    raidsInWindow: credited.raidsInWindow,
    isEligible,
    countedEventIds: credited.countedEventIds,
    fillInEventIds: credited.fillInEventIds,
    coveredEventIds: credited.coveredEventIds,
  }
}
