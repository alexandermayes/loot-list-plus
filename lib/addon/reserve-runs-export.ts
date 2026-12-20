/**
 * The guild's soft reserve runs for the addon exports (GET
 * /api/addon/export-string and GET /api/addon/guild-data), addon 2.1.
 *
 * Sent only when the guild has reserve access, the same Premium or
 * grandfathering rule the reserve run routes use (guildHasPaidAccess with
 * 'reserve_runs'). Without access the field is left out, not sent empty, so
 * an addon can tell "no access" from "no runs".
 *
 * A run goes out when it belongs to the guild, is open or locked, and its
 * raid_at is from 2 days ago to 7 days ahead: newest raid_at first, at most
 * 5 runs. Only submitted sign-ups count, as on the run page (withdrawn ones
 * are left out). Items resolve to wowhead ids through loot_items (kind
 * 'item' only); a reserved id that does not resolve is left out.
 *
 * Every read checks its error and throws, so the route answers 500 instead
 * of an export that looks complete without the runs.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { guildHasPaidAccess } from '@/utils/feature-gate'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryClient = SupabaseClient<any, any, any>

const DAY_MS = 24 * 60 * 60 * 1000
export const RESERVE_RUN_WINDOW_PAST_DAYS = 2
export const RESERVE_RUN_WINDOW_FUTURE_DAYS = 7
export const RESERVE_RUN_EXPORT_LIMIT = 5

export interface AddonReserveRunItem {
  lootItemId: string
  name: string
  bossName: string | null
  raidName: string | null
}

export interface AddonReserve {
  submissionId: string
  name: string
  /** Class token, e.g. 'WARRIOR' or 'DEATHKNIGHT'. */
  class: string
  spec: string | null
  /** Wowhead ids, one per reserve, duplicates kept. */
  items: number[]
}

export interface AddonHardReserve {
  wowheadId: number
  /** The run's "reserved for" text, when the officer set one. */
  note?: string
}

export interface AddonReserveRun {
  id: string
  title: string
  raidAt: string
  status: 'open' | 'locked'
  maxReserves: number
  allowDuplicates: boolean
  /** wowheadId (as a string key) -> item, for every reserved or hard-reserved item. */
  items: Record<string, AddonReserveRunItem>
  reserves: AddonReserve[]
  hardReserves: AddonHardReserve[]
}

interface RunRow {
  id: string
  title: string
  raid_at: string
  status: string
  max_reserves: number
  allow_duplicates: boolean
  hard_reserves: unknown
  raid_tier_id: string
}

interface SubmissionRow {
  id: string
  reserve_run_id: string
  character_name: string
  character_class: string | null
  character_spec: string | null
  items: unknown
}

interface LootItemRow {
  id: string
  name: string
  wowhead_id: number | null
  boss_name: string | null
  raid_tier_id: string
}

/** 'Death Knight' -> 'DEATHKNIGHT', the same token the export's members use. */
export function toClassToken(className: string | null | undefined): string {
  return className?.toUpperCase().replace(/\s/g, '') || 'UNKNOWN'
}

/** A Json column holding an array of loot item ids; anything else is empty. */
function idList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

/** The run's hard_reserves Json ([{ loot_item_id, reserved_for? }]); malformed entries are dropped. */
function hardReserveList(value: unknown): Array<{ loot_item_id: string; reserved_for: string | null }> {
  if (!Array.isArray(value)) return []
  const out: Array<{ loot_item_id: string; reserved_for: string | null }> = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const { loot_item_id, reserved_for } = entry as { loot_item_id?: unknown; reserved_for?: unknown }
    if (typeof loot_item_id !== 'string') continue
    out.push({ loot_item_id, reserved_for: typeof reserved_for === 'string' && reserved_for.trim() ? reserved_for.trim() : null })
  }
  return out
}

/**
 * Returns the export's reserveRuns, or undefined when the guild has no
 * reserve access. Throws on any failed read.
 */
export async function buildAddonReserveRuns(
  supabase: QueryClient,
  guildId: string,
  now: Date = new Date(),
): Promise<AddonReserveRun[] | undefined> {
  if (!(await guildHasPaidAccess(supabase, guildId, 'reserve_runs'))) return undefined

  const from = new Date(now.getTime() - RESERVE_RUN_WINDOW_PAST_DAYS * DAY_MS).toISOString()
  const to = new Date(now.getTime() + RESERVE_RUN_WINDOW_FUTURE_DAYS * DAY_MS).toISOString()

  const { data: runData, error: runError } = await supabase
    .from('reserve_runs')
    .select('id, title, raid_at, status, max_reserves, allow_duplicates, hard_reserves, raid_tier_id')
    .eq('guild_id', guildId)
    .in('status', ['open', 'locked'])
    .gte('raid_at', from)
    .lte('raid_at', to)
    .order('raid_at', { ascending: false })
    .limit(RESERVE_RUN_EXPORT_LIMIT)
  if (runError) throw new Error(`Failed to read reserve_runs: ${runError.message}`)
  const runs = (runData ?? []) as RunRow[]
  if (runs.length === 0) return []

  const runIds = runs.map(r => r.id)
  const tierIds = [...new Set(runs.map(r => r.raid_tier_id))]

  const submissions = await selectAllPagesOrThrow<SubmissionRow>('reserve_submissions', (start, end) =>
    supabase
      .from('reserve_submissions')
      .select('id, reserve_run_id, character_name, character_class, character_spec, items')
      .in('reserve_run_id', runIds)
      .eq('status', 'submitted')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(start, end))

  // Read by raid tier, never by the reserved id list (URL length). A run's
  // items are always in its tier: the join route offers only those.
  const lootItems = await selectAllPagesOrThrow<LootItemRow>('loot_items', (start, end) =>
    supabase
      .from('loot_items')
      .select('id, name, wowhead_id, boss_name, raid_tier_id')
      .in('raid_tier_id', tierIds)
      .eq('kind', 'item')
      .order('id', { ascending: true })
      .range(start, end))

  const { data: tierData, error: tierError } = await supabase
    .from('raid_tiers')
    .select('id, name')
    .in('id', tierIds)
  if (tierError) throw new Error(`Failed to read raid_tiers: ${tierError.message}`)
  const tierName = new Map(((tierData ?? []) as Array<{ id: string; name: string }>).map(t => [t.id, t.name]))

  const itemById = new Map<string, LootItemRow>()
  for (const item of lootItems) {
    if (item.wowhead_id) itemById.set(item.id, item)
  }

  const submissionsByRun = new Map<string, SubmissionRow[]>()
  for (const sub of submissions) {
    const list = submissionsByRun.get(sub.reserve_run_id) ?? []
    list.push(sub)
    submissionsByRun.set(sub.reserve_run_id, list)
  }

  return runs.map(run => {
    const items: Record<string, AddonReserveRunItem> = {}
    const resolve = (lootItemId: string): number | null => {
      const item = itemById.get(lootItemId)
      if (!item || item.raid_tier_id !== run.raid_tier_id || !item.wowhead_id) return null
      items[String(item.wowhead_id)] ??= {
        lootItemId: item.id,
        name: item.name,
        bossName: item.boss_name,
        raidName: tierName.get(item.raid_tier_id) ?? null,
      }
      return item.wowhead_id
    }

    const reserves: AddonReserve[] = (submissionsByRun.get(run.id) ?? []).map(sub => ({
      submissionId: sub.id,
      name: sub.character_name,
      class: toClassToken(sub.character_class),
      spec: sub.character_spec ?? null,
      items: idList(sub.items).flatMap(id => resolve(id) ?? []),
    }))

    const hardReserves: AddonHardReserve[] = []
    for (const hr of hardReserveList(run.hard_reserves)) {
      const wowheadId = resolve(hr.loot_item_id)
      if (wowheadId === null) continue
      hardReserves.push(hr.reserved_for ? { wowheadId, note: hr.reserved_for } : { wowheadId })
    }

    return {
      id: run.id,
      title: run.title,
      raidAt: new Date(run.raid_at).toISOString(),
      status: run.status === 'locked' ? 'locked' : 'open',
      maxReserves: run.max_reserves,
      allowDuplicates: run.allow_duplicates,
      items,
      reserves,
      hardReserves,
    }
  })
}
