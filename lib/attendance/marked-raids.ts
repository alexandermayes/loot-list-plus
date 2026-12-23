import type { SupabaseClient } from '@supabase/supabase-js'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import { resolveTeamSchedule, type RaidDaySettings } from '@/domain/raid-team/settings'
import type { TeamSchedule } from '@/domain/raid-team/types'
import type { RaidEvent, RaiderTeamSchedule } from '@/domain/scoring'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'

/** Which of these raids have anyone marked on them. Throws when the read fails. */
export async function readMarkedRaidIds(
  // Every page and route has its own client type.
  supabase: Pick<SupabaseClient, 'from'>,
  raidIds: readonly string[],
): Promise<Set<string>> {
  const pages = await Promise.all(chunkIds(raidIds).map(ids =>
    selectAllPagesOrThrow<{ raid_event_id: string | null }>('marked raids', (start, end) =>
      supabase
        .from('attendance_records')
        .select('raid_event_id')
        .in('raid_event_id', ids)
        .order('id', { ascending: true })
        .range(start, end)
    )
  ))
  return new Set(pages.flat().flatMap(record => record.raid_event_id ?? []))
}

/**
 * What each of a raider's teams scores them by, for computeBestTeamAttendance:
 * its raid days, and the raids it held on nights it has since moved away from.
 * Throws when a read fails.
 */
export function readTeamSchedules(
  supabase: Pick<SupabaseClient, 'from'>,
  guildRaidDays: RaidDaySettings,
  teams: readonly TeamSchedule[],
  raids: RaidEvent[],
): Promise<RaiderTeamSchedule[]> {
  return Promise.all(teams.map(async team => {
    const schedule = resolveTeamSchedule(guildRaidDays, team)
    const oldNights = findOldNightRaids(raids, { ...schedule, history: team.schedule_history })
    return { ...schedule, oldNightRaidIds: await readMarkedRaidIds(supabase, oldNights) }
  }))
}
