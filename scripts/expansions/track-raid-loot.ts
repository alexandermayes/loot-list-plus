/**
 * Updates the Forever drop list and item details:
 *   data/expansions/forever/reference/raid-loot-drops.json
 *   data/expansions/forever/reference/raid-loot-items.json
 *
 *   npm run loot:forever                 # check the sources, then refresh details
 *   npm run loot:forever -- --no-feed    # after a hand edit: refresh details only
 *
 * The daily Track raid loot workflow runs it and opens a pull request. The
 * rules are in scripts/lib/raid-loot-tracker.ts. Run `npm run icons:fetch` and
 * `npm run classes:gen` after it, as the workflow does, for any new item.
 *
 * Files are written only when a drop or a detail changed, so the date alone
 * never makes a change. With --summary <file> it also writes what changed as
 * Markdown. When GITHUB_OUTPUT is set it appends changed and outage lines. A
 * site that does not answer is an outage: nothing is written and the exit code
 * is 0. Anything else unexpected exits 1.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { RaidLootItem } from '@/data/expansions/forever/raid-loot'
import {
  SourceOutageError,
  TOOLTIP_URL,
  fetchDetails,
  fetchFeed,
  fetchSweep,
  formatDropsFile,
  formatSummary,
  idsToRead,
  idsToSweep,
  itemsForFile,
  trackDrops,
  type DropsFile,
  type ItemDetails,
} from '../lib/raid-loot-tracker'

const REFERENCE = resolve(process.cwd(), 'data/expansions/forever/reference')
const DROPS_PATH = resolve(REFERENCE, 'raid-loot-drops.json')
const ITEMS_PATH = resolve(REFERENCE, 'raid-loot-items.json')

function setOutputs(outputs: Record<string, string>): void {
  const target = process.env.GITHUB_OUTPUT
  if (target) appendFileSync(target, Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(''))
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const summaryAt = args.indexOf('--summary')
  const summaryPath = summaryAt === -1 ? null : args[summaryAt + 1]
  const unknown = args.filter((arg, i) => arg !== '--no-feed' && arg !== '--summary' && i !== summaryAt + 1)
  if (unknown.length > 0 || summaryPath === undefined) {
    throw new Error('Usage: npm run loot:forever [-- --no-feed] [--summary <file>]')
  }

  const current = JSON.parse(readFileSync(DROPS_PATH, 'utf8')) as DropsFile
  const before = (JSON.parse(readFileSync(ITEMS_PATH, 'utf8')) as { items: RaidLootItem[] }).items

  const refreshOnly = args.includes('--no-feed')
  const feed = refreshOnly ? [] : await fetchFeed(fetch)
  const listed = await fetchDetails(fetch, idsToRead(current, feed))
  const swept = refreshOnly ? new Map<number, ItemDetails>() : await fetchSweep(fetch, idsToSweep(current, feed))
  const details = new Map([...listed, ...swept])
  const result = trackDrops(current, feed, details, [...swept.keys()].sort((a, b) => a - b))
  const after = itemsForFile(result.drops.raids, details)

  const dropsText = formatDropsFile(result.drops)
  const changed =
    dropsText !== formatDropsFile(current) || JSON.stringify(after) !== JSON.stringify(before)
  if (changed) {
    writeFileSync(DROPS_PATH, dropsText)
    const items = { source: TOOLTIP_URL, fetchedAt: new Date().toISOString(), items: after }
    writeFileSync(ITEMS_PATH, `${JSON.stringify(items, null, 1)}\n`)
  }

  const summary = formatSummary(result, before, after)
  if (summaryPath) writeFileSync(summaryPath, summary)
  console.log(summary || 'Nothing new.')
  console.log(changed ? `Wrote ${after.length} items` : 'No change; files left alone')
  setOutputs({ changed: String(changed), outage: 'false' })
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof SourceOutageError) {
    console.log(`::notice::Raid loot not checked: ${message}`)
    setOutputs({ changed: 'false', outage: 'true' })
    return
  }
  console.error(`::error::${message}`)
  process.exitCode = 1
})
