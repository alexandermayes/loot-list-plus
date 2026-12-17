/**
 * List mode: whether a raid tier's loot list is made of named items ('known')
 * or of generic needs ('discovery').
 *
 * Discovery to Known clears the raiders' needs, so it runs in one database
 * transaction, switch_raid_tiers_to_items (migration 20261217120100), which
 * also decides whether the raids have items to rank. A raider gets one list per
 * phase group, and the list shows needs only while every raid of the group is
 * in Discovery, so the raids of a group switch together.
 *
 * Known to Discovery is decided here. The D-17 rule: only tiers of the Forever
 * expansion may enter Discovery. The database repeats it in
 * enforce_raid_tier_list_mode_rules, so lifting D-17 means editing
 * canSwitchToDiscovery and replacing that function in a migration together. A
 * tier also stays in Known while raiders rank its items, because the Discovery
 * picker never shows an item row. Counts come from the server; anything that is
 * not exactly the integer 0 blocks the switch, so a malformed count can never
 * open it.
 *
 * Pure and client-safe: no database, no server imports.
 */
import { resolvePhaseGroups } from '@/domain/expansion/phase-groups'
import { FOREVER_EXPANSION_NAME } from '@/domain/expansion/game'

export type ListMode = 'known' | 'discovery'

export const LIST_MODES: readonly ListMode[] = ['known', 'discovery']

export function isListMode(value: unknown): value is ListMode {
  return value === 'known' || value === 'discovery'
}

export const DISCOVERY_FOREVER_ONLY_REASON = 'Discovery mode is only available for WoW Forever raids.'

// DRAFT copy, waiting for the owner's sign-off.
export const DISCOVERY_ITEMS_RANKED_REASON =
  'This raid stays in Known mode because raiders have already ranked items in it.'

// DRAFT copy. Raiders read this on their loot list, under "Officer Notes".
export const ITEM_LIST_NOTE =
  'Your guild now ranks raid items instead of gear needs, so your old picks were cleared. Add the items you want in order, or paste your BiS list, then submit it.'

// DRAFT copy.
export function noItemsToRankReason(raidName: string): string {
  return `${raidName} has no items to rank yet, so it stays in Discovery mode.`
}

export type SwitchDecision = { allowed: true } | { allowed: false; reason: string }

export function canSwitchToDiscovery(input: {
  expansionName: string | null | undefined
  rankedItemCount: number
}): SwitchDecision {
  if (input.expansionName !== FOREVER_EXPANSION_NAME) {
    return { allowed: false, reason: DISCOVERY_FOREVER_ONLY_REASON }
  }
  if (input.rankedItemCount !== 0) return { allowed: false, reason: DISCOVERY_ITEMS_RANKED_REASON }
  return { allowed: true }
}

/**
 * The Discovery raids that move to ranked items together with `tierId`: every
 * Discovery raid of its phase group, including raids the guild turned off, so
 * turning one on later does not bring needs back into the list.
 */
export function tiersSwitchingToItems<T extends { id: string; phase: number | null; list_mode: string }>(
  tiers: readonly T[],
  phaseGroups: number[][] | null,
  tierId: string,
): T[] {
  const tier = tiers.find(t => t.id === tierId)
  if (!tier) return []
  const phases = [...new Set(tiers.map(t => t.phase).filter((p): p is number => p !== null))]
  const group = resolvePhaseGroups(phaseGroups, phases).find(g => tier.phase !== null && g.phases.includes(tier.phase))
  return tiers.filter(
    t =>
      t.list_mode === 'discovery' &&
      (t.id === tierId || (t.phase !== null && group !== undefined && group.phases.includes(t.phase))),
  )
}
