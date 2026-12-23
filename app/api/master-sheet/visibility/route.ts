import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { roleHasPermission } from '@/domain/guild/roles'
import { allowedMasterSheetTierIds, type GateExpansion } from '@/domain/loot/master-sheet-gate'
import { assertRead } from '@/utils/supabase/assert-read'
import { IN_FILTER_CHUNK_SIZE, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'
import { splitCandidatesByMembership } from '@/domain/loot/master-sheet-candidates'

type ServiceClient = ReturnType<typeof createServiceRoleClient>

// WR-06 (Phase 4 review): item_ids is raider input, and the chunked reads
// below are a loop of service-role queries, so the array is bounded, every
// element must be a UUID (a stray value answers 400 rather than a 500 from
// Postgres), and the ids are de-duplicated so one id repeated across chunks
// cannot produce repeated ranking rows. The bound leaves room above the
// largest request the sheet makes today: a Forever phase asks for 435 need
// ids and a merged Known phase group for somewhat over 1000 items.
const VISIBILITY_MAX_ITEM_IDS = 2000
// Identical to UUID_PATTERN in lib/loot/guild-award-refs.ts.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// WR-02: a Forever phase can ask for up to 435 need ids, and PostgREST
// carries every .in() id in the request URL, so one call with all of them
// can overrun the URL limit. The chunk size is the one shared constant.
function chunkIds(ids: string[]): string[][] {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += IN_FILTER_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + IN_FILTER_CHUNK_SIZE))
  }
  return chunks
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
async function filterItemsToEarnedPhases(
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

/**
 * POST /api/master-sheet/visibility
 *
 * Returns everything the master sheet needs to render rankings for a set of
 * loot items in one guild, using the service role so RLS edge cases on
 * `loot_submission_items`, `loot_submissions`, or `characters` can't silently
 * drop raiders. Master sheet visibility has broken multiple times because
 * any of those tables can hide rows when a CGM is inactive — the row drops,
 * the master sheet skips the ranking at `if (!character) continue` (or
 * never sees the submission at all), and the raider vanishes from every
 * other raider's view.
 *
 * The caller is verified as an active member of `guild_id` (or the guild
 * creator). All returned rows are server-scoped to that guild + approved
 * submissions, so we can't be tricked into leaking other guilds' data.
 *
 * Candidates are then limited to raiders with an active membership in this
 * guild, decided by `findInvalidCharacterIds`, the same check the bulk
 * award routes and the loot_history trigger use, so the sheet never offers
 * a raider the award will reject (GH #314).
 *
 * The requested items are then gated per phase (GH #202): a raider only gets
 * rankings for a phase whose tiers are `master_sheet_visible` AND for which
 * one of their characters with an active membership in this guild already
 * has an approved submission, so nobody can scout the field before
 * committing their own list, and an alt that left the guild no longer
 * unlocks a phase (GH #326). A phase set to hide its rankings until the
 * submission deadline answers nothing before that moment (GH #626). Officers (`manage_loot`) and holders of
 * `view_master_sheet` bypass the gate. This is enforced here rather than
 * relying on the page's checks alone — the client gate is a UX affordance,
 * not a boundary.
 *
 * Body: { guild_id: string, item_ids: string[] }
 */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { guild_id, item_ids } = body
    if (typeof guild_id !== 'string' || !Array.isArray(item_ids)) {
      return NextResponse.json({ error: 'guild_id and item_ids[] are required' }, { status: 400 })
    }
    if (item_ids.length > VISIBILITY_MAX_ITEM_IDS) {
      return NextResponse.json({ error: `item_ids holds more than ${VISIBILITY_MAX_ITEM_IDS} ids` }, { status: 400 })
    }
    if (!item_ids.every((id: unknown) => typeof id === 'string' && UUID_PATTERN.test(id))) {
      return NextResponse.json({ error: 'item_ids must hold item ids only' }, { status: 400 })
    }
    const itemIds: string[] = [...new Set(item_ids as string[])]

    const serviceSupabase = createServiceRoleClient()

    // Membership gate: caller must have an active CGM in this guild, or be
    // the guild creator. This is the baseline "you belong here" check; the
    // per-phase gate below decides what they may actually see.
    const { data: userCharacters } = await serviceSupabase
      .from('characters')
      .select('id')
      .eq('user_id', user.id)
    const callerCharacterIds = (userCharacters || []).map((c: { id: string }) => c.id)

    let isMember = false
    let callerRoles: string[] = []
    if (callerCharacterIds.length > 0) {
      const { data: callerMemberships } = await serviceSupabase
        .from('character_guild_memberships')
        .select('role')
        .eq('guild_id', guild_id)
        .eq('is_active', true)
        .in('character_id', callerCharacterIds)
      isMember = (callerMemberships || []).length > 0
      callerRoles = [
        ...new Set(
          (callerMemberships || [])
            .map((m: { role: string | null }) => m.role)
            .filter((r: string | null): r is string => !!r),
        ),
      ]
    }
    let isGuildCreator = false
    {
      const { data: guild } = await serviceSupabase
        .from('guilds')
        .select('created_by')
        .eq('id', guild_id)
        .single()
      isGuildCreator = guild?.created_by === user.id
      if (isGuildCreator) isMember = true
    }
    if (!isMember) {
      return NextResponse.json({ error: 'Not a member of this guild' }, { status: 403 })
    }

    if (itemIds.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    // Per-phase gate (GH #202). Officers and view_master_sheet holders see
    // everything; the guild creator is treated as an owner. Everyone else is
    // restricted to phases they've already committed a list to.
    let bypassPhaseGate = isGuildCreator
    if (!bypassPhaseGate && callerRoles.length > 0) {
      const rolesResult = await serviceSupabase
        .from('guild_roles')
        .select('name, position, permissions')
        .eq('guild_id', guild_id)
        .in('name', callerRoles)
      assertRead(rolesResult)
      const roleRows = rolesResult.data

      bypassPhaseGate = (roleRows || []).some((r: { position: number | null; permissions: string[] | null }) => {
        // Guilds that never seeded guild_roles fall back to the default
        // positions, mirroring the phase-groups route.
        const position = r.position ?? 0
        const permissions = r.permissions || []
        return (
          roleHasPermission(position, permissions, 'manage_loot') ||
          roleHasPermission(position, permissions, 'view_master_sheet')
        )
      })

      // No guild_roles row matched (unseeded guild): fall back to role names.
      if (!bypassPhaseGate && (roleRows || []).length === 0) {
        bypassPhaseGate = callerRoles.some(r => r === 'Guild Master' || r === 'Officer')
      }
    }

    let allowedItemIds: string[] = itemIds
    if (!bypassPhaseGate) {
      allowedItemIds = await filterItemsToEarnedPhases(
        serviceSupabase,
        guild_id,
        itemIds,
        callerCharacterIds,
      )
      if (allowedItemIds.length === 0) {
        return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
      }
    }

    // 1. Fetch all rankings for these items. Bypasses RLS on loot_submission_items.
    //
    // Supabase enforces a server-side 1000-row cap by default — `.limit(10000)`
    // doesn't override it. A populated guild has well over 1000 rankings for
    // a single phase, and the silently-truncated rows used to drop raiders
    // off the master sheet at random (whichever submissions had rankings in
    // the tail end of the result). selectAllPagesOrThrow pages explicitly via
    // .range() until exhausted. `.order('id')` is REQUIRED — without it,
    // successive .range() calls can skip rows and/or duplicate them because
    // Postgres has no deterministic order to apply OFFSET/LIMIT against.
    //
    // WR-02: the ids go in chunks of IN_FILTER_CHUNK_SIZE so a Forever phase's
    // need ids never overrun the URL, and a rejected page throws into the
    // catch below (500) instead of passing for "nobody ranked this". Chunks
    // keep input order; the master sheet keys rankings by submission and item,
    // so the order across chunks is not observable.
    const rankings: { rank: number; slot: number; submission_id: string; loot_item_id: string }[] = []
    for (const chunk of chunkIds(allowedItemIds)) {
      const rows = await selectAllPagesOrThrow<{ rank: number; slot: number; submission_id: string; loot_item_id: string }>(
        'master sheet rankings',
        (start, end) =>
          serviceSupabase
            .from('loot_submission_items')
            .select('rank, slot, submission_id, loot_item_id')
            .in('loot_item_id', chunk)
            .is('removed_at', null)
            .order('id', { ascending: true })
            .range(start, end),
      )
      rankings.push(...rows)
    }

    if (rankings.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    // 2. Resolve those submission_ids to approved submissions in this guild.
    const submissionIds = [...new Set(rankings.map((r: { submission_id: string }) => r.submission_id))]
    const submissionsResult = await serviceSupabase
      .from('loot_submissions')
      .select('id, status, character_id')
      .in('id', submissionIds)
      .eq('guild_id', guild_id)
      .eq('status', 'approved')
    assertRead(submissionsResult)
    const submissions = submissionsResult.data

    if (!submissions || submissions.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    // 3. Filter rankings down to only those whose submission is approved + in
    // this guild — protects against the client passing item_ids that match
    // submissions in another guild.
    const approvedSubIds = new Set(submissions.map((s: { id: string }) => s.id))
    const visibleRankings = rankings.filter((r: { submission_id: string }) => approvedSubIds.has(r.submission_id))

    const candidateCharacterIds = [
      ...new Set(
        submissions
          .map((s: { character_id: string | null }) => s.character_id)
          .filter((id: string | null): id is string => id !== null),
      ),
    ]

    if (candidateCharacterIds.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    // Leave out raiders who no longer have an active membership in this
    // guild, using the same definition the award routes and the
    // loot_history trigger use, so the sheet never offers a candidate the
    // award will reject (GH #314). Errors are not caught here; they fall
    // through to the route's own catch, which returns a 500 rather than
    // silently showing an unfiltered or empty list.
    const inactiveCharacterIds = await findInvalidCharacterIds(serviceSupabase, guild_id, candidateCharacterIds)
    const {
      submissions: activeSubmissions,
      rankings: activeRankings,
      characterIds,
      departedCharacterIds,
    } = splitCandidatesByMembership({
      submissions,
      rankings: visibleRankings,
      inactiveCharacterIds,
    })

    if (departedCharacterIds.length > 0) {
      console.warn(
        '[master-sheet/visibility] left out approved lists whose raider is not an active member (GH #314)',
        { guild_id, departed: departedCharacterIds.length },
      )
    }

    if (characterIds.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    const [charactersResult, membershipsResult] = await Promise.all([
      serviceSupabase
        .from('characters')
        .select(`
          id,
          name,
          user_id,
          spec_id,
          class:wow_classes(name, color_hex),
          spec:class_specs(id, name)
        `)
        .in('id', characterIds),
      serviceSupabase
        .from('character_guild_memberships')
        .select('character_id, role, membership_status, is_active, guild_id')
        .eq('guild_id', guild_id)
        .in('character_id', characterIds),
    ])
    assertRead(charactersResult)
    assertRead(membershipsResult)

    return NextResponse.json({
      rankings: activeRankings,
      submissions: activeSubmissions,
      characters: charactersResult.data || [],
      memberships: membershipsResult.data || [],
    })
  } catch (error) {
    console.error('Error in POST /api/master-sheet/visibility:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
