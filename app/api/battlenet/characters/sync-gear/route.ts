import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import {
  getBattlenetAccount,
  getBattlenetAppToken,
  battlenetAppFetch,
  getWowProfileNamespaces,
  realmNameToSlug,
  type GameVersion,
} from '@/lib/battlenet'
import { resolveBaseItemLevels } from '@/lib/battlenet-item-levels'
import { trackApiError } from '@/utils/analytics/server'
import { toEquippedItemRows, type BattlenetEquipmentResponse } from '@/lib/battlenet-equipment'

/**
 * POST /api/battlenet/characters/sync-gear
 *
 * Re-syncs equipped gear for an existing character from Battle.net.
 * Deletes existing gear and replaces with current equipped items.
 *
 * Reads Battle.net with the app's own token, because a player's sign-in
 * expires and a sync must not depend on it. The linked account is still
 * required, for its region and so that disconnecting Battle.net stops syncing.
 *
 * Body:
 * - characterId: Character ID (must have battle_net_id)
 * - version: 'cata-classic' | 'classic-era' (default: 'cata-classic')
 */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const account = await getBattlenetAccount(user.id)
    if (!account) {
      return NextResponse.json(
        { error: 'No Battle.net account linked. Connect one in profile settings.' },
        { status: 404 }
      )
    }

    const body = await request.json()
    const { characterId, version = 'cata-classic' } = body

    if (!characterId) {
      return NextResponse.json(
        { error: 'characterId is required' },
        { status: 400 }
      )
    }

    if (!['cata-classic', 'classic-era', 'tbc-anniversary'].includes(version)) {
      return NextResponse.json(
        { error: 'Invalid version. Must be cata-classic, classic-era or tbc-anniversary.' },
        { status: 400 }
      )
    }

    const supabase = createServiceRoleClient()

    // Verify character ownership and has battle_net_id
    const { data: character } = await supabase
      .from('characters')
      .select('id, name, realm, battle_net_id, user_id')
      .eq('id', characterId)
      .eq('user_id', user.id)
      .single()

    if (!character) {
      return NextResponse.json(
        { error: 'Character not found' },
        { status: 404 }
      )
    }

    if (!character.battle_net_id) {
      return NextResponse.json(
        { error: 'This character was not imported from Battle.net' },
        { status: 400 }
      )
    }

    if (!character.realm) {
      return NextResponse.json(
        { error: 'This character has no realm saved. Relink it to Battle.net, then sync again.' },
        { status: 400 }
      )
    }

    const gameVersion = version as GameVersion
    const namespaces = getWowProfileNamespaces(gameVersion, account.region)
    const charNameLower = character.name.toLowerCase()
    const realmSlug = realmNameToSlug(character.realm)
    const equipPath = `/profile/wow/character/${realmSlug}/${charNameLower}/equipment`

    // Fetch equipment from Battle.net, trying fallback namespaces
    let equipResponse: Response | null = null
    let workingNamespace = namespaces[0]
    let appToken: string
    try {
      for (const ns of namespaces) {
        const resp = await battlenetAppFetch(account.region, equipPath, ns)
        if (resp.ok) {
          equipResponse = resp
          workingNamespace = ns
          break
        }
        if (resp.status !== 404) {
          const text = await resp.text()
          console.error('Battle.net equipment fetch failed:', resp.status, text)
          return NextResponse.json(
            { error: 'Couldn\'t fetch gear from Battle.net. The character may not be accessible.' },
            { status: 502 }
          )
        }
      }
      // Cached; asked for after the gear so a token replaced above is the one used.
      appToken = await getBattlenetAppToken()
    } catch (connectionError) {
      console.error('Battle.net connection error during gear sync:', connectionError)
      return NextResponse.json(
        { error: 'Couldn\'t connect to Battle.net. Your saved gear hasn\'t changed. Try again in a few minutes.' },
        { status: 502 }
      )
    }

    if (!equipResponse) {
      console.error('Battle.net equipment not found in any namespace:', namespaces)
      return NextResponse.json(
        { error: 'Couldn\'t fetch gear from Battle.net. The character may not be accessible.' },
        { status: 502 }
      )
    }

    const equipment: BattlenetEquipmentResponse = await equipResponse.json()

    // Classic profile equipment carries no level (261026-wpw), so the Game
    // Data base level fills it, and the profile level wins if Blizzard adds
    // one. Rows are ready before the delete, so an unexpected response can't
    // cost the character its saved gear.
    const equippedItems = equipment.equipped_items ?? []
    const baseLevels = await resolveBaseItemLevels(
      supabase,
      account.region,
      appToken,
      equippedItems.map((item) => item.item.id),
      gameVersion,
      workingNamespace
    )
    const itemsToInsert = toEquippedItemRows(characterId, equippedItems, baseLevels)

    // Delete existing gear
    await supabase
      .from('character_equipped_items')
      .delete()
      .eq('character_id', characterId)

    if (itemsToInsert.length > 0) {
      const { error: gearError } = await supabase
        .from('character_equipped_items')
        .insert(itemsToInsert)

      if (gearError) {
        console.error('Error inserting gear:', gearError)
        return NextResponse.json(
          { error: 'Fetched gear but couldn\'t save it. Try again.' },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({
      gear_synced: itemsToInsert.length,
      character_id: characterId,
    })
  } catch (error) {
    console.error('Error in POST /api/battlenet/characters/sync-gear:', error)
    trackApiError('unknown', 'POST /api/battlenet/characters/sync-gear', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
