import { roleHasPermission } from '@/domain/guild/roles'
import { allowedMasterSheetTierIds, type GateExpansion } from '@/domain/loot/master-sheet-gate'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'
import { assertRead } from '@/utils/supabase/assert-read'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import type { createServiceRoleClient } from '@/utils/supabase/service-role'

// Who may see other raiders' rankings, for every route that answers with them.
// Those routes read with the service role, which no database policy stops, so
// each must apply this gate itself.

type ServiceClient = ReturnType<typeof createServiceRoleClient>

export interface MasterSheetAccess {
  /** An active member of the guild, or the guild's creator. */
  isMember: boolean
  /** Skips the per-phase gate: the creator, officers, and Manage loot or View master sheet. */
  seesAllRankings: boolean
  /** Every character of the caller, in any guild. */
  characterIds: string[]
}

/** What the caller may see in one guild. Decides nothing per phase: see filterItemsToEarnedPhases. */
export async function readMasterSheetAccess(
  supabase: ServiceClient,
  userId: string,
  guildId: string,
): Promise<MasterSheetAccess> {
  const { data: userCharacters } = await supabase
    .from('characters')
    .select('id')
    .eq('user_id', userId)
  const characterIds = (userCharacters || []).map((c: { id: string }) => c.id)

  let isActiveMember = false
  let roles: string[] = []
  if (characterIds.length > 0) {
    const { data: memberships } = await supabase
      .from('character_guild_memberships')
      .select('role')
      .eq('guild_id', guildId)
      .eq('is_active', true)
      .in('character_id', characterIds)
    isActiveMember = (memberships || []).length > 0
    roles = [
      ...new Set(
        (memberships || [])
          .map((m: { role: string | null }) => m.role)
          .filter((r: string | null): r is string => !!r),
      ),
    ]
  }

  const { data: guild } = await supabase
    .from('guilds')
    .select('created_by')
    .eq('id', guildId)
    .single()
  if (guild?.created_by === userId) return { isMember: true, seesAllRankings: true, characterIds }
  if (roles.length === 0) return { isMember: isActiveMember, seesAllRankings: false, characterIds }

  const rolesResult = await supabase
    .from('guild_roles')
    .select('name, position, permissions')
    .eq('guild_id', guildId)
    .in('name', roles)
  assertRead(rolesResult)
  const roleRows: { position: number | null; permissions: string[] | null }[] = rolesResult.data || []

  // Guilds that never seeded guild_roles fall back to the default role names,
  // mirroring the phase-groups route.
  const seesAllRankings = roleRows.length === 0
    ? roles.some(r => r === 'Guild Master' || r === 'Officer')
    : roleRows.some(({ position, permissions }) =>
        roleHasPermission(position ?? 0, permissions || [], 'manage_loot') ||
        roleHasPermission(position ?? 0, permissions || [], 'view_master_sheet'),
      )
  return { isMember: isActiveMember, seesAllRankings, characterIds }
}

/**
 * Narrow `itemIds` to those whose raid tier is in a phase the caller has
 * earned: the tier must be `master_sheet_visible`, the phase must not be
 * hidden until a deadline that is still ahead (GH #626), and one of the caller's
 * characters with an active membership in this guild must already have an
 * approved submission for that phase (or any phase merged into the same
 * group). A character that has left the guild does not count, using the
 * same check the award routes use (findInvalidCharacterIds). See GH #202
 * and GH #326.
 */
export async function filterItemsToEarnedPhases(
  supabase: ServiceClient,
  guildId: string,
  itemIds: string[],
  callerCharacterIds: string[],
): Promise<string[]> {
  if (callerCharacterIds.length === 0) return []

  const inactiveCallerCharacterIds = await findInvalidCharacterIds(supabase, guildId, callerCharacterIds)
  const activeCallerCharacterIds = callerCharacterIds.filter(
    id => !inactiveCallerCharacterIds.includes(id),
  )
  if (activeCallerCharacterIds.length === 0) return []

  // Chunked and paginated: a merged phase can request more than 1000 items,
  // and the silent 1000-row cap would drop the tail from the allowed set, so
  // items would vanish from the master sheet rather than be denied. A failed
  // page throws into the route's catch (500) instead of reading as "no items"
  // (WR-02).
  const items: { id: string; raid_tier_id: string | null }[] = []
  for (const chunk of chunkIds(itemIds)) {
    const rows = await selectAllPagesOrThrow<{ id: string; raid_tier_id: string | null }>(
      'master sheet items',
      (start, end) =>
        supabase
          .from('loot_items')
          .select('id, raid_tier_id')
          .in('id', chunk)
          .order('id', { ascending: true })
          .range(start, end),
    )
    items.push(...rows)
  }
  if (items.length === 0) return []

  const tierIds = [
    ...new Set(
      items
        .map((i: { raid_tier_id: string | null }) => i.raid_tier_id)
        .filter((id: string | null): id is string => id !== null),
    ),
  ]
  if (tierIds.length === 0) return []

  const tiersResult = await supabase
    .from('raid_tiers')
    .select('id, phase, master_sheet_visible, expansion_id')
    .in('id', tierIds)
  assertRead(tiersResult)
  const tiers = tiersResult.data
  if (!tiers || tiers.length === 0) return []

  // Phase groups are per-expansion; the requested tiers can in principle span
  // more than one, so resolve each expansion's groups separately.
  const expansionIds = [
    ...new Set(
      tiers
        .map((t: { expansion_id: string | null }) => t.expansion_id)
        .filter((id: string | null): id is string => id !== null),
    ),
  ]

  const gateResults = await Promise.all([
    supabase.from('expansions').select('id, phase_groups, phase_deadlines, deadline_hidden_phases').in('id', expansionIds),
    supabase
      .from('loot_submissions')
      .select('phase, expansion_id')
      .eq('guild_id', guildId)
      .eq('status', 'approved')
      .in('character_id', activeCallerCharacterIds),
    // Every phase in these expansions, not just the requested tiers' phases:
    // resolvePhaseGroups() drops group members that aren't in the list it's
    // given, which would silently split a merged group and deny a raider whose
    // approved list sits on the group's canonical phase.
    supabase.from('raid_tiers').select('phase, expansion_id').in('expansion_id', expansionIds),
  ])
  for (const result of gateResults) assertRead(result)
  const [{ data: expansions }, { data: approvedSubs }, { data: allTiers }] = gateResults

  // expansion_id -> phases the caller has an approved list for
  const approvedByExpansion = new Map<string, number[]>()
  for (const sub of approvedSubs || []) {
    if (sub.expansion_id == null || sub.phase == null) continue
    if (!approvedByExpansion.has(sub.expansion_id)) approvedByExpansion.set(sub.expansion_id, [])
    approvedByExpansion.get(sub.expansion_id)!.push(sub.phase)
  }

  const expansionById = new Map<string, { phase_groups: unknown; phase_deadlines: unknown; deadline_hidden_phases: number[] | null }>(
    (expansions || []).map((e: { id: string; phase_groups: unknown; phase_deadlines: unknown; deadline_hidden_phases: number[] | null }) => [e.id, e]),
  )
  const gateExpansions: GateExpansion[] = expansionIds.map(expansionId => ({
    id: expansionId,
    phaseGroups: (expansionById.get(expansionId)?.phase_groups as number[][] | null | undefined) || null,
    phaseDeadlines: expansionById.get(expansionId)?.phase_deadlines ?? null,
    deadlineHiddenPhases: expansionById.get(expansionId)?.deadline_hidden_phases ?? null,
    availablePhases: [
      ...new Set(
        (allTiers || [])
          .filter((t: { expansion_id: string | null }) => t.expansion_id === expansionId)
          .map((t: { phase: number | null }) => t.phase)
          .filter((p: number | null): p is number => p != null),
      ),
    ],
    approvedPhases: approvedByExpansion.get(expansionId) || [],
  }))

  const allowedTierIds = allowedMasterSheetTierIds(tiers, gateExpansions)
  if (allowedTierIds.size === 0) return []
  return items
    .filter((i: { raid_tier_id: string | null }) => i.raid_tier_id !== null && allowedTierIds.has(i.raid_tier_id))
    .map((i: { id: string }) => i.id)
}
