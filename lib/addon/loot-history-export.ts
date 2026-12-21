/**
 * The guild's recent loot awards for the addon exports (GET
 * /api/addon/export-string and GET /api/addon/guild-data), addon 2.1.
 *
 * Awards (loot_history) of this guild only, dated in the last
 * HISTORY_WINDOW_DAYS days, newest first, at most HISTORY_EXPORT_LIMIT. Need
 * rows and items with no wowhead id are left out (the addon is item-only,
 * D-14). A failed read throws, so the route answers 500.
 *
 * loot_history stores the raid night (awarded_date) and when the row was
 * written (created_at), not the moment the item was handed out. awardedAt is
 * created_at when that falls on the award's night or the day after (an
 * award recorded during or right after the raid), and otherwise midnight UTC
 * of awarded_date (an award entered later for an older night).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isNeedRow } from '@/domain/loot/item-identity'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryClient = SupabaseClient<any, any, any>

const DAY_MS = 24 * 60 * 60 * 1000
export const HISTORY_WINDOW_DAYS = 35
export const HISTORY_EXPORT_LIMIT = 300

export interface AddonHistoryEntry {
  /** Character name. */
  name: string
  wowheadId: number
  itemName: string
  awardedAt: string
  bossName?: string
}

type One<T> = T | T[] | null

interface HistoryRow {
  awarded_date: string
  created_at: string | null
  character_name: string | null
  characters: One<{ name: string | null }>
  loot_items: One<{ name: string; wowhead_id: number | null; boss_name: string | null; kind?: string | null }>
}

const first = <T>(value: One<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value)

/** See the module comment: created_at on the night or the day after, else the night at midnight UTC. */
export function historyAwardedAt(awardedDate: string, createdAt: string | null): string {
  const night = Date.parse(`${awardedDate}T00:00:00.000Z`)
  if (Number.isNaN(night)) return createdAt ? new Date(createdAt).toISOString() : awardedDate
  if (createdAt) {
    const created = Date.parse(createdAt)
    if (!Number.isNaN(created) && created >= night && created < night + 2 * DAY_MS) {
      return new Date(created).toISOString()
    }
  }
  return new Date(night).toISOString()
}

export async function buildAddonHistory(
  supabase: QueryClient,
  guildId: string,
  now: Date = new Date(),
): Promise<AddonHistoryEntry[]> {
  const since = new Date(now.getTime() - HISTORY_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10)

  const { data, error } = await supabase
    .from('loot_history')
    .select('awarded_date, created_at, character_name, characters(name), loot_items(name, wowhead_id, boss_name, kind)')
    .eq('guild_id', guildId)
    .gte('awarded_date', since)
    .order('awarded_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(HISTORY_EXPORT_LIMIT)
  if (error) throw new Error(`Failed to read loot_history for the addon history: ${error.message}`)

  const out: AddonHistoryEntry[] = []
  for (const row of (data ?? []) as HistoryRow[]) {
    const item = first(row.loot_items)
    if (!item || isNeedRow(item) || !item.wowhead_id) continue
    const name = first(row.characters)?.name ?? row.character_name
    if (!name) continue
    const entry: AddonHistoryEntry = {
      name,
      wowheadId: item.wowhead_id,
      itemName: item.name,
      awardedAt: historyAwardedAt(row.awarded_date, row.created_at),
    }
    if (item.boss_name) entry.bossName = item.boss_name
    out.push(entry)
  }
  return out
}
