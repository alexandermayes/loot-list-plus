import { resolveRaidDays } from '@/domain/raid-team/settings'
import { pickScheduleSource } from '@/domain/raid-team/pick-schedule-source'
import { isDateScheduled } from '@/domain/raid-team/schedule-history'
import type { RaidDaysOverride, ScheduleHistoryEntry } from '@/domain/raid-team/types'
import type { createServiceRoleClient } from '@/utils/supabase/service-role'

type Service = ReturnType<typeof createServiceRoleClient>

const SCHEDULE_COLUMNS =
  'raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day'

export interface TeamSchedule {
  /** The team's raid days now (0 = Sunday), its own override over the guild's. */
  days: number[]
  history: ScheduleHistoryEntry[] | null
}

/**
 * Reads a raid team's schedule, or null when the guild has no such team. The
 * base schedule is resolved expansion-first, the same way Raid Tracking's
 * client resolves it (#267). Without an expansionId the guild's active
 * expansion is used.
 */
export async function loadTeamSchedule(
  service: Service,
  guildId: string,
  teamId: string,
  expansionId?: string | null,
): Promise<TeamSchedule | null> {
  const resolvedExpansionId = expansionId || (
    await service
      .from('guilds')
      .select('active_expansion_id')
      .eq('id', guildId)
      .maybeSingle()
  ).data?.active_expansion_id

  const [{ data: team }, { data: guildSettings }, { data: expansion }] = await Promise.all([
    service
      .from('raid_teams')
      .select('raid_days_override, schedule_history')
      .eq('id', teamId)
      .eq('guild_id', guildId)
      .maybeSingle(),
    service
      .from('guild_settings')
      .select(SCHEDULE_COLUMNS)
      .eq('guild_id', guildId)
      .maybeSingle(),
    resolvedExpansionId
      ? service
        .from('expansions')
        .select(SCHEDULE_COLUMNS)
        .eq('id', resolvedExpansionId)
        .eq('guild_id', guildId)
        .maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  if (!team) return null

  const source = pickScheduleSource(expansion, guildSettings)
  return {
    days: source ? resolveRaidDays(source, team.raid_days_override as RaidDaysOverride | null) : [],
    history: (team.schedule_history as ScheduleHistoryEntry[] | null) ?? null,
  }
}

/** True when the team was due to raid on this date (YYYY-MM-DD). */
export function isTeamRaidDay(schedule: TeamSchedule, date: string): boolean {
  return isDateScheduled(date, new Date(`${date}T00:00:00Z`).getUTCDay(), schedule.days, schedule.history)
}
