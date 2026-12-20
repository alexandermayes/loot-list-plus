import type { SupabaseClient } from '@supabase/supabase-js'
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
