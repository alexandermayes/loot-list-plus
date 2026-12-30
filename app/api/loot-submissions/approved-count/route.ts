import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { trackApiError } from '@/utils/analytics/server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/loot-submissions/approved-count?guild_id=...
 *
 * How many approved loot lists a guild has, for the setup guide on Overview.
 * The guide is for Manage settings, which does not let anyone read other
 * raiders' lists, so the browser cannot count them itself.
 */
export async function GET(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const guildId = request.nextUrl.searchParams.get('guild_id')
    if (!guildId) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    const supabase = createServiceRoleClient()
    const { hasPermission } = await verifyPermission(supabase, user.id, guildId, 'manage_settings')
    if (!hasPermission) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
    }

    const { count, error } = await supabase
      .from('loot_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('guild_id', guildId)
      .eq('status', 'approved')
    if (error) throw new Error(`Failed to count approved lists: ${error.message}`)

    return NextResponse.json({ count: count ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Error in GET /api/loot-submissions/approved-count:', error)
    trackApiError('unknown', 'GET /api/loot-submissions/approved-count', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
