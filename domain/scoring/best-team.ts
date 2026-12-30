import type { AttendanceInput, AttendanceResult, RaidEvent } from '../types'
import { computeAttendance } from './attendance'

/** One of the teams a raider is on, and what their raids are scored by on it. */
export interface RaiderTeamSchedule {
  id: string
  /** Its raid days as JS day numbers (0=Sun). Empty = no filtering. */
  raidDays: number[]
  /** How many days a week it raids: the most raids that count in one week. */
  raidsPerWeek: number
  /** Raids it held on nights it has since moved away from. */
  oldNightRaidIds?: ReadonlySet<string>
  /** Its own number of weeks, where a page scores a raider by it. */
  rollingWeeks?: number
}

/** Attendance input for a raider on teams, without what each team decides. */
export type TeamsAttendanceInput = Omit<AttendanceInput, 'raiderTeamId' | 'raidDays' | 'oldNightRaidIds' | 'teamRaidDays' | 'weeklyAttendanceCap' | 'fillInEvents' | 'fillInRecords'>

/**
 * What a raider's raids are to one of their teams: its own raids and those with
 * no team are owed, and a raid they attended with another team can make up for
 * one they missed.
 */
export function splitRaidsForTeam<E extends RaidEvent>(raids: readonly E[], teamId: string): { own: E[]; others: E[] } {
  const isOther = (raid: E) => raid.raid_team_id != null && raid.raid_team_id !== teamId
  return { own: raids.filter(raid => !isOther(raid)), others: raids.filter(isOther) }
}

const SAME = 1e-9

type TeamScore = Pick<AttendanceResult, 'score' | 'raidsAttended' | 'raidsInWindow' | 'fillInEventIds'> & { isEligible?: boolean }

/** Whether `a` is the better of a raider's scores on two teams. */
function isBetter(a: TeamScore, b: TeamScore): boolean {
  // A team with no raids to count says nothing about them.
  if ((a.raidsInWindow > 0) !== (b.raidsInWindow > 0)) return a.raidsInWindow > 0
  if (a.isEligible !== b.isEligible) return a.isEligible !== false
  if (Math.abs(a.score - b.score) > SAME) return a.score > b.score
  const share = a.raidsAttended / (a.raidsInWindow || 1) - b.raidsAttended / (b.raidsInWindow || 1)
  if (Math.abs(share) > SAME) return share > 0
  // The same score on both: the team they raid with, not the one their raids elsewhere make up for.
  return (a.fillInEventIds?.length ?? 0) < (b.fillInEventIds?.length ?? 0)
}

/** A raider's best score out of one for each of their teams. The first wins a tie. */
export function pickBestTeam<T extends TeamScore>(scores: readonly T[]): T {
  return scores.reduce((best, score) => (isBetter(score, best) ? score : best))
}

/**
 * Attendance for a raider on several teams, where only one number fits (GH #619):
 * their best team's. Each team is scored the way its own page scores them. A tie
 * goes to the team they came to more, then the first, so pass the teams in the
 * guild's order.
 *
 * `raidEvents` and `records` are the whole guild's raids and all of the raider's
 * marks on them. `teams` must not be empty.
 */
export function computeBestTeamAttendance(
  input: TeamsAttendanceInput,
  teams: readonly RaiderTeamSchedule[],
): AttendanceResult & { teamId: string } {
  return pickBestTeam(teams.map(team => {
    const { own, others } = splitRaidsForTeam(input.raidEvents, team.id)
    return {
      ...computeAttendance({
        ...input,
        config: team.rollingWeeks ? { ...input.config, rolling_attendance_weeks: team.rollingWeeks } : input.config,
        raidEvents: own,
        raiderTeamId: team.id,
        raidDays: team.raidDays,
        teamRaidDays: team.raidsPerWeek,
        weeklyAttendanceCap: team.raidsPerWeek,
        oldNightRaidIds: team.oldNightRaidIds,
        fillInEvents: others,
        fillInRecords: input.records,
      }),
      teamId: team.id,
    }
  }))
}
