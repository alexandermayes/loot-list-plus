import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { NextRequest, NextResponse } from 'next/server'
import { getExpansionGame, gameMismatchError } from '@/app/services/expansionSeeder'
import { getGuildGame } from '@/domain/expansion/game'
import { phasesSharingList } from '@/domain/loot/rankings-hold'

/**
 * PATCH /api/guilds/[id]/expansions/[expansionId]
 * Update an expansion (set as current, update raid_start_date, raid schedule, timezone)
 *
 * Body: {
 *   setAsCurrent?: boolean
 *   raidStartDate?: string (ISO date format)
 *   raidDaysPerWeek?: number (1-5)
 *   firstRaidDay?: number (0-6, 0=Sunday)
 *   secondRaidDay?: number | null
 *   thirdRaidDay?: number | null
 *   fourthRaidDay?: number | null
 *   fifthRaidDay?: number | null
 *   timezone?: string (IANA timezone, e.g. 'America/New_York')
 *   phaseDeadlines?: Record<string, string | null> (phase number to ISO moment)
 *   hideRankingsUntilDeadline?: { phase: number, enabled: boolean }
 * }
 *
 * hideRankingsUntilDeadline (GH #626) hides that phase's rankings from raiders
 * until its deadline (domain/loot/rankings-hold.ts). Phases merged with it change
 * together, because they share one list. The answer adds deadline_hidden_phases.
 *
 * setAsCurrent refuses an expansion from the other game version (400) before
 * any write; other fields are not game-checked.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; expansionId: string }> }
) {
  try {
    const { id: guildId, expansionId } = await params
    const body = await request.json()
    const {
      setAsCurrent,
      raidStartDate,
      raidDaysPerWeek,
      firstRaidDay,
      secondRaidDay,
      thirdRaidDay,
      fourthRaidDay,
      fifthRaidDay,
      timezone,
      phaseDeadlines,
      hideRankingsUntilDeadline,
    } = body

    if (
      hideRankingsUntilDeadline !== undefined &&
      (!Number.isInteger(hideRankingsUntilDeadline?.phase) || typeof hideRankingsUntilDeadline?.enabled !== 'boolean')
    ) {
      return NextResponse.json(
        { error: 'hideRankingsUntilDeadline needs a phase number and enabled true or false' },
        { status: 400 }
      )
    }

    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceSupabase = createServiceRoleClient()
    const { hasPermission } = await verifyPermission(serviceSupabase, user.id, guildId, 'manage_settings')
    if (!hasPermission) {
      return NextResponse.json({ error: 'Officer permissions required' }, { status: 403 })
    }

    // Verify expansion belongs to this guild (use service role to bypass RLS)
    const { data: expansion, error: expError } = await serviceSupabase
      .from('expansions')
      .select('id, name')
      .eq('id', expansionId)
      .eq('guild_id', guildId)
      .single()

    if (expError || !expansion) {
      return NextResponse.json({ error: 'Expansion not found' }, { status: 404 })
    }

    // Worked out before the first write, so a refused or failed read changes nothing.
    let deadlineHiddenPhases: number[] | undefined
    if (hideRankingsUntilDeadline !== undefined) {
      const { phase, enabled } = hideRankingsUntilDeadline as { phase: number; enabled: boolean }
      const [tierResult, holdResult] = await Promise.all([
        serviceSupabase.from('raid_tiers').select('id').eq('expansion_id', expansionId).eq('phase', phase).limit(1),
        serviceSupabase
          .from('expansions')
          .select('phase_groups, deadline_hidden_phases')
          .eq('id', expansionId)
          .single(),
      ])
      if (tierResult.error || holdResult.error || !holdResult.data) {
        console.error('Error loading ranking visibility:', tierResult.error || holdResult.error)
        return NextResponse.json({ error: 'Failed to update expansion' }, { status: 500 })
      }
      if (!tierResult.data || tierResult.data.length === 0) {
        return NextResponse.json({ error: `No raids found for phase ${phase}` }, { status: 400 })
      }

      const affected = phasesSharingList(phase, holdResult.data.phase_groups as number[][] | null)
      const current = (holdResult.data.deadline_hidden_phases as number[] | null) ?? []
      const others = current.filter(p => !affected.includes(p))
      deadlineHiddenPhases = (enabled ? [...others, ...affected] : others).sort((a, b) => a - b)
    }

    // Update guild's active expansion if requested
    if (setAsCurrent === true) {
      // Refuse a cross-game set-current before any write (S-2, T-sfi-01):
      // load the guild's fixed game version and compare against the target
      // expansion's game. Schedule/timezone/phase-deadline edits below never
      // reach this block, so they are not game-checked (T-sfi-03).
      const { data: guildRow, error: guildError } = await serviceSupabase
        .from('guilds')
        .select('game')
        .eq('id', guildId)
        .single()

      if (guildError || !guildRow) {
        return NextResponse.json({ error: 'Guild not found' }, { status: 404 })
      }

      const expansionGame = getExpansionGame(expansion.name)
      if (expansionGame !== null && expansionGame !== getGuildGame(guildRow)) {
        return NextResponse.json({ error: gameMismatchError(expansion.name) }, { status: 400 })
      }

      const { error: updateGuildError } = await serviceSupabase
        .from('guilds')
        .update({ active_expansion_id: expansionId })
        .eq('id', guildId)

      if (updateGuildError) {
        console.error('Error updating active expansion:', updateGuildError)
        return NextResponse.json({ error: 'Failed to set current expansion' }, { status: 500 })
      }
    }

    // Build expansion update object
    const expansionUpdate: Record<string, string | number | null> = {}

    if (raidStartDate !== undefined) {
      expansionUpdate.raid_start_date = raidStartDate
    }
    if (raidDaysPerWeek !== undefined) {
      expansionUpdate.raid_days_per_week = raidDaysPerWeek
    }
    if (firstRaidDay !== undefined) {
      expansionUpdate.first_raid_day = firstRaidDay
    }
    if (secondRaidDay !== undefined) {
      expansionUpdate.second_raid_day = secondRaidDay
    }
    if (thirdRaidDay !== undefined) {
      expansionUpdate.third_raid_day = thirdRaidDay
    }
    if (fourthRaidDay !== undefined) {
      expansionUpdate.fourth_raid_day = fourthRaidDay
    }
    if (fifthRaidDay !== undefined) {
      expansionUpdate.fifth_raid_day = fifthRaidDay
    }
    if (timezone !== undefined) {
      expansionUpdate.timezone = timezone
    }
    if (phaseDeadlines !== undefined) {
      (expansionUpdate as Record<string, unknown>).phase_deadlines = phaseDeadlines
    }
    if (deadlineHiddenPhases !== undefined) {
      (expansionUpdate as Record<string, unknown>).deadline_hidden_phases = deadlineHiddenPhases
    }

    // Update expansion if any fields provided
    if (Object.keys(expansionUpdate).length > 0) {
      const { error: updateExpError } = await serviceSupabase
        .from('expansions')
        .update(expansionUpdate)
        .eq('id', expansionId)

      if (updateExpError) {
        console.error('Error updating expansion:', updateExpError)
        return NextResponse.json({ error: 'Failed to update expansion' }, { status: 500 })
      }
    }

    return NextResponse.json({
      success: true,
      message: setAsCurrent
        ? `${expansion.name} is now your current expansion`
        : 'Expansion updated successfully',
      ...(deadlineHiddenPhases !== undefined ? { deadline_hidden_phases: deadlineHiddenPhases } : {}),
    })
  } catch (error) {
    console.error('Error in PATCH /api/guilds/[id]/expansions/[expansionId]:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
