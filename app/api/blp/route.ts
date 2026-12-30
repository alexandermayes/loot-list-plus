import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { filterItemsToEarnedPhases, readMasterSheetAccess } from '@/lib/loot/master-sheet-access'

export interface BLPData {
  [key: string]: number // key is `${character_id}-${loot_item_id}`, value is times_passed
}

/**
 * GET /api/blp
 *
 * Fetches BLP (Bad Luck Protection) data for a guild.
 * Returns a map of character_id-loot_item_id to times_passed. A raider gets
 * their own rows, and other raiders' only for items whose rankings they may see
 * on the Master Sheet. Officers and Manage loot or View master sheet get all.
 *
 * Query params:
 * - guild_id: Required - The guild ID
 * - item_ids: Optional - Comma-separated list of item IDs to filter by
 */
export async function GET(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const guildId = searchParams.get('guild_id')
    const itemIdsParam = searchParams.get('item_ids')

    if (!guildId) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    const supabase = createServiceRoleClient()

    const access = await readMasterSheetAccess(supabase, user.id, guildId)
    if (!access.isMember) {
      return NextResponse.json({ error: 'Not a member of this guild' }, { status: 403 })
    }

    // Build query
    let query = supabase
      .from('blp_tracking')
      .select('character_id, loot_item_id, times_passed')
      .eq('guild_id', guildId)

    // Filter by item IDs if provided
    if (itemIdsParam) {
      const itemIds = itemIdsParam.split(',').filter(Boolean)
      if (itemIds.length > 0) {
        query = query.in('loot_item_id', itemIds)
      }
    }

    const { data, error } = await query

    if (error) {
      console.error('Error fetching BLP data:', error)
      return NextResponse.json({ error: 'Failed to fetch BLP data' }, { status: 500 })
    }

    // How often a raider was passed over for an item says they ranked it, so
    // other raiders' rows follow the same gate as their rankings.
    const isOwn = (record: { character_id: string }) => access.characterIds.includes(record.character_id)
    let records = data || []
    if (!access.seesAllRankings) {
      const othersItemIds = [...new Set(records.filter(record => !isOwn(record)).map(record => record.loot_item_id))]
      const allowedItemIds = othersItemIds.length > 0
        ? new Set(await filterItemsToEarnedPhases(supabase, guildId, othersItemIds, access.characterIds))
        : new Set<string>()
      records = records.filter(record => isOwn(record) || allowedItemIds.has(record.loot_item_id))
    }

    // Transform to map format for easy lookup
    const blpMap: BLPData = {}
    for (const record of records) {
      const key = `${record.character_id}-${record.loot_item_id}`
      blpMap[key] = record.times_passed
    }

    return NextResponse.json({ data: blpMap })
  } catch (error) {
    console.error('Error in GET /api/blp:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
