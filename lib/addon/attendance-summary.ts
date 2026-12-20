import { countTeamRaidDays, type RaidDaySettings } from '@/domain/raid-team/settings'
import type { RaidDaysOverride } from '@/domain/raid-team/types'
import { creditRaids, resolveOwnedEvents, type AttendanceRecord, type RaidEvent, type ScoringConfig } from '@/domain/scoring'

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

/**
 * A raider's team, and how many days a week it raids. A raider on no team has
 * no id, and the raid days of the guild's busiest team.
 */
export interface RaiderTeam {
  id: string | null
  raidDays: number | undefined
}

/** Each raider's team by character id, from raid_team_members with its raid_teams (raid_days_override). */
export function teamsByCharacterId(
  members: Array<{ character_id: string; raid_team_id: string; raid_teams?: unknown }>,
  guildRaidDays: RaidDaySettings | null,
): Map<string, RaiderTeam> {
  return new Map(members.map(member => {
    const team = (Array.isArray(member.raid_teams) ? member.raid_teams[0] : member.raid_teams) as { raid_days_override?: RaidDaysOverride | null } | null | undefined
    return [member.character_id, {
      id: member.raid_team_id,
      raidDays: guildRaidDays ? countTeamRaidDays(guildRaidDays, team?.raid_days_override) : undefined,
    }]
  }))
}

/**
 * Summarize one raider's attendance for the addon: the raids they owe, one a
 * night as on the web, with the guild's weekly minimum applied. The addon does
 * not know the minimum, so a week that reaches it goes out as a full one.
 */
export function summarizeAddonAttendance({ events, records, team, settings }: {
  events: RaidEvent[]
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
  /** Leave it undefined only in a guild with no teams. */
  team: RaiderTeam | undefined
  settings: object | null
}): AddonAttendance {
  const credited = creditRaids({
    events: resolveOwnedEvents(events, records, team?.id ?? null),
    records: records.map(r => ({
      raid_event_id: r.raid_event_id,
      signed_up: r.signed_up || false,
      attended: r.attended || false,
      no_call_no_show: r.status === 'no_show',
      was_late: r.was_late || false,
      was_benched: r.was_benched || false,
      is_excused: r.is_excused || false,
      points_override: r.points_override,
    })),
    config: (settings ?? {}) as Partial<ScoringConfig>,
    teamRaidDays: team?.raidDays || undefined,
    weekResetDay: (settings as { week_reset_day?: number | null } | null)?.week_reset_day,
  })
  return {
    totalRaids: credited.totalRaids,
    records: credited.records.map(toAddonRecord),
  }
}
