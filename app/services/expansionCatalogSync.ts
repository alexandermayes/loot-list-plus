/**
 * Forever catalog sync: seeds a Forever guild's raid tiers, their need rows and
 * their known drops from the manifest, the need taxonomy and the drop list.
 *
 * Inserts tiers, need rows and items, and never updates, deletes, renames or
 * upserts a row. A tier that already matches a manifest raid keeps every column,
 * so officer-set list_mode, is_guild_active, master_sheet_visible, is_active and
 * submission_deadline stay exactly as they were (EXPN-05, D-09, D-10). A tier
 * that matches nothing (an officer-created raid) and a duplicate of a manifest
 * tier are both left alone.
 *
 * New tiers start on ranked items ('known'). The owner decided this on
 * 2026-12-19 and it replaces D-01 (start in Discovery) and D-05 (switch Known
 * tiers to Discovery): the raids are open and their drops are known, and a
 * switch here would undo the choice. The one exception is in planCatalogSync: a
 * raid that joins a phase the guild runs on gear needs starts there too.
 *
 * The database refuses a need row in a tier that is not 'discovery', so tiers
 * are always inserted before their need rows (D-17). Items go into every
 * manifest tier, Known or Discovery, so a guild can record a real drop either way.
 *
 * Matching is by normalizeCatalogName on the raid name or a previousNames
 * alias, so a curly apostrophe or a case change never creates a second tier.
 *
 * Forever only (D-08 to D-11): the legacy catalogs keep their own seeding loop.
 * syncExpansionCatalog throws before touching the client for any other name.
 *
 * Idempotency is read-then-insert. raid_tiers has no unique index on
 * (expansion_id, name), and adding one needs a migration, which is out of scope
 * for this phase. Two simultaneous syncs for one expansion could both insert;
 * the new-guild path runs once inside guild creation and the admin script is a
 * single owner-run process that ends with a duplicate-name check.
 *
 * This lives beside the seeder, not inside it, so the admin script can import it
 * without loading the five legacy catalogs. opens_on is never read here (D-06).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { getRaidPhase } from '@/data/expansion-phases'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import { findManifestRaid } from '@/data/expansions/forever/lookup'
import type { ManifestRaid } from '@/domain/expansion/manifest-schema'
import { readItemIdsByTier, planItemRows, seedItemRows } from '@/app/services/forever-item-seeder'
import { readNeedKeysByTier, seedNeedRows } from '@/app/services/need-row-seeder'
import type { ListMode } from '@/domain/loot/list-mode'

export interface ForeverTierInsert {
  expansion_id: string
  name: string
  is_active: boolean
  is_guild_active: boolean
  master_sheet_visible: boolean
  phase: number
  sort_order: number
  list_mode: ListMode
}

export interface CatalogSyncResult {
  expansionId: string
  matched: Array<{ name: string; tierId: string; via: 'name' | 'alias' }>
  inserted: ForeverTierInsert[]
  /** Need rows written; the count that would be written in a dry run. */
  needRowsInserted: number
  /** Known drops written; the count that would be written in a dry run. */
  itemRowsInserted: number
  dryRun: boolean
}

interface ExistingTier {
  id: string
  name: string
  phase: number | null
  list_mode: string
}

/**
 * Pure planning step: which manifest raids are already present and which rows
 * must be inserted. The first existing tier to resolve to a raid index claims
 * it; later duplicates and unmatched tiers are ignored, never cleaned up.
 *
 * A raider's list shows gear needs only while every raid of the phase uses them,
 * so a ranked raid added to such a phase would hide the needs they already
 * picked. That raid starts on gear needs; every other new raid is ranked.
 */
export function planCatalogSync({
  expansionId,
  existingTiers,
  raids = FOREVER_MANIFEST.raids,
  slug = FOREVER_MANIFEST.slug,
}: {
  expansionId: string
  existingTiers: readonly ExistingTier[]
  raids?: readonly ManifestRaid[]
  slug?: string
}): { matched: CatalogSyncResult['matched']; inserted: ForeverTierInsert[] } {
  const claimed = new Set<number>()
  const matched: CatalogSyncResult['matched'] = []

  for (const tier of existingTiers) {
    const match = findManifestRaid(tier.name, raids)
    if (!match || claimed.has(match.index)) continue
    claimed.add(match.index)
    matched.push({ name: tier.name, tierId: tier.id, via: match.via })
  }

  const inserted: ForeverTierInsert[] = []
  raids.forEach((raid, index) => {
    if (claimed.has(index)) return

    const phase = getRaidPhase(slug, raid.name)
    if (phase === null) {
      // GH #279 class: a NULL-phase tier is invisible, so refuse to write one.
      throw new Error(`Forever raid "${raid.name}" has no phase in EXPANSION_PHASES.${slug}`)
    }
    const inInitialPhase = phase <= 1
    const samePhase = existingTiers.filter(tier => tier.phase === phase)
    const phaseUsesNeeds = samePhase.length > 0 && samePhase.every(tier => tier.list_mode === 'discovery')
    inserted.push({
      expansion_id: expansionId,
      name: raid.name,
      // Mirrors the legacy index === 0 rule: the first raid is the current one.
      is_active: index === 0,
      is_guild_active: inInitialPhase,
      master_sheet_visible: inInitialPhase,
      phase,
      sort_order: index + 1,
      list_mode: phaseUsesNeeds ? 'discovery' : 'known',
    })
  })

  return { matched, inserted }
}

/**
 * Inserts the manifest raid tiers a Forever expansion is missing, in one bulk
 * insert (one PostgREST statement, all or nothing per guild), then seeds known
 * drops for every manifest tier and need rows for the ones on gear needs. With
 * dryRun the result lists what would be written and nothing is written.
 */
export async function syncExpansionCatalog(
  supabase: SupabaseClient,
  {
    expansionId,
    expansionName,
    dryRun = false,
  }: { expansionId: string; expansionName: string; dryRun?: boolean }
): Promise<CatalogSyncResult> {
  if (expansionName !== FOREVER_MANIFEST.storedName) {
    throw new Error(`syncExpansionCatalog supports Forever only (got "${expansionName}")`)
  }

  const { data, error } = await supabase
    .from('raid_tiers')
    .select('id, name, phase, list_mode')
    .eq('expansion_id', expansionId)

  if (error) {
    throw new Error(`Failed to read raid_tiers for expansion ${expansionId}: ${error.message}`)
  }

  const existingTiers = (data ?? []) as ExistingTier[]
  const { matched, inserted } = planCatalogSync({ expansionId, existingTiers })

  // Read before any write so a failed read leaves the expansion untouched. Only
  // the first tier to claim each manifest raid is a candidate: a duplicate or an
  // officer-made tier is never seeded.
  const matchedIds = matched.map(match => match.tierId)
  const keysByTier = await readNeedKeysByTier(supabase, matchedIds)
  const itemIdsByTier = await readItemIdsByTier(supabase, matchedIds)

  // A dry run has no ids for tiers it has not inserted, so placeholders stand in
  // to count the rows.
  let newTiers: Array<Pick<ExistingTier, 'id' | 'name' | 'list_mode'>> = inserted.map(
    ({ name, list_mode }, index) => ({ id: `planned-tier-${index}`, name, list_mode })
  )
  if (!dryRun && inserted.length > 0) {
    const { data: insertedRows, error: insertError } = await supabase
      .from('raid_tiers')
      .insert(inserted)
      .select('id, name, list_mode')
    if (insertError) {
      throw new Error(
        `Failed to insert raid_tiers for expansion ${expansionId}: ${insertError.message}`
      )
    }
    newTiers = (insertedRows ?? []) as typeof newTiers
    if (newTiers.length !== inserted.length) {
      throw new Error(
        `Inserted ${newTiers.length} of ${inserted.length} raid_tiers for expansion ${expansionId}`
      )
    }
  }

  const discoveryIds = [...newTiers, ...existingTiers.filter(tier => matchedIds.includes(tier.id))]
    .filter(tier => tier.list_mode === 'discovery')
    .map(tier => tier.id)
  const seeded = await seedNeedRows(supabase, discoveryIds, {
    dryRun,
    existingKeysByTier: keysByTier,
  })

  const itemTiers = [...matched.map(({ tierId, name }) => ({ id: tierId, name })), ...newTiers].flatMap(
    ({ id, name }) => {
      const match = findManifestRaid(name, FOREVER_MANIFEST.raids)
      return match ? [{ id, raid: FOREVER_MANIFEST.raids[match.index] }] : []
    }
  )
  const itemRowsInserted = dryRun
    ? planItemRows(itemTiers, itemIdsByTier).length
    : await seedItemRows(supabase, itemTiers, itemIdsByTier)

  return {
    expansionId,
    matched,
    inserted,
    needRowsInserted: dryRun ? seeded.planned.length : seeded.inserted,
    itemRowsInserted,
    dryRun,
  }
}
