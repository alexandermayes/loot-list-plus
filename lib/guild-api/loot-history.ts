/**
 * The loot history the guild API answers with (GET /api/v1/loot-history, GH #271).
 *
 * People build on this shape, so add fields freely but never rename or remove
 * one. Officers' notes on an award and who recorded it are left out on purpose:
 * a key often ends up behind a public page.
 */
import { isNeedRow } from '@/domain/loot/item-identity'
import { chunkIds } from '@/utils/supabase/paginate'
import type { TypedServiceClient } from '@/utils/supabase/typed-service-role'

export const LOOT_HISTORY_DEFAULT_LIMIT = 100
export const LOOT_HISTORY_MAX_LIMIT = 500

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The last award of a page. The next page starts after it. */
interface Cursor {
  awardedOn: string
  id: string
}

export interface LootHistoryQuery {
  from?: string
  to?: string
  limit: number
  after?: Cursor
}

export interface GuildApiAward {
  id: string
  /** The raid night, YYYY-MM-DD. */
  awarded_on: string
  /** When the award was entered in LootList+. */
  recorded_at: string | null
  /** Class is null for someone who isn't in LootList+. */
  character: { name: string; class: string | null }
  /** wowhead_id and boss are null when the award names a kind of gear, not an item (Discovery raids). */
  item: { name: string; wowhead_id: number | null; slot: string | null; boss: string | null; raid: string | null }
  raid_team: string | null
}

export interface LootHistoryPage {
  awards: GuildApiAward[]
  nextCursor: string | null
}

function isDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`)
  return DATE_PATTERN.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export function encodeCursor({ awardedOn, id }: Cursor): string {
  return Buffer.from(`${awardedOn}|${id}`).toString('base64url')
}

// Both halves go into a filter string, so nothing but a date and an id gets through.
function decodeCursor(value: string): Cursor | null {
  const [awardedOn, id, ...rest] = Buffer.from(value, 'base64url').toString('utf8').split('|')
  return rest.length === 0 && isDate(awardedOn) && UUID_PATTERN.test(id ?? '') ? { awardedOn, id } : null
}

/** Reads the request's options, or says which one is wrong. */
export function parseLootHistoryQuery(params: URLSearchParams): { query: LootHistoryQuery } | { error: string } {
  const query: LootHistoryQuery = { limit: LOOT_HISTORY_DEFAULT_LIMIT }

  for (const name of ['from', 'to'] as const) {
    const value = params.get(name)
    if (value === null) continue
    if (!isDate(value)) return { error: `${name} must be a date like 2027-01-31` }
    query[name] = value
  }
  if (query.from && query.to && query.from > query.to) return { error: 'from must not be after to' }

  const limit = params.get('limit')
  if (limit !== null) {
    query.limit = Number(limit)
    if (!/^\d+$/.test(limit) || query.limit < 1 || query.limit > LOOT_HISTORY_MAX_LIMIT) {
      return { error: `limit must be a whole number from 1 to ${LOOT_HISTORY_MAX_LIMIT}` }
    }
  }

  const cursor = params.get('cursor')
  if (cursor !== null) {
    const after = decodeCursor(cursor)
    if (!after) return { error: 'cursor must be the next_cursor of an earlier answer' }
    query.after = after
  }
  return { query }
}

/** Current name and class by character id. loot_history.character_id has no foreign key to embed through. */
async function readCharacters(supabase: TypedServiceClient, ids: string[]) {
  const characters = new Map<string, { name: string; class: string | null }>()
  for (const chunk of chunkIds(ids)) {
    const { data, error } = await supabase.from('characters').select('id, name, wow_classes(name)').in('id', chunk)
    if (error) throw new Error(`Failed to read characters for the guild API: ${error.message}`)
    for (const row of data ?? []) characters.set(row.id, { name: row.name, class: row.wow_classes?.name ?? null })
  }
  return characters
}

/** One page of a guild's awards, newest raid night first. A failed read throws. */
export async function readLootHistoryPage(
  supabase: TypedServiceClient,
  guildId: string,
  { from, to, limit, after }: LootHistoryQuery,
): Promise<LootHistoryPage> {
  let select = supabase
    .from('loot_history')
    .select('id, awarded_date, created_at, character_id, character_name, loot_items(name, wowhead_id, item_slot, boss_name, kind), raid_tiers(name), raid_events(raid_teams(name))')
    .eq('guild_id', guildId)
  if (from) select = select.gte('awarded_date', from)
  if (to) select = select.lte('awarded_date', to)
  if (after) select = select.or(`awarded_date.lt.${after.awardedOn},and(awarded_date.eq.${after.awardedOn},id.lt.${after.id})`)

  // One more than asked for, to know whether another page follows.
  const { data, error } = await select
    .order('awarded_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1)
  if (error) throw new Error(`Failed to read loot_history for the guild API: ${error.message}`)

  const rows = (data ?? []).slice(0, limit)
  const characters = await readCharacters(supabase, [...new Set(rows.flatMap(row => row.character_id ?? []))])
  const last = rows.at(-1)

  return {
    awards: rows.map(row => {
      const character = row.character_id ? characters.get(row.character_id) : undefined
      const isNeed = isNeedRow(row.loot_items)
      return {
        id: row.id,
        awarded_on: row.awarded_date,
        recorded_at: row.created_at,
        character: { name: character?.name ?? row.character_name ?? 'Unknown', class: character?.class ?? null },
        item: {
          name: row.loot_items.name,
          wowhead_id: isNeed ? null : row.loot_items.wowhead_id || null,
          slot: row.loot_items.item_slot,
          // A need's boss_name is a placeholder, not a boss.
          boss: isNeed ? null : row.loot_items.boss_name,
          raid: row.raid_tiers.name,
        },
        raid_team: row.raid_events?.raid_teams?.name ?? null,
      }
    }),
    nextCursor: last && (data ?? []).length > limit ? encodeCursor({ awardedOn: last.awarded_date, id: last.id }) : null,
  }
}
