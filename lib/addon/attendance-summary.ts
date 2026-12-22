import { countBusiestTeamRaidDays, countTeamRaidDays, resolveRaidDays, type RaidDaySettings } from '@/domain/raid-team/settings'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import type { RaidDaysOverride, ScheduleHistoryEntry } from '@/domain/raid-team/types'
import { creditRaids, filterByRaidDay, findFillIns, hasMinimumRaids, pickBestTeam, resolveOwnedEvents, splitRaidsForTeam, type AttendanceRecord, type RaidEvent, type ScoringConfig } from '@/domain/scoring'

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

/**
 * Summarize one raider's attendance for the addon: the raids they owe, on their
 * raid days and one a night as on the web, with the guild's weekly minimum
 * applied. The addon does not know the minimum, so a week that reaches it goes
 * out as a full one. The addon has one number for each raider, so a raider on
 * several teams goes out as they are scored on their best one.
 */
export function summarizeAddonAttendance({ events, markedRaidIds, records, teams, settings }: {
  events: RaidEvent[]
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
  const credited = pickBestTeam(teams.map(({ id, raidDays, raidsPerWeek, history }) => {
    // Raids the team held before it changed its nights. They still count.
    const oldNightRaidIds = id
      ? new Set(findOldNightRaids(events, { id, raidDays, history }).filter(raidId => markedRaidIds.has(raidId)))
      : undefined
    const owed = resolveOwnedEvents(filterByRaidDay(events, raidDays, marks, id, oldNightRaidIds), marks, id)
    const credited = creditRaids({
      events: owed,
      records: marks,
      // As computeBestTeamAttendance: a raid with one team can make up for one missed with another.
      ...(id && teams.length > 1 && {
        fillIns: findFillIns(owed, marks, splitRaidsForTeam(events, id).others, marks),
        weeklyCap: raidsPerWeek,
      }),
      config: (settings ?? {}) as Partial<ScoringConfig>,
      teamRaidDays: raidsPerWeek || undefined,
      oldNightRaidIds,
      weekResetDay: (settings as { week_reset_day?: number | null } | null)?.week_reset_day,
    })
    return {
      ...credited,
      isEligible: hasMinimumRaids(credited.attendedWithoutMinimum, settings ?? {}, (settings as { new_member_mode?: string | null } | null)?.new_member_mode),
    }
  }))
  return {
    totalRaids: credited.totalRaids,
    records: credited.records.map(toAddonRecord),
  }
}
