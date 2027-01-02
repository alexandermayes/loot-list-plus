import { hasFeature } from '@/domain/guild/feature-flags'
import { countBusiestTeamRaidDays, countTeamRaidDays, resolveRaidDays, type RaidDaySettings } from '@/domain/raid-team/settings'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import type { RaidDaysOverride, ScheduleHistoryEntry } from '@/domain/raid-team/types'
import { combineRaids, creditRaids, filterByRaidDay, findFillIns, hasMinimumRaids, pickBestTeam, raidsSinceJoining, resolveAttendanceWindow, resolveOwnedEvents, splitRaidsForTeam, type AttendanceRecord, type RaidEvent, type ScoringConfig } from '@/domain/scoring'

/** One raider's attendance as the addon reads it. Its Lua engine turns this into a score. */
export interface AddonAttendance {
  records: AddonAttendanceRecord[]
  totalRaids: number
}

/** The optional marks are only sent when set, which keeps the string short. */
export interface AddonAttendanceRecord {
  signed_up: boolean
  attended: boolean
  no_call_no_show: boolean
  was_late?: true
  was_benched?: true
  is_excused?: true
  points_override?: number
}

/** The attendance_records columns summarizeAddonAttendance reads. */
export const ADDON_ATTENDANCE_COLUMNS =
  'character_id, raid_event_id, attended, signed_up, status, was_late, was_benched, is_excused, points_override'

function toAddonRecord(record: AttendanceRecord): AddonAttendanceRecord {
  return {
    signed_up: record.signed_up,
    attended: record.attended,
    no_call_no_show: record.no_call_no_show,
    ...(record.was_late && { was_late: true as const }),
    ...(record.was_benched && { was_benched: true as const }),
    ...(record.is_excused && { is_excused: true as const }),
    ...(record.points_override != null && { points_override: record.points_override }),
  }
}

/** Which raids count for a raider: their team's, or the guild's when they are on no team. */
export interface RaiderTeam {
  /** Null for a raider on no team. */
  id: string | null
  /** The days of the week the team raids (0 is Sunday), its own or the guild's. Empty counts every day. */
  raidDays: number[]
  /** How many raids a full week is: the team's, or the guild's busiest team's for a raider on no team. */
  raidsPerWeek: number | undefined
  /** The team's raid days over time, for raids from before it changed its nights. */
  history?: ScheduleHistoryEntry[] | null
}

/**
 * Each raider's teams by character id, in the guild's order, from raid_team_members
 * with its raid_teams (raid_days_override, schedule_history, sort_order).
 */
export function teamsByCharacterId(
  members: Array<{ character_id: string; raid_team_id: string; raid_teams?: unknown }>,
  guildRaidDays: RaidDaySettings | null,
): Map<string, RaiderTeam[]> {
  type Team = { raid_days_override?: RaidDaysOverride | null; schedule_history?: ScheduleHistoryEntry[] | null; sort_order?: number | null }
  const rows = members.map(member => ({
    ...member, team: (Array.isArray(member.raid_teams) ? member.raid_teams[0] : member.raid_teams) as Team | null | undefined,
  }))
  const teams = new Map<string, RaiderTeam[]>()
  for (const { character_id, raid_team_id, team } of rows.sort((a, b) => (a.team?.sort_order ?? 0) - (b.team?.sort_order ?? 0))) {
    teams.set(character_id, [...teams.get(character_id) ?? [], {
      id: raid_team_id,
      raidDays: guildRaidDays ? resolveRaidDays(guildRaidDays, team?.raid_days_override) : [],
      raidsPerWeek: guildRaidDays ? countTeamRaidDays(guildRaidDays, team?.raid_days_override) : undefined,
      history: team?.schedule_history,
    }])
  }
  return teams
}

/** What counts for a raider on no team, from every team the guild has. */
export function raiderOnNoTeam(
  guildTeams: Array<{ raid_days_override: unknown }>,
  guildRaidDays: RaidDaySettings | null,
): RaiderTeam {
  return {
    id: null,
    raidDays: guildRaidDays ? resolveRaidDays(guildRaidDays, null) : [],
    raidsPerWeek: guildRaidDays
      ? countBusiestTeamRaidDays(guildRaidDays, guildTeams as Array<{ raid_days_override: RaidDaysOverride | null }>)
      : undefined,
  }
}

const countsAcrossTeams = (settings: object | null) =>
  (settings as { combined_team_attendance?: boolean | null } | null)?.combined_team_attendance === true

/** The first raid day that counts (YYYY-MM-DD). */
export interface AddonAttendanceStart {
  /** For a raider on no team. */
  guild: string
  /** By team id, from each team's own number of weeks. */
  teams: ReadonlyMap<string, string>
  /** The earliest of them all, which is where the addon routes read from. */
  earliest: string
}

/**
 * Where the attendance weeks start, or the expansion when that is later, as
 * computeAttendance has it. The addon scores every raid it is sent, so the raids
 * sent are what sets the window. It goes by date, because a number of raids is
 * more weeks in one guild than in another.
 *
 * A guild that leaves Premium keeps its teams, but not their own number of weeks.
 * One that counts attendance across teams has one score, so one number of weeks.
 */
export function addonAttendanceStart({ guild, settings, guildTeams, today, raidStartDate }: {
  guild: { subscription_tier: string | null }
  settings: { rolling_attendance_weeks?: number | null; week_reset_day?: number | null } | null
  guildTeams: ReadonlyArray<{ id: string; rolling_weeks_override: number | null }>
  today: string
  raidStartDate: string | null | undefined
}): AddonAttendanceStart {
  const startOf = (teamWeeks: number | null) => {
    const { fetchStart } = resolveAttendanceWindow({
      guildRollingWeeks: settings?.rolling_attendance_weeks,
      teamRollingWeeksOverride: teamWeeks,
      asOfDate: today,
      weekResetDay: settings?.week_reset_day,
    })
    return raidStartDate && raidStartDate > fetchStart ? raidStartDate : fetchStart
  }
  const ownWeeks = hasFeature(guild, 'raid_teams') && !countsAcrossTeams(settings)
  const teams = new Map(guildTeams.map(team => [team.id, startOf(ownWeeks ? team.rolling_weeks_override : null)]))
  const guildStart = startOf(null)
  return { guild: guildStart, teams, earliest: [guildStart, ...teams.values()].sort()[0] }
}

/**
 * Summarize one raider's attendance for the addon: the raids they owe, on their
 * raid days and one a night as on the web, with the guild's weekly minimum
 * applied. Each team counts its own number of weeks, and a guild can score new
 * members only on the raids since they joined. The addon does not know the
 * minimum, so a week that reaches it goes out as a full one. The addon has one
 * number for each raider, so a raider on several teams goes out as they are
 * scored on their best one, or on all of them together in a guild that counts
 * attendance across teams.
 */
export function summarizeAddonAttendance({ events, start, markedRaidIds, records, teams, memberJoinedAt, vacationWeeks, settings }: {
  /** The guild's raids from `start.earliest` on. */
  events: RaidEvent[]
  start: AddonAttendanceStart
  /** The raids anyone in the guild is marked on. */
  markedRaidIds: ReadonlySet<string>
  records: Array<{
    raid_event_id: string
    signed_up: boolean | null
    attended: boolean | null
    status: string | null
    was_late?: boolean | null
    was_benched?: boolean | null
    is_excused?: boolean | null
    points_override?: number | null
  }>
  /** From teamsByCharacterId, or only raiderOnNoTeam. Never empty. */
  teams: readonly RaiderTeam[]
  /** The day the raider joined the guild (YYYY-MM-DD), when it is known. */
  memberJoinedAt?: string
  /** The weeks the raider takes off, from readVacationWeeks. */
  vacationWeeks: readonly string[] | undefined
  settings: object | null
}): AddonAttendance {
  const marks = records.map(r => ({
    raid_event_id: r.raid_event_id,
    signed_up: r.signed_up || false,
    attended: r.attended || false,
    no_call_no_show: r.status === 'no_show',
    was_late: r.was_late || false,
    was_benched: r.was_benched || false,
    is_excused: r.is_excused || false,
    points_override: r.points_override,
  }))
  const { week_reset_day: weekResetDay, new_member_mode: newMemberMode } =
    (settings ?? {}) as { week_reset_day?: number | null; new_member_mode?: string | null }
  const sinceJoining = (raids: RaidEvent[]) => raidsSinceJoining(raids, marks, newMemberMode, memberJoinedAt)
  const raidsFrom = (firstDay: string) => events.filter(event => event.raid_date >= firstDay)
  // Raids the team held before it changed its nights. They still count.
  const oldNightsOf = (id: string, { raidDays, history }: RaiderTeam) =>
    new Set(findOldNightRaids(events, { id, raidDays, history }).filter(raidId => markedRaidIds.has(raidId)))

  if (countsAcrossTeams(settings) && teams.some(team => team.id)) {
    const { owed: theirs, others, raidsPerWeek, oldNightRaidIds } = combineRaids(raidsFrom(start.guild), marks, teams.flatMap(team => team.id ? {
      id: team.id,
      raidDays: team.raidDays,
      // With no schedule to go by there is no limit, and a week has seven nights.
      raidsPerWeek: team.raidsPerWeek || 7,
      oldNightRaidIds: oldNightsOf(team.id, team),
    } : []))
    const owed = sinceJoining(theirs)
    const { records: sent, totalRaids } = creditRaids({
      events: owed,
      records: marks,
      fillIns: findFillIns(owed, marks, others, marks),
      config: (settings ?? {}) as Partial<ScoringConfig>,
      weeklyCap: raidsPerWeek,
      teamRaidDays: raidsPerWeek,
      oldNightRaidIds,
      vacationWeeks,
      weekResetDay,
    })
    return { totalRaids, records: sent.map(toAddonRecord) }
  }

  const credited = pickBestTeam(teams.map(team => {
    const { id, raidDays, raidsPerWeek } = team
    const oldNightRaidIds = id ? oldNightsOf(id, team) : undefined
    const raids = raidsFrom((id && start.teams.get(id)) || start.guild)
    // As computeBestTeamAttendance: a raid with one team can make up for one missed with another.
    const several = id && teams.length > 1 ? splitRaidsForTeam(raids, id) : null
    const owed = resolveOwnedEvents(
      sinceJoining(filterByRaidDay(several?.own ?? raids, raidDays, marks, id, oldNightRaidIds)), marks, id)
    const credited = creditRaids({
      events: owed,
      records: marks,
      ...(several && {
        fillIns: findFillIns(owed, marks, several.others, marks),
        weeklyCap: raidsPerWeek,
      }),
      config: (settings ?? {}) as Partial<ScoringConfig>,
      teamRaidDays: raidsPerWeek || undefined,
      oldNightRaidIds,
      vacationWeeks,
      weekResetDay,
    })
    return {
      ...credited,
      isEligible: hasMinimumRaids(credited.attendedWithoutMinimum, settings ?? {}, newMemberMode),
    }
  }))
  return {
    totalRaids: credited.totalRaids,
    records: credited.records.map(toAddonRecord),
  }
}
