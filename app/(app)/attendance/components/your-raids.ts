import { getAttendanceWindowEnd, getAttendanceWindowStart, resolveStatus } from '@/domain/scoring'

/**
 * Answers "which raids counted?" for one raider. Whether a raid counts comes
 * from the scoring engine (`countedEventIds`); this only puts it into words.
 */

export type RaidState = 'attended' | 'late' | 'benched' | 'signed-up' | 'no-show' | 'excused' | 'empty'

/** One glyph and one word per state, shared by the grid, its legend and this list. */
export const RAID_STATES: Record<RaidState, { glyph: string; label: string }> = {
  attended: { glyph: 'A', label: 'Attended' },
  late: { glyph: 'L', label: 'Late' },
  benched: { glyph: 'B', label: 'Benched' },
  'signed-up': { glyph: 'S', label: 'Signed up only' },
  'no-show': { glyph: 'X', label: 'No-show' },
  excused: { glyph: 'E', label: 'Excused' },
  empty: { glyph: '-', label: 'No record' },
}

export function getRaidState(status: Parameters<typeof resolveStatus>[0] | undefined): RaidState {
  const resolved = status ? resolveStatus(status) : 'absent'
  if (resolved === 'signed_up') return 'signed-up'
  if (resolved === 'no_show') return 'no-show'
  if (resolved === 'absent') return 'empty'
  return resolved
}

interface Raid {
  id: string
  raid_date: string
  raid_team_id?: string | null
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
  raidTeamId: string | null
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
      return raid.raid_team_id == null || raid.raid_team_id === input.raidTeamId || input.attendance.has(raid.id)
    })
    .map(raid => {
      const counts = counted.has(raid.id)
      const state = getRaidState(input.attendance.get(raid.id))
      // An excused raid is in the window, but the score leaves it out of the total.
      const reason = counts ? (state === 'excused' ? 'Left out of your credit' : 'Counts')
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
