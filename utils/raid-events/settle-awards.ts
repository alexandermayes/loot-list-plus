import type { createServiceRoleClient } from '@/utils/supabase/service-role'
import { trackApiError } from '@/utils/analytics/server'
import { recomputeBlpForEvents, recomputeBlpForItems } from '@/utils/blp/recompute'
import { chunkIds } from '@/utils/supabase/paginate'
import { linkUnlinkedAddonAwards } from './link-unlinked-awards'

type Service = ReturnType<typeof createServiceRoleClient>

/**
 * Catches loot up with attendance an officer saved on the website, as the addon
 * attendance route does for a sync. Run it after the response.
 *
 * Addon awards still waiting for a raid on those dates are linked first, so one
 * recompute covers them. For a raider on several teams (GH #619) being marked
 * present is what decides the raid, and that can happen here only. A linked
 * award can sit on another team's raid that this save did not touch, so its item
 * is recomputed by id as well.
 *
 * The attendance is already saved, so a failure to link is logged and tracked,
 * never thrown, and does not stop the other dates or the recompute.
 */
export async function settleAwardsAfterAttendance(
  service: Service,
  guildId: string,
  raidEventIds: string[],
  route: string,
): Promise<void> {
  const report = (error: unknown) => {
    console.error('Failed to link unlinked addon awards after attendance:', error)
    trackApiError('unknown', route, error instanceof Error ? error : new Error(String(error)))
  }

  const linkedItemIds = new Set<string>()
  try {
    const dates = new Set<string>()
    for (const ids of chunkIds(raidEventIds)) {
      const { data, error } = await service
        .from('raid_events')
        .select('raid_date')
        .eq('guild_id', guildId)
        .in('id', ids)
      if (error) throw new Error(`Failed to read raid dates: ${error.message}`)
      for (const raid of data ?? []) dates.add(raid.raid_date)
    }
    for (const date of dates) {
      try {
        const { itemIds } = await linkUnlinkedAddonAwards(service, guildId, date)
        for (const id of itemIds) linkedItemIds.add(id)
      } catch (error) {
        report(error)
      }
    }
  } catch (error) {
    report(error)
  }

  await recomputeBlpForEvents(service, guildId, raidEventIds)
  if (linkedItemIds.size > 0) await recomputeBlpForItems(service, guildId, [...linkedItemIds])
}
