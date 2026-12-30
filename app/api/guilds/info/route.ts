import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { isGuildCreator, verifyGuildMasterPermissions } from '@/utils/server-roles'
import { parseForeverRuleset } from '@/data/wow-realms'
import { getGuildGame } from '@/domain/expansion/game'
import { checkUserManagesDiscordServer, discordServerAccessError } from '@/lib/discord-server-access'
import { revalidateUserBundle } from '@/lib/cache/user-bundle'

type ServiceClient = ReturnType<typeof createServiceRoleClient>

/** The guild's game version (D-06, D-07). A missing row reads as classic. */
async function getGuildGameVersion(client: ServiceClient, guildId: string) {
  const { data: guild } = await client
    .from('guilds')
    .select('game')
    .eq('id', guildId)
    .single()
  return getGuildGame(guild)
}

// PUT - Update guild basic info (name, realm, faction, discord_server_id)
// Only the Guild Master (creator) can update these settings
export async function PUT(request: NextRequest) {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceSupabase = createServiceRoleClient()

    const body = await request.json()
    const { guild_id, name, realm, faction, discord_server_id, icon_url } = body

    if (!guild_id) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    // Check if user is the guild creator - only creators can modify guild info
    const isCreator = await isGuildCreator(serviceSupabase, user.id, guild_id)

    if (!isCreator) {
      // Fall back to checking Guild Master position for backwards compatibility
      const gmCheck = await verifyGuildMasterPermissions(serviceSupabase, user.id, guild_id)
      if (!gmCheck.hasPermission) {
        return NextResponse.json(
          { error: 'Only the guild owner can modify guild information' },
          { status: 403 }
        )
      }
    }

    // Forever guilds store a ruleset ("PvP (US)") in the realm column, so a
    // realm edit on one must still parse as a ruleset. Keys on guilds.game
    // (D-06, D-07), never on the active expansion's name.
    if (realm !== undefined && (await getGuildGameVersion(serviceSupabase, guild_id)) === 'forever') {
      if (!parseForeverRuleset(realm)) {
        return NextResponse.json(
          { error: 'Select a valid WoW Forever ruleset.' },
          { status: 400 }
        )
      }
    }

    // Build update object with only provided fields
    const updateData: Record<string, string | null> = {}
    if (name !== undefined) updateData.name = name.trim()
    if (realm !== undefined) updateData.realm = realm?.trim() || null
    if (faction !== undefined) updateData.faction = faction
    if (discord_server_id !== undefined) updateData.discord_server_id = discord_server_id?.trim() || null
    if (icon_url !== undefined) updateData.icon_url = icon_url || null

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    // A Discord server can be linked only by someone who owns or manages it.
    // Only a new, non-empty server id is checked: keeping the stored id or
    // unlinking (null) needs no Discord call. Stored ids are compared after
    // trimming, since guild creation once saved them untrimmed.
    const newDiscordServerId = updateData.discord_server_id
    if (newDiscordServerId) {
      const { data: storedGuild, error: storedError } = await serviceSupabase
        .from('guilds')
        .select('discord_server_id')
        .eq('id', guild_id)
        .single()

      if (storedError) {
        console.error('Error reading guild Discord server link:', storedError)
        return NextResponse.json({ error: 'Failed to update guild information' }, { status: 500 })
      }

      const storedId = typeof storedGuild?.discord_server_id === 'string'
        ? storedGuild.discord_server_id.trim()
        : null
      if (storedId !== newDiscordServerId) {
        const access = await checkUserManagesDiscordServer(newDiscordServerId)
        if (!access.ok) {
          const { status, body: errorBody } = discordServerAccessError(access.reason)
          return NextResponse.json(errorBody, { status })
        }

        // The saved raid summary channel is in the old server. Left in place,
        // the bot would keep posting this guild's loot and raids there. It is
        // cleared before the link moves, so a failure here changes nothing.
        const { error: channelError } = await serviceSupabase
          .from('guild_settings')
          .update({ raid_summary_channel_id: null, updated_at: new Date().toISOString() })
          .eq('guild_id', guild_id)

        if (channelError) {
          console.error('Error clearing the raid summary channel:', channelError)
          return NextResponse.json({ error: 'Failed to update guild information' }, { status: 500 })
        }
      }
    }

    // Update guild using service role (bypasses RLS)
    const { error: updateError } = await serviceSupabase
      .from('guilds')
      .update(updateData)
      .eq('id', guild_id)

    if (updateError) {
      console.error('Error updating guild info:', updateError)
      return NextResponse.json({ error: 'Failed to update guild information' }, { status: 500 })
    }

    // The settings page reloads after a save, so the reload must not be served
    // the guild as it was.
    revalidateUserBundle(user.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in PUT /api/guilds/info:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
