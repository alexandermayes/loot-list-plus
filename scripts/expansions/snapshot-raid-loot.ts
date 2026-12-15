/**
 * Refreshes data/expansions/forever/reference/raid-loot-items.json: the name,
 * slot, type, item level and class lock of every id in FOREVER_DROPS.
 *
 *   npm run loot:forever
 *
 * Run it by hand after editing FOREVER_DROPS. It also prints every item whose
 * "Dropped by" on Wowhead names someone new for a boss, so a wrong entry is
 * seen before it ships. Nothing is written unless every item was read.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FOREVER_DROPS } from '@/data/expansions/forever/raid-loot'
import { parseWowheadItem, type WowheadTooltip } from '../lib/wowhead-item'

const OUT = resolve(process.cwd(), 'data/expansions/forever/reference/raid-loot-items.json')
const SOURCE = 'https://nether.wowhead.com/forever/tooltip/item/{id}'
const BATCH = 10
const PAUSE_MS = 500

async function readItem(id: number) {
  const response = await fetch(SOURCE.replace('{id}', String(id)), {
    headers: { 'User-Agent': 'LootListPlus raid loot snapshot' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`Item ${id}: Wowhead answered ${response.status}`)
  return parseWowheadItem(id, (await response.json()) as WowheadTooltip)
}

async function main(): Promise<void> {
  const ids = [...new Set(Object.values(FOREVER_DROPS).flatMap(raid => Object.values(raid).flat()))].sort((a, b) => a - b)
  const details = []
  for (let start = 0; start < ids.length; start += BATCH) {
    details.push(...(await Promise.all(ids.slice(start, start + BATCH).map(readItem))))
    await new Promise(done => setTimeout(done, PAUSE_MS))
  }

  const droppedBy = new Map(details.map(item => [item.id, item.droppedBy]))
  for (const [raid, bosses] of Object.entries(FOREVER_DROPS)) {
    for (const [boss, dropIds] of Object.entries(bosses)) {
      const sources = [...new Set(dropIds.map(id => droppedBy.get(id) ?? 'not stated'))]
      console.log(`${raid} / ${boss}: ${dropIds.length} items, Wowhead says ${sources.join(', ')}`)
    }
  }

  const items = details.map(({ droppedBy: _droppedBy, ...item }) => item)
  writeFileSync(OUT, `${JSON.stringify({ source: SOURCE, fetchedAt: new Date().toISOString(), items }, null, 1)}\n`)
  console.log(`Wrote ${items.length} items`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
