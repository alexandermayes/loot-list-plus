/**
 * Keeps the Forever drop list current. Compares That's My BIS's published
 * Forever table (a public CSV export) and Wowhead's item tooltips with the
 * committed list, and works out what to add. The feed lags, so it also asks
 * Wowhead about the unlisted ids around the raid drops: Wowhead has no page for
 * an item until somebody has seen it drop.
 *
 * It only ever adds. A drop the feed does not have stays, because the feed is
 * filled in by players and lags. A drop the sources put on a different boss
 * than we do is reported for a person to decide, never moved. A trash drop,
 * such as a recipe, can be listed in more than one raid; a boss drop is listed
 * in one.
 *
 * Side-effect free at import time and every fetch goes through an injected
 * fetchImpl, so tests stay offline. Only script code may use this: the app reads
 * the committed files and never calls either site.
 */
import { parse } from 'csv-parse/sync'
import { findManifestRaid } from '@/data/expansions/forever/lookup'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import { BOSS_ALSO_KNOWN_AS, TRASH_KEY, type RaidLootItem } from '@/data/expansions/forever/raid-loot'
import { FACTION_ITEM_ALIASES } from '@/domain/loot/faction-item-aliases'
import { normalizeCatalogName } from '@/lib/loot/guild-scoped-lookup'
import { parseWowheadItem, type WowheadTooltip } from './wowhead-item'

export const FEED_URL = 'https://thatsmybis.com/loot/table/forever/csv'
export const TOOLTIP_URL = 'https://nether.wowhead.com/forever/tooltip/item/{id}'
export const USER_AGENT = 'LootListPlus raid loot snapshot'

// Far below the 286 drops the feed held on 2026-12-16, so only a broken or
// replaced export trips it.
const MIN_FEED_ROWS = 100
const FEED_COLUMNS = ['instance_name', 'source_name', 'item_name', 'item_id'] as const
const ATTEMPTS = 3
const BATCH = 10

/**
 * The id ranges the raid drops sit in, first and last included. 385 of the 423
 * drops listed on 2026-12-31 are in them; the rest are reused Classic items and
 * one-offs, which only the feed can find.
 */
export const SWEEP_RANGES: ReadonlyArray<readonly [number, number]> = [
  [278200, 278700],
  [278900, 279060],
  [279290, 279330],
  [279480, 279530],
  [280200, 280220],
  [280570, 280610],
]

/** Epics in those ranges that come from somewhere else. */
const NOT_RAID_DROPS: ReadonlySet<number> = new Set([
  278468, // Premier Grand Marshal's Barricade, a PvP reward
  278469, // Premier High Warlord's Barricade, a PvP reward
  280579, // Shadowsong Prowler, The Watchers' mount
])

const EPIC = 4

/** The unplaced list's key for an item no source ties to a raid. */
export const UNKNOWN_RAID = 'Unknown raid'

/** Raid name, then boss key (or trash), then item ids. */
export type Drops = Record<string, Record<string, number[]>>

export interface DropsFile {
  raids: Drops
  unplaced: Record<string, number[]>
}

export interface FeedDrop {
  id: number
  name: string
  raid: string
  source: string
}

export type ItemDetails = RaidLootItem & { droppedBy: string | null }

export interface TrackResult {
  drops: DropsFile
  added: Array<{ id: number; name: string; raid: string; boss: string }>
  /** New epics no source ties to a raid boss, put on the unplaced list. */
  unknown: Array<{ id: number; name: string; droppedBy: string | null }>
  /** Things a person has to look at; none of them changed the list. */
  notes: string[]
}

/** The site could not be reached; worth trying again tomorrow. */
export class SourceOutageError extends Error {}

/** What the sources call a boss, where it is neither our name nor the alias raiders see. */
const SOURCE_NAMES: Readonly<Record<string, string>> = {
  Bandalar: 'bandalar-summit-guardian',
  'Sylvestris Dusksong': 'sylvestris-and-stormwraith',
  Ravus: 'torment-of-the-sayaad',
  Darlissa: 'torment-of-the-sayaad',
  // The characters Wowhead's "Dropped by" line names for these encounters.
  Kathris: 'kathris-the-haunted',
  Vaelorian: 'time-lost-battalion',
  'Lady Starsong': 'council-of-thorns',
  'Mave Whisperwind': 'council-of-thorns',
  'Valdrus Blackthorne': 'the-wild-king',
  Trash: TRASH_KEY,
  'Trash Mobs': TRASH_KEY,
  'Raid Trash': TRASH_KEY,
  // The feed files profession recipes under "Recipes". Wowhead's drop lists have
  // every one of them coming off trash, in Hyjal Summit and Barrow Deeps alike,
  // and none off a boss (checked 2026-12-21).
  Recipes: TRASH_KEY,
}

/** The boss key a source's name stands for in that raid, or null when it is not one we know. */
export function resolveBossKey(raidName: string, source: string): string | null {
  const raid = FOREVER_MANIFEST.raids.find(candidate => candidate.name === raidName)
  const wanted = normalizeCatalogName(source)
  if (!raid || wanted === null) return null
  const same = (name: string) => normalizeCatalogName(name) === wanted
  const keys = new Set([...raid.bosses.map(boss => boss.key), TRASH_KEY])
  const named =
    raid.bosses.find(boss => same(boss.name) || same(BOSS_ALSO_KNOWN_AS[boss.key] ?? ''))?.key ??
    Object.entries(SOURCE_NAMES).find(([name]) => same(name))?.[1]
  return named !== undefined && keys.has(named) ? named : null
}

/** The raid and boss a "Dropped by" name stands for, or null when it is no raid boss of ours. */
function findBoss(droppedBy: string): { raid: string; key: string } | null {
  for (const { name: raid } of FOREVER_MANIFEST.raids) {
    const key = resolveBossKey(raid, droppedBy)
    if (key !== null) return { raid, key }
  }
  return null
}

export function bossLabel(raidName: string, key: string): string {
  if (key === TRASH_KEY) return 'Trash'
  return FOREVER_MANIFEST.raids.find(raid => raid.name === raidName)?.bosses.find(boss => boss.key === key)?.name ?? key
}

export function parseFeed(csv: string): FeedDrop[] {
  const rows = parse(csv, { columns: true, bom: true, skip_empty_lines: true }) as Array<Record<string, string>>
  const missing = FEED_COLUMNS.filter(column => !(column in (rows[0] ?? {})))
  if (missing.length > 0) throw new Error(`The loot feed has no ${missing.join(', ')} column`)
  if (rows.length < MIN_FEED_ROWS) throw new Error(`The loot feed has only ${rows.length} rows`)
  return rows.map(row => {
    const id = Number(row.item_id)
    if (!Number.isInteger(id) || id <= 0) throw new Error(`The loot feed has a bad item id "${row.item_id}"`)
    return { id, name: row.item_name, raid: row.instance_name, source: row.source_name }
  })
}

/** Ids to read from Wowhead: ours, the unplaced ones and anything new in the feed. */
export function idsToRead(current: DropsFile, feed: readonly FeedDrop[]): number[] {
  return [
    ...new Set([
      ...Object.values(current.raids).flatMap(raid => Object.values(raid).flat()),
      ...Object.values(current.unplaced).flat(),
      ...feed.map(drop => drop.id).filter(id => !(id in FACTION_ITEM_ALIASES)),
    ]),
  ].sort((a, b) => a - b)
}

/** Ids to look for on Wowhead: the sweep ranges, less everything idsToRead covers. */
export function idsToSweep(current: DropsFile, feed: readonly FeedDrop[]): number[] {
  const known = new Set(idsToRead(current, feed))
  return SWEEP_RANGES.flatMap(([first, last]) =>
    Array.from({ length: last - first + 1 }, (_, i) => first + i).filter(id => !known.has(id) && !NOT_RAID_DROPS.has(id))
  )
}

/** `swept` holds the ids fetchSweep found; their details are in `details` like any other. */
export function trackDrops(
  current: DropsFile,
  feed: readonly FeedDrop[],
  details: ReadonlyMap<number, ItemDetails>,
  swept: readonly number[] = []
): TrackResult {
  const drops: DropsFile = structuredClone(current)
  const added: TrackResult['added'] = []
  const unknown: TrackResult['unknown'] = []
  const notes: string[] = []
  // Every raid an id is listed in, with its boss key there.
  const placed = new Map<number, Array<{ raid: string; key: string }>>()
  const record = (id: number, raid: string, key: string) => placed.set(id, [...(placed.get(id) ?? []), { raid, key }])
  for (const [raid, bosses] of Object.entries(drops.raids)) {
    for (const [key, ids] of Object.entries(bosses)) for (const id of ids) record(id, raid, key)
  }

  const place = (id: number, name: string, raid: string, key: string) => {
    const bosses = (drops.raids[raid] ??= {})
    ;(bosses[key] ??= []).push(id)
    record(id, raid, key)
    added.push({ id, name, raid, boss: bossLabel(raid, key) })
    for (const [unplacedRaid, ids] of Object.entries(drops.unplaced)) {
      drops.unplaced[unplacedRaid] = ids.filter(other => other !== id)
    }
  }

  for (const drop of feed) {
    // The other faction's copy of a quest head; the app maps it onto ours.
    if (drop.id in FACTION_ITEM_ALIASES) continue
    const what = `${drop.name} (${drop.id})`
    const raid = findManifestRaid(drop.raid, FOREVER_MANIFEST.raids)
    const raidName = raid && FOREVER_MANIFEST.raids[raid.index].name
    const key = raidName ? resolveBossKey(raidName, drop.source) : null
    const listed = placed.get(drop.id) ?? []
    if (!raidName || key === null) {
      if (listed.length === 0) notes.push(`${what}: the feed says "${drop.source}" in "${drop.raid}", which we do not know`)
      continue
    }
    const ours = listed.find(where => where.raid === raidName)
    if (ours) {
      // Settled when Wowhead has it where we do: that is two against the feed.
      const droppedBy = details.get(drop.id)?.droppedBy
      const backed = droppedBy != null && resolveBossKey(raidName, droppedBy) === ours.key
      if (ours.key !== key && !backed) {
        notes.push(`${what}: we list ${bossLabel(ours.raid, ours.key)}, the feed says ${bossLabel(raidName, key)}`)
      }
      continue
    }
    // Another raid's trash drop can be this raid's trash drop too. Anything
    // else listed in another raid stays there.
    const other = listed.find(where => where.key !== TRASH_KEY) ?? listed[0]
    if (other && (key !== TRASH_KEY || other.key !== TRASH_KEY)) {
      notes.push(
        `${what}: we list ${bossLabel(other.raid, other.key)} in ${other.raid}, ` +
          `the feed says ${bossLabel(raidName, key)} in ${raidName}`
      )
      continue
    }
    const item = details.get(drop.id)
    if (!item) {
      notes.push(`${what}: not on Wowhead, so not added`)
      continue
    }
    if (normalizeCatalogName(item.name) !== normalizeCatalogName(drop.name)) {
      notes.push(`${what}: Wowhead calls it "${item.name}", so not added`)
      continue
    }
    const wowheadKey = item.droppedBy === null ? null : resolveBossKey(raidName, item.droppedBy)
    if (wowheadKey !== null && wowheadKey !== key) {
      notes.push(`${what}: the feed says ${bossLabel(raidName, key)}, Wowhead says ${bossLabel(raidName, wowheadKey)}, so not added`)
      continue
    }
    place(drop.id, item.name, raidName, key)
  }

  // Wowhead alone is enough for an id already known to drop in the raid.
  for (const [raid, ids] of Object.entries(current.unplaced)) {
    for (const id of ids) {
      const item = details.get(id)
      if (placed.has(id) || !item?.droppedBy) continue
      const found = findBoss(item.droppedBy)
      if (found && (raid === UNKNOWN_RAID || found.raid === raid)) place(id, item.name, found.raid, found.key)
      else {
        const where = raid === UNKNOWN_RAID ? '' : ` in ${raid}`
        notes.push(`${item.name} (${id}): Wowhead says "${item.droppedBy}"${where}, which we do not know`)
      }
    }
  }

  // Wowhead naming one of our bosses is enough for a new id too. Without that the
  // item is set aside, which also gets it into a pull request for a person to see.
  for (const id of swept) {
    const item = details.get(id)
    if (!item || placed.has(id)) continue
    const found = item.droppedBy === null ? null : findBoss(item.droppedBy)
    if (found) {
      place(id, item.name, found.raid, found.key)
      continue
    }
    ;(drops.unplaced[UNKNOWN_RAID] ??= []).push(id)
    unknown.push({ id, name: item.name, droppedBy: item.droppedBy })
  }
  return { drops, added, unknown, notes }
}

/** The details of every placed drop, as the items file holds them: once each, though it drops in two raids. */
export function itemsForFile(drops: Drops, details: ReadonlyMap<number, ItemDetails>): RaidLootItem[] {
  return [...new Set(Object.values(drops).flatMap(raid => Object.values(raid).flat()))]
    .sort((a, b) => a - b)
    .map(id => {
      const found = details.get(id)
      if (!found) throw new Error(`Item ${id} is on the drop list but Wowhead has no such item`)
      const { droppedBy: _droppedBy, ...item } = found
      return item
    })
}

/** One line per boss, so a pull request shows each change on its own line. */
export function formatDropsFile({ raids, unplaced }: DropsFile): string {
  const list = (ids: readonly number[]) => `[${ids.join(', ')}]`
  const raidBlocks = Object.entries(raids).map(([raid, bosses]) => {
    const lines = Object.entries(bosses).map(([key, ids]) => `   ${JSON.stringify(key)}: ${list(ids)}`)
    return `  ${JSON.stringify(raid)}: {\n${lines.join(',\n')}\n  }`
  })
  const unplacedLines = Object.entries(unplaced).map(([raid, ids]) => `  ${JSON.stringify(raid)}: ${list(ids)}`)
  return `{\n "raids": {\n${raidBlocks.join(',\n')}\n },\n "unplaced": {\n${unplacedLines.join(',\n')}\n }\n}\n`
}

export function formatSummary(result: TrackResult, before: readonly RaidLootItem[], after: readonly RaidLootItem[]): string {
  const old = new Map(before.map(item => [item.id, item]))
  const changed = after.flatMap(item => {
    const was = old.get(item.id)
    if (!was || JSON.stringify(was) === JSON.stringify(item)) return []
    const level = was.itemLevel === item.itemLevel ? 'details changed' : `item level ${was.itemLevel} to ${item.itemLevel}`
    return [`- ${item.name} (${item.id}): ${level}`]
  })
  const section = (title: string, lines: readonly string[]) =>
    lines.length > 0 ? [`### ${title} (${lines.length})`, '', ...lines, ''] : []
  return [
    ...section('New drops', result.added.map(({ name, id, raid, boss }) => `- ${name} (${id}): ${boss}, ${raid}`)),
    ...section(
      'Seen on Wowhead, boss unknown',
      result.unknown.map(
        ({ name, id, droppedBy }) => `- ${name} (${id}): ${droppedBy ? `Wowhead says "${droppedBy}"` : 'no source names a boss'}`
      )
    ),
    ...(result.unknown.length > 0
      ? [
          'These stay off every page and out of every guild until a source names the boss. To add one now, move its id ' +
            'from "unplaced" to its boss in raid-loot-drops.json. If it is not a raid drop, take it off "unplaced" and ' +
            'add it to NOT_RAID_DROPS in scripts/lib/raid-loot-tracker.ts.',
          '',
        ]
      : []),
    ...section('Updated items', changed),
    ...section('Needs a look, not changed', result.notes.map(note => `- ${note}`)),
  ].join('\n')
}

const pause = (ms: number) => new Promise(done => setTimeout(done, ms))

/**
 * A 404 is an answer (null). A refusal, a server error or no answer is retried
 * as the same client, then reported as an outage; nothing here works around a
 * block.
 */
async function fetchOk(fetchImpl: typeof fetch, url: string, waitMs: number): Promise<Response | null> {
  let reason = ''
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await pause(waitMs * 4 ** (attempt - 1))
    try {
      const response = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      })
      if (response.status === 404) return null
      if (response.status === 200) return response
      reason = `HTTP ${response.status}`
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error)
    }
  }
  throw new SourceOutageError(`${url} did not answer after ${ATTEMPTS} tries: ${reason}`)
}

export async function fetchFeed(fetchImpl: typeof fetch, waitMs = 500): Promise<FeedDrop[]> {
  const response = await fetchOk(fetchImpl, FEED_URL, waitMs)
  if (!response) throw new Error(`${FEED_URL} is gone (404)`)
  return parseFeed(await response.text())
}

/** Ten at a time with a pause between, so one daily run stays light on Wowhead. */
async function eachTooltip(
  fetchImpl: typeof fetch,
  ids: readonly number[],
  waitMs: number,
  read: (id: number, tooltip: WowheadTooltip) => void
): Promise<void> {
  for (let start = 0; start < ids.length; start += BATCH) {
    if (start > 0) await pause(waitMs)
    await Promise.all(
      ids.slice(start, start + BATCH).map(async id => {
        const response = await fetchOk(fetchImpl, TOOLTIP_URL.replace('{id}', String(id)), waitMs)
        if (response) read(id, (await response.json()) as WowheadTooltip)
      })
    )
  }
}

export async function fetchDetails(
  fetchImpl: typeof fetch,
  ids: readonly number[],
  waitMs = 500
): Promise<Map<number, ItemDetails>> {
  const details = new Map<number, ItemDetails>()
  await eachTooltip(fetchImpl, ids, waitMs, (id, tooltip) => details.set(id, parseWowheadItem(id, tooltip)))
  return details
}

/**
 * Of the swept ids, the ones worth a look: every epic, and anything a raid boss
 * of ours drops. The rest is open-world gear and quest items.
 */
export async function fetchSweep(
  fetchImpl: typeof fetch,
  ids: readonly number[],
  waitMs = 500
): Promise<Map<number, ItemDetails>> {
  const found = new Map<number, ItemDetails>()
  await eachTooltip(fetchImpl, ids, waitMs, (id, tooltip) => {
    const item = parseWowheadItem(id, tooltip)
    if (tooltip.quality >= EPIC || (item.droppedBy !== null && findBoss(item.droppedBy))) found.set(id, item)
  })
  return found
}
