/**
 * One-time fix: Forever recipes stored as the gear they make.
 *
 * Until audit finding 65 every Forever guild got its 8 recipe drops with the slot
 * and type of the crafted item ("Plans: Ironwood Blade" as a one-handed sword), so
 * raiders only saw recipes for gear their class can use. New guilds get them right;
 * the sync only inserts, so guilds that already hold the rows need this once.
 *
 * Changes item_slot, armor_type and weapon_type on those rows and nothing else. A
 * row that does not hold the exact wrong values is left alone, so a second run
 * changes nothing. Ranks, awards and credit point at the row's id and stay.
 *
 * SAFE BY DEFAULT: dry-run unless you pass --apply.
 *
 *   npx tsx scripts/fix-forever-recipe-slots.ts
 *   npx tsx scripts/fix-forever-recipe-slots.ts --apply
 *
 * Prints item names and counts only. Needs .env.local.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FOREVER_EXPANSION_NAME } from '@/domain/expansion/game'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { mainCheckoutRoot } from './lib/main-checkout'

/** Wowhead id, then the slot, armor type and weapon type it was stored with. */
const WRONG: ReadonlyMap<number, readonly [string, string | null, string | null]> = new Map([
  [12717, ['Head', 'Plate', null]], // Plans: Lionheart Helm
  [279298, ['Totem', null, null]], // Formula: Totem of Urgency
  [279301, ['Waist', 'Leather', null]], // Pattern: Elderwild Waistcord
  [279308, ['One-Hand', null, 'One-Handed Sword']], // Plans: Ironwood Blade
  [279310, ['One-Hand', null, 'One-Handed Mace']], // Plans: Greenhammer
  [279311, ['Off Hand', null, 'Shield']], // Plans: Evergreen Shield
  [279319, ['Back', null, null]], // Pattern: Cloak of Earth and Sky
  [279322, ['Ranged', null, 'Gun']], // Schematic: Hyper Deluxe Sniper Rifle Mk XVII
])
const RECIPE = { item_slot: 'Recipe', armor_type: null, weapon_type: null }

interface RecipeRow {
  id: string
  name: string
  wowhead_id: number | null
  item_slot: string | null
  armor_type: string | null
  weapon_type: string | null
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

  const rows = await selectAllPagesOrThrow<RecipeRow>('Forever recipes', (start, end) =>
    db
      .from('loot_items')
      .select('id, name, wowhead_id, item_slot, armor_type, weapon_type, tier:raid_tiers!inner(expansion_id, expansion:expansions!inner(name))')
      .eq('kind', 'item')
      .eq('tier.expansion.name', FOREVER_EXPANSION_NAME)
      .in('wowhead_id', [...WRONG.keys()])
      .order('id', { ascending: true })
      .range(start, end)
  )
  const wrong = rows.filter(row => {
    const was = WRONG.get(row.wowhead_id ?? 0)
    return was && row.item_slot === was[0] && row.armor_type === was[1] && row.weapon_type === was[2]
  })
  const right = rows.filter(row => row.item_slot === RECIPE.item_slot)
  const other = rows.filter(row => !wrong.includes(row) && !right.includes(row))

  let changed = 0
  if (apply && wrong.length > 0) {
    const { data, error } = await db
      .from('loot_items')
      .update(RECIPE)
      .in('id', wrong.map(row => row.id))
      .neq('item_slot', RECIPE.item_slot)
      .select('id')
    if (error) throw new Error(error.message)
    changed = data.length
  }

  console.log(apply ? `APPLIED: ${changed} rows changed` : 'DRY RUN: nothing was written (pass --apply to change the rows)')
  for (const [id, was] of WRONG) {
    const held = wrong.filter(row => row.wowhead_id === id)
    if (held.length > 0) console.log(`  ${held[0].name}: ${was.filter(Boolean).join(', ')} to Recipe, ${held.length} rows`)
  }
  const guilds = (list: RecipeRow[]) => new Set(list.map(row => row.tier.expansion_id)).size
  console.log(`Stored wrong: ${wrong.length} rows in ${guilds(wrong)} guilds. Already right: ${right.length}. Left alone, changed by hand: ${other.length}.`)
  if (apply && changed !== wrong.length) process.exitCode = 1
}

main().catch(error => {
  console.error(`Recipe fix failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
