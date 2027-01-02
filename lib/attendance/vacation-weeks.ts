import type { SupabaseClient } from '@supabase/supabase-js'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'

/** The weeks each raider takes off, as the first day of each, by character id. */
export type VacationWeeks = ReadonlyMap<string, readonly string[]>

/**
 * The weeks a guild's raiders take off, for `AttendanceInput.vacationWeeks`. None,
 * with no read, in a guild that has vacation weeks off. Everything that scores
 * attendance reads them here, so a score is the same wherever it is shown.
 * Throws when the read fails.
 */
export async function readVacationWeeks(
  // Every page and route has its own client type.
  supabase: Pick<SupabaseClient, 'from'>,
  guildId: string,
  settings: object | null | undefined,
  /** For one raider's score. Omit for the whole guild. */
  characterId?: string,
): Promise<VacationWeeks> {
  const weeks = new Map<string, string[]>()
  if ((settings as { vacation_weeks_enabled?: boolean | null } | null)?.vacation_weeks_enabled !== true) return weeks
  const rows = await selectAllPagesOrThrow<{ character_id: string; week_start: string }>('vacation weeks', (start, end) => {
    const guildRows = supabase.from('vacation_weeks').select('character_id, week_start').eq('guild_id', guildId)
    return (characterId ? guildRows.eq('character_id', characterId) : guildRows)
      .order('id', { ascending: true })
      .range(start, end)
  })
  for (const { character_id, week_start } of rows) weeks.set(character_id, [...weeks.get(character_id) ?? [], week_start])
  return weeks
}
