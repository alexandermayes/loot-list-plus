import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { verifyPermission } from '@/utils/server-roles'
import type { TablesUpdate } from '@/lib/database.types'
import { logAudit } from '@/utils/audit/log'
import { seedNeedRows } from '@/app/services/need-row-seeder'
import {
  DISCOVERY_FOREVER_ONLY_REASON,
  ITEM_LIST_NOTE,
  canSwitchToDiscovery,
  isListMode,
  noItemsToRankReason,
  tiersSwitchingToItems,
} from '@/domain/loot/list-mode'

// GET - Fetch raid tiers for an expansion
// By default, filters to only show phases <= current_phase (linear unlock)
// Pass includeAllPhases=true to bypass (for admin views)
export async function GET(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const expansionId = searchParams.get('expansion_id')
    const guildId = searchParams.get('guild_id')
    const includeAllPhases = searchParams.get('includeAllPhases') === 'true'

    if (!expansionId || !guildId) {
      return NextResponse.json({ error: 'expansion_id and guild_id are required' }, { status: 400 })
    }

    const supabase = createServiceRoleClient()

    // Get expansion's current_phase and phase_groups for filtering
    let currentPhase = 1 // Default to phase 1 if not set
    let phaseGroups: number[][] | null = null

    const { data: expansion } = await supabase
      .from('expansions')
      .select('current_phase, phase_groups')
      .eq('id', expansionId)
      .single()

    if (expansion?.current_phase != null) {
      currentPhase = expansion.current_phase
    }
    if (expansion?.phase_groups) {
      phaseGroups = expansion.phase_groups as number[][] | null
    }

    // Build query for raid tiers
    // Note: is_guild_active can be null (treated as true/enabled by default) or explicitly true/false
    let query = supabase
      .from('raid_tiers')
      .select('id, name, is_active, is_guild_active, list_mode, sort_order, submission_deadline, phase')
      .eq('expansion_id', expansionId)
      .eq('is_guild_active', true)

    // Filter by current_phase (linear unlock: show phases <= current)
    if (!includeAllPhases) {
      query = query.lte('phase', currentPhase)
    }

    const { data: tiers, error: tiersError } = await query
      .order('phase')
      .order('id')

    if (tiersError) {
      console.error('Error fetching raid tiers:', tiersError)
      return NextResponse.json({ error: 'Failed to fetch raid tiers' }, { status: 500 })
    }

    return NextResponse.json(
      { tiers: tiers || [], current_phase: currentPhase, phase_groups: phaseGroups },
      {
        headers: {
          // Changes when an officer switches the list mode, toggles a tier or
          // advances a phase. The loot list asks for this right after its
          // bootstrap, so a browser cached copy would put the old raids back
          // over the fresh ones. The in-memory SWR cache keeps navigation fast.
          'Cache-Control': 'private, no-cache',
        },
      }
    )
  } catch (error) {
    console.error('Error in GET /api/raid-tiers:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * PATCH /api/raid-tiers
 *
 * Update raid tier properties. Uses service role to bypass RLS
 * after verifying officer permissions and that the tier belongs to the guild.
 *
 * Body: {
 *   guild_id: string,
 *   tier_id: string,
 *   updates: {
 *     is_guild_active?: boolean,
 *     master_sheet_visible?: boolean,
 *     list_mode?: 'known' | 'discovery'
 *   }
 * }
 *
 * list_mode (DISC-01): 'discovery' is Forever-only (D-17), is refused while
 * raiders rank items of the tier, and seeds the tier's need rows. 'known' moves
 * every Discovery tier of the phase group to ranked items and clears the
 * raiders' needs, all in switch_raid_tiers_to_items; it cannot be combined with
 * another field, and the answer adds switched_tier_ids and lists_reset.
 * The expansion page's List mode control (D-15) calls this with list_mode and shows
 * the 400 and 409 reasons as they come back.
 */
export async function PATCH(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { guild_id, tier_id, updates } = body

    if (!guild_id || !tier_id || !updates) {
      return NextResponse.json({ error: 'guild_id, tier_id, and updates are required' }, { status: 400 })
    }

    const serviceSupabase = createTypedServiceRoleClient()

    const { hasPermission } = await verifyPermission(serviceSupabase, user.id, guild_id, 'manage_settings')
    if (!hasPermission) {
      return NextResponse.json({ error: 'Officer permissions required' }, { status: 403 })
    }

    // Allowlist of updatable fields
    const allowedFields = ['is_guild_active', 'master_sheet_visible', 'list_mode']
    const sanitized: Record<string, unknown> = {}
    if (typeof updates === 'object' && !Array.isArray(updates)) {
      for (const key of allowedFields) {
        if (key in updates) sanitized[key] = updates[key]
      }
    }

    if (Object.keys(sanitized).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 })
    }

    if ('list_mode' in sanitized && !isListMode(sanitized.list_mode)) {
      return NextResponse.json({ error: "list_mode must be 'known' or 'discovery'" }, { status: 400 })
    }

    // regression for research Pitfall 4: this route used to update any tier by
    // id, so an officer of one guild could write another guild's tier. The tier
    // must belong to an expansion of the guild the permission was checked for.
    const { data: tier, error: tierError } = await serviceSupabase
      .from('raid_tiers')
      .select('id, expansion_id, list_mode, is_guild_active, master_sheet_visible')
      .eq('id', tier_id)
      .maybeSingle()
    if (tierError) {
      console.error('Error loading raid tier for PATCH /api/raid-tiers:', tierError)
      return NextResponse.json({ error: 'Failed to load raid tier' }, { status: 500 })
    }
    if (!tier) {
      return NextResponse.json({ error: 'Raid tier not found' }, { status: 404 })
    }

    if (!tier.expansion_id) {
      return NextResponse.json({ error: 'Raid tier not found' }, { status: 404 })
    }

    const { data: expansion, error: expansionError } = await serviceSupabase
      .from('expansions')
      .select('id, guild_id, name, phase_groups')
      .eq('id', tier.expansion_id)
      .maybeSingle()
    if (expansionError) {
      console.error('Error loading expansion for PATCH /api/raid-tiers:', expansionError)
      return NextResponse.json({ error: 'Failed to load raid tier' }, { status: 500 })
    }
    if (!expansion || expansion.guild_id !== guild_id) {
      return NextResponse.json({ error: 'Raid tier not found' }, { status: 404 })
    }

    // A list_mode equal to the current one is not a change; whatever else the
    // request carries is still applied.
    const requestedMode = sanitized.list_mode
    const modeChange = isListMode(requestedMode) && requestedMode !== tier.list_mode ? requestedMode : null
    const { list_mode: _ignoredMode, ...otherFields } = sanitized
    void _ignoredMode

    if (modeChange === null && Object.keys(otherFields).length === 0) {
      return NextResponse.json({ success: true, tier })
    }

    if (modeChange === 'known') {
      // The mode changes inside the database function, so a second field could
      // only land in a second statement, and a failure would leave it half done.
      if (Object.keys(otherFields).length > 0) {
        return NextResponse.json({ error: 'list_mode known cannot be combined with other fields' }, { status: 400 })
      }
      return switchToItems(serviceSupabase, {
        guildId: guild_id,
        userId: user.id,
        tier,
        expansionId: expansion.id,
        phaseGroups: expansion.phase_groups as number[][] | null,
      })
    }

    // The decision is made before the first write, so a refused request writes nothing.
    if (modeChange === 'discovery') {
      const { count: rankedItemCount, error: rankedError } = await serviceSupabase
        .from('loot_submission_items')
        .select('id, loot_items!inner(raid_tier_id, kind)', { count: 'exact', head: true })
        .eq('loot_items.raid_tier_id', tier_id)
        .eq('loot_items.kind', 'item')
        .is('removed_at', null)
      if (rankedError || rankedItemCount === null) {
        console.error('Error counting ranked items for PATCH /api/raid-tiers:', rankedError)
        return NextResponse.json({ error: 'Failed to check whether this raid can use gear needs' }, { status: 500 })
      }

      const decision = canSwitchToDiscovery({ expansionName: expansion.name, rankedItemCount })
      if (!decision.allowed) {
        const status = decision.reason === DISCOVERY_FOREVER_ONLY_REASON ? 400 : 409
        return NextResponse.json({ error: decision.reason }, { status })
      }
    }

    let updatedTier: unknown = tier

    // review WR-01: the mode and the other fields travel in one statement, so a
    // request never half-lands with the mode switched and the rest refused.
    const otherUpdate = otherFields as TablesUpdate<'raid_tiers'>

    if (modeChange === 'discovery') {
      // enforce_loot_item_need_rules refuses need rows in a tier that is not yet
      // Discovery, so the order is switch first, seed second.
      const { data: switched, error: switchError } = await serviceSupabase
        .from('raid_tiers')
        .update({ ...otherUpdate, list_mode: 'discovery' })
        .eq('id', tier_id)
        .eq('list_mode', 'known')
        .select()
      if (switchError) {
        console.error('Error switching raid tier to Discovery for PATCH /api/raid-tiers:', switchError)
        return NextResponse.json({ error: "Couldn't change the list mode. Try again." }, { status: 500 })
      }
      if (!switched || switched.length === 0) {
        return NextResponse.json({ error: 'Raid tier changed. Try again.' }, { status: 409 })
      }
      updatedTier = switched[0]

      try {
        await seedNeedRows(serviceSupabase, [tier_id])
      } catch (seedError) {
        console.error('Error seeding Discovery needs for PATCH /api/raid-tiers:', seedError)
        // The seed is one insert, so no need row exists and the database backstop
        // allows the switch back. If this fails too, the owner's sync:forever
        // seeds the missing keys of a Discovery tier.
        // The other fields go back to what the tier held before this request.
        const previousOtherFields = Object.fromEntries(
          Object.keys(otherFields).map(key => [key, (tier as Record<string, unknown>)[key]])
        ) as TablesUpdate<'raid_tiers'>
        const { error: revertError } = await serviceSupabase
          .from('raid_tiers')
          .update({ ...previousOtherFields, list_mode: 'known' })
          .eq('id', tier_id)
          .eq('list_mode', 'discovery')
        if (revertError) {
          console.error('Error switching raid tier back to Known after a failed seed:', revertError)
        }
        return NextResponse.json({ error: 'Failed to set up gear needs for this raid' }, { status: 500 })
      }
    }

    if (modeChange !== null) {
      await logAudit({
        supabase: serviceSupabase,
        guildId: guild_id,
        tableName: 'raid_tiers',
        recordId: tier_id,
        action: 'UPDATE',
        userId: user.id,
        oldData: { list_mode: tier.list_mode },
        newData: { list_mode: modeChange },
      })
    }

    if (modeChange === null && Object.keys(otherFields).length > 0) {
      const { data, error } = await serviceSupabase
        .from('raid_tiers')
        .update(otherUpdate)
        .eq('id', tier_id)
        .select()

      if (error) {
        console.error('Error updating raid tier for PATCH /api/raid-tiers:', error)
        return NextResponse.json({ error: "Couldn't update raid. Try again." }, { status: 500 })
      }
      updatedTier = data?.[0]
    }

    return NextResponse.json({ success: true, tier: updatedTier })
  } catch (error) {
    console.error('Error in PATCH /api/raid-tiers:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

type TypedServiceClient = ReturnType<typeof createTypedServiceRoleClient>

/**
 * Moves the Discovery tiers of one phase group to ranked items. The database
 * function writes the audit rows, so this does not call logAudit.
 */
async function switchToItems<T extends { id: string }>(
  serviceSupabase: TypedServiceClient,
  { guildId, userId, tier, expansionId, phaseGroups }: {
    guildId: string
    userId: string
    tier: T
    expansionId: string
    phaseGroups: number[][] | null
  }
) {
  const { data: expansionTiers, error: tiersError } = await serviceSupabase
    .from('raid_tiers')
    .select('id, name, phase, list_mode')
    .eq('expansion_id', expansionId)
  if (tiersError) {
    console.error('Error loading the phase group for PATCH /api/raid-tiers:', tiersError)
    return NextResponse.json({ error: 'Failed to load raid tier' }, { status: 500 })
  }

  const switching = tiersSwitchingToItems(expansionTiers ?? [], phaseGroups, tier.id)
  if (switching.length === 0) {
    return NextResponse.json({ error: 'Raid tier changed. Try again.' }, { status: 409 })
  }

  const { data, error } = await serviceSupabase.rpc('switch_raid_tiers_to_items', {
    p_guild_id: guildId,
    p_tier_ids: switching.map(t => t.id),
    p_user_id: userId,
    p_note: ITEM_LIST_NOTE,
  })

  if (error) {
    // 23514 also covers the D-03 trigger, so the tier in DETAIL decides.
    const emptyTier = error.message === 'raid tier has no items to rank'
      ? switching.find(t => error.details?.includes(t.id))
      : undefined
    if (emptyTier) {
      return NextResponse.json({ error: noItemsToRankReason(emptyTier.name) }, { status: 409 })
    }
    // P0002: a tier was deleted. 40P01 and 55P03: a raider was saving a list.
    if (error.code === 'P0002' || error.code === '40P01' || error.code === '55P03') {
      return NextResponse.json({ error: 'Raid tier changed. Try again.' }, { status: 409 })
    }
    console.error('Error switching raid tiers to items for PATCH /api/raid-tiers:', error)
    return NextResponse.json({ error: 'Failed to switch this raid to ranked items' }, { status: 500 })
  }

  const summary = data as { tier_ids: string[]; lists_reset: number }
  return NextResponse.json({
    success: true,
    tier: { ...tier, list_mode: 'known' },
    switched_tier_ids: summary.tier_ids,
    lists_reset: summary.lists_reset,
  })
}
