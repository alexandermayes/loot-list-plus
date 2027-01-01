/**
 * One-time fix: Legplates of Predatory Instinct listed under the wrong boss.
 *
 * Until 2026-12-31 the drop list had it under Tracker Stillwind, so every Forever
 * guild got it there. It drops from Council of Thorns (see raid-loot.ts). New guilds
 * get it right; the sync only inserts, so guilds that already hold the row need this
 * once.
 *
 * Changes boss_name on that row and nothing else. A row under any other boss is left
 * alone, so a second run changes nothing. Ranks, awards and credit point at the row's
 * id and stay.
 *
 * SAFE BY DEFAULT: dry-run unless you pass --apply.
 *
 *   npx tsx scripts/fix-forever-legplates-boss.ts
 *   npx tsx scripts/fix-forever-legplates-boss.ts --apply
 *
 * Prints counts only. Needs .env.local.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FOREVER_EXPANSION_NAME } from '@/domain/expansion/game'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { mainCheckoutRoot } from './lib/main-checkout'

const LEGPLATES = 278411
const WRONG = 'Tracker Stillwind'
const RIGHT = 'Council of Thorns'

interface LegplatesRow {
  id: string
  boss_name: string | null
  tier: { expansion_id: string | null }
}

function loadEnvLocal(): void {
  const here = resolve(process.cwd(), '.env.local')
  const path = existsSync(here) ? here : resolve(mainCheckoutRoot(process.cwd()), '.env.local')
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const [key, ...rest] = line.split('=')
    if (key && rest.length) process.env[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '')
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.some(arg => arg !== '--apply')) throw new Error('The only flag is --apply')
  const apply = args.includes('--apply')
  loadEnvLocal()
  const db = createTypedServiceRoleClient()

  const rows = await selectAllPagesOrThrow<LegplatesRow>('Forever legplates', (start, end) =>
    db
      .from('loot_items')
      .select('id, boss_name, tier:raid_tiers!inner(expansion_id, expansion:expansions!inner(name))')
      .eq('kind', 'item')
      .eq('tier.expansion.name', FOREVER_EXPANSION_NAME)
      .eq('wowhead_id', LEGPLATES)
      .order('id', { ascending: true })
      .range(start, end)
  )
  const wrong = rows.filter(row => row.boss_name === WRONG)
  const right = rows.filter(row => row.boss_name === RIGHT)

  let changed = 0
  if (apply && wrong.length > 0) {
    const { data, error } = await db
      .from('loot_items')
      .update({ boss_name: RIGHT })
      .in('id', wrong.map(row => row.id))
      .eq('boss_name', WRONG)
      .select('id')
    if (error) throw new Error(error.message)
    changed = data.length
  }

  console.log(apply ? `APPLIED: ${changed} rows changed` : 'DRY RUN: nothing was written (pass --apply to change the rows)')
  const guilds = (list: LegplatesRow[]) => new Set(list.map(row => row.tier.expansion_id)).size
  console.log(
    `Under ${WRONG}: ${wrong.length} rows in ${guilds(wrong)} guilds. ` +
      `Already under ${RIGHT}: ${right.length}. Left alone, under another boss: ${rows.length - wrong.length - right.length}.`
  )
  if (apply && changed !== wrong.length) process.exitCode = 1
}

main().catch(error => {
  console.error(`Legplates fix failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
