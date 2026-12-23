import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { requirePro } from '@/utils/feature-gate'
import { logAudit } from '@/utils/audit/log'
import { revalidateGuildRaidEvents } from '@/lib/cache/dashboard-attendance'

const MOVE_FAILED = "Couldn't move the events. Try again."

/**
 * POST /api/raid-teams/[id]/assign-events
 * Bulk assign existing raid events to a team. Officer only, Pro only.
 *
 * A team holds one scheduled raid per date. An event whose date the team already
 * has a raid on stays where it is and comes back in kept_dates, unless the team's
 * raid is blank: then the event takes its place. See move_raids_to_team().
 *
 * Body: { mode: 'all_unassigned' } — assigns all events with NULL raid_team_id
 *   OR: { mode: 'from_team', from_team_id: string } — reassigns events from another team
 *   OR: { event_ids: string[] } — assigns specific events
 * Returns: { assigned: number, kept_dates: string[] }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: teamId } = await params
    const body = await request.json()
    const { mode, event_ids, from_team_id, days } = body as {
      mode?: 'all_unassigned' | 'from_team'
      event_ids?: string[]
      from_team_id?: string
      /** Optional day-of-week filter (0=Sun..6=Sat). Only move events on these days. */
      days?: number[]
    }

    const serviceSupabase = createServiceRoleClient()

    // Get team to find guild_id
    const { data: team } = await serviceSupabase
      .from('raid_teams')
      .select('id, guild_id, name')
      .eq('id', teamId)
      .single()

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 })
    }

    // Pro gate
    const proCheck = await requirePro(serviceSupabase, team.guild_id)
    if (!proCheck.isPro) return proCheck.error

    // Officer check
    const { hasPermission } = await verifyPermission(serviceSupabase, user.id, team.guild_id, 'manage_roster')
    if (!hasPermission) {
      return NextResponse.json({ error: 'Officers only' }, { status: 403 })
    }

    const isPick = !mode && !!event_ids?.length
    if (mode !== 'all_unassigned' && !(mode === 'from_team' && from_team_id) && !isPick) {
      return NextResponse.json({ error: 'Provide mode or event_ids' }, { status: 400 })
    }

    const { data, error } = await serviceSupabase.rpc('move_raids_to_team', {
      p_team_id: teamId,
      p_from_team_id: mode === 'from_team' ? from_team_id : null,
      p_event_ids: isPick ? event_ids : null,
      p_days: days?.length ? days : null,
    })

    if (error) {
      console.error('Failed to move raids to a team:', error)
      return NextResponse.json({ error: MOVE_FAILED }, { status: 500 })
    }

    const { moved, kept_dates: keptDates } = data as { moved: number; kept_dates: string[] }

    if (moved > 0) {
      revalidateGuildRaidEvents(team.guild_id)
      await logAudit({
        supabase: serviceSupabase,
        guildId: team.guild_id,
        tableName: 'raid_events',
        recordId: teamId,
        action: 'UPDATE',
        userId: user.id,
        newData: { team_name: team.name, mode: mode || 'specific', events_assigned: moved, events_kept: keptDates.length },
      })
    }

    return NextResponse.json({ success: true, assigned: moved, kept_dates: keptDates })
  } catch (error) {
    console.error('Error in POST /api/raid-teams/[id]/assign-events:', error)
    return NextResponse.json({ error: MOVE_FAILED }, { status: 500 })
  }
}
