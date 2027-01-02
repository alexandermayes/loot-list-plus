import { filterByRaidDay, getAttendanceWindowEnd, getAttendanceWindowStart, isInVacationWeek, resolveOwnedEvents, resolveStatus } from '@/domain/scoring'

/**
 * Answers "which raids counted?" for one raider. Whether a raid counts comes
 * from the scoring engine (`countedEventIds`); this only puts it into words.
 */

export type RaidState = 'attended' | 'late' | 'benched' | 'signed-up' | 'no-show' | 'excused' | 'vacation' | 'empty'

/** One glyph and one word per state, shared by the grid, its legend and this list. */
export const RAID_STATES: Record<RaidState, { glyph: string; label: string }> = {
  attended: { glyph: 'A', label: 'Attended' },
  late: { glyph: 'L', label: 'Late' },
  benched: { glyph: 'B', label: 'Benched' },
  'signed-up': { glyph: 'S', label: 'Signed up only' },
  'no-show': { glyph: 'X', label: 'No-show' },
  excused: { glyph: 'E', label: 'Excused' },
  vacation: { glyph: 'V', label: 'Vacation' },
  empty: { glyph: '-', label: 'No record' },
}

/** `weekOff` is whether the raid is in a vacation week of theirs. It covers the raids they missed. */
export function getRaidState(status: Parameters<typeof resolveStatus>[0] | undefined, weekOff = false): RaidState {
  const resolved = status ? resolveStatus(status) : 'absent'
  if (weekOff && !['attended', 'late', 'benched'].includes(resolved)) return 'vacation'
  if (resolved === 'signed_up') return 'signed-up'
  if (resolved === 'no_show') return 'no-show'
  if (resolved === 'absent') return 'empty'
  return resolved
}

interface Raid {
  id: string
  raid_date: string
  raid_team_id?: string | null
  is_bonus?: boolean
}

/**
 * The raids one raider is expected at. On a team: that team's raids and raids
 * with no team, on the team's raid days. On no team: one raid a night, whichever
 * team ran it. Another team's raid outside the guild's raid days only counts if
 * they are marked on it.
 *
 * `raidDays` are the team's, or the guild's for a raider on no team. Empty keeps every day.
 * `oldNightRaidIds` are raids the team held before it changed its nights.
 */
export function raidsOwed<R extends Raid>(
  raids: R[],
  records: Parameters<typeof resolveOwnedEvents>[1],
  raidTeamId: string | null,
  raidDays: number[],
  oldNightRaidIds?: ReadonlySet<string>,
): R[] {
  const onRaidDay = new Set(filterByRaidDay(raids, raidDays, records, raidTeamId, oldNightRaidIds))
  if (raidTeamId) return raids.filter(raid => onRaidDay.has(raid) && (raid.raid_team_id == null || raid.raid_team_id === raidTeamId))
  return resolveOwnedEvents(raids.filter(raid => raid.raid_team_id == null || onRaidDay.has(raid)), records, null)
}

export interface YourRaid {
  id: string
  date: string
  teamId: string | null
  state: RaidState
  counts: boolean
  /** Why it does or doesn't count. Proposed copy; owner sign-off is pending. */
  reason: string
}

export function describeYourRaids(input: {
  raids: readonly Raid[]
  attendance: ReadonlyMap<string, Parameters<typeof resolveStatus>[0]>
  countedEventIds: readonly string[]
  /** Counted raids they missed, that a raid with another team makes up for. */
  coveredEventIds?: readonly string[]
  owedEventIds: ReadonlySet<string>
  /** The weeks they take off, as the first day of each. */
  vacationWeeks?: readonly string[]
  today: string
  rollingWeeks: number
  weekResetDay: number | null | undefined
}): YourRaid[] {
  const counted = new Set(input.countedEventIds)
  const start = getAttendanceWindowStart(input.today, input.rollingWeeks, input.weekResetDay)
  const end = getAttendanceWindowEnd(input.today, input.weekResetDay)

  return input.raids
    .filter(raid => {
      if (raid.raid_date > input.today) return false
      // Another team's raid is only this raider's business when they have a record on it.
      return input.owedEventIds.has(raid.id) || input.attendance.has(raid.id)
    })
    .map(raid => {
      const counts = counted.has(raid.id)
      const state = getRaidState(input.attendance.get(raid.id), isInVacationWeek(raid.raid_date, input.vacationWeeks))
      // An excused raid is in the window, but the score leaves it out of the total.
      const reason = input.coveredEventIds?.includes(raid.id) ? 'Covered by another raid'
        : counts ? (state === 'excused' ? 'Left out of your credit' : state === 'vacation' ? 'Counts as made' : 'Counts')
        : raid.raid_date > end ? 'Counts after the weekly reset'
        : raid.raid_date < start ? 'Too old to count'
        : "Doesn't count"
      return {
        id: raid.id,
        date: raid.raid_date,
        teamId: raid.raid_team_id ?? null,
        state,
        counts,
        reason,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}
