import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { assertRead } from '@/utils/supabase/assert-read'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'
import { filterItemsToEarnedPhases, readMasterSheetAccess } from '@/lib/loot/master-sheet-access'
import { splitCandidatesByMembership } from '@/domain/loot/master-sheet-candidates'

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
    const access = await readMasterSheetAccess(serviceSupabase, user.id, guild_id)
    if (!access.isMember) {
      return NextResponse.json({ error: 'Not a member of this guild' }, { status: 403 })
    }

    if (itemIds.length === 0) {
      return NextResponse.json({ rankings: [], submissions: [], characters: [], memberships: [] })
    }

    // Per-phase gate (GH #202). Officers and view_master_sheet holders see
    // everything; the guild creator is treated as an owner. Everyone else is
    // restricted to phases they've already committed a list to.
    let allowedItemIds: string[] = itemIds
    if (!access.seesAllRankings) {
      allowedItemIds = await filterItemsToEarnedPhases(
        serviceSupabase,
        guild_id,
        itemIds,
        access.characterIds,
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
