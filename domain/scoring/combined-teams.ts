import type { AttendanceInput, AttendanceResult, RaidEvent } from '../types'
import { computeAttendance, filterByRaidDay, resolveOwnedEvents } from './attendance'
import { splitRaidsForTeam, type RaiderTeamSchedule, type TeamsAttendanceInput } from './best-team'

/** What the guild's raids are to a raider, with all of their teams taken together. */
export interface CombinedRaids<E extends RaidEvent> {
  /** The raids they owe, one a night. */
  owed: E[]
  /** Raids with teams they are not on. One they attended can still make up for one they missed. */
  others: E[]
  /** How many nights a week their teams raid: the most raids that count in one week. */
  raidsPerWeek: number
  /** Raids any of their teams held on nights it has since moved away from. */
  oldNightRaidIds: ReadonlySet<string>
}

/**
 * The raids a raider owes when a guild counts attendance across teams
 * (`combined_team_attendance`): every raid of every team they are on, and raids
 * with no team, each on that team's own raid days.
 *
 * They can only be at one raid a night. When two of their teams raid the same
 * night, the raid with their best mark is the one that counts.
 *
 * `teams` must not be empty. A raider on no team is scored as without the setting.
 */
export function combineRaids<E extends RaidEvent>(
  raids: readonly E[],
  records: AttendanceInput['records'],
  teams: readonly RaiderTeamSchedule[],
): CombinedRaids<E> {
  const teamIds = new Set(teams.map(team => team.id))
  const onRaidDays = new Set(teams.flatMap(team =>
    filterByRaidDay(splitRaidsForTeam(raids, team.id).own, team.raidDays, records, team.id, team.oldNightRaidIds)
  ))
  return {
    owed: resolveOwnedEvents(
      raids.filter(raid => onRaidDays.has(raid)),
      records,
      // On one team, the raid that counts is the one that team's own page counts.
      teams.length === 1 ? teams[0].id : null,
    ),
    others: raids.filter(raid => raid.raid_team_id != null && !teamIds.has(raid.raid_team_id)),
    // Teams that share a night add it once.
    raidsPerWeek: Math.max(new Set(teams.flatMap(team => team.raidDays)).size, ...teams.map(team => team.raidsPerWeek)),
    oldNightRaidIds: new Set(teams.flatMap(team => [...(team.oldNightRaidIds ?? [])])),
  }
}

/**
 * Attendance for a raider in a guild that counts it across teams: one score from
 * the raids of every team they are on, the same whichever team a page shows.
 *
 * Unlike computeBestTeamAttendance, a raid with one of their teams never makes up
 * for one they missed with another. Pass the guild's number of weeks in `config`:
 * a team's own `rollingWeeks` is not used, because one score needs one window.
 *
 * `raidEvents` and `records` are the whole guild's raids and all of the raider's
 * marks on them. `teams` must not be empty.
 */
export function computeCombinedAttendance(
  input: TeamsAttendanceInput,
  teams: readonly RaiderTeamSchedule[],
): AttendanceResult {
  const { owed, others, raidsPerWeek, oldNightRaidIds } = combineRaids(input.raidEvents, input.records, teams)
  return computeAttendance({
    ...input,
    raidEvents: owed,
    raidDays: [], // owed is already on each team's raid days
    raiderTeamId: null,
    teamRaidDays: raidsPerWeek,
    weeklyAttendanceCap: raidsPerWeek,
    oldNightRaidIds,
    fillInEvents: others,
    fillInRecords: input.records,
  })
}
