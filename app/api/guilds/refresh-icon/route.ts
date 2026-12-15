import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getUserGuildRole } from '@/utils/server-roles'
import { getCached } from '@/utils/cache'
import { fetchDiscordGuildIcon } from '@/lib/discord-guild-icon'
import { revalidateUserBundle } from '@/lib/cache/user-bundle'

// Every member whose browser hits a dead logo calls this, so one Discord answer
// is shared between them for a minute.
const ICON_CACHE_SECONDS = 60

// POST - Re-read a guild's logo from its linked Discord server.
// Any member may call it: the server id comes from the guild row, never from the
// request, so a caller can only bring the saved logo up to date.
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { guild_id } = await request.json()
    if (typeof guild_id !== 'string' || !guild_id) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()
    const membership = await getUserGuildRole(serviceSupabase, user.id, guild_id)
    if (!membership) {
      return NextResponse.json({ error: 'You are not a member of this guild' }, { status: 403 })
    }

    const { data: guild, error: guildError } = await serviceSupabase
      .from('guilds')
      .select('discord_server_id, icon_url')
      .eq('id', guild_id)
      .single()

    if (guildError || !guild) {
      console.error('Error reading guild for icon refresh:', guildError)
      return NextResponse.json({ error: 'Failed to refresh guild icon' }, { status: 500 })
    }

    const storedIconUrl: string | null = guild.icon_url ?? null
    // Guild creation once saved ids untrimmed.
    const serverId = guild.discord_server_id?.trim()
    if (!serverId) return NextResponse.json({ icon_url: storedIconUrl })

    const icon = await getCached(
      `discord-guild-icon:${serverId}`,
      () => fetchDiscordGuildIcon(serverId),
      ICON_CACHE_SECONDS
    )
    if (!icon.ok) return NextResponse.json({ icon_url: storedIconUrl })

    if (icon.iconUrl !== storedIconUrl) {
      const { error: updateError } = await serviceSupabase
        .from('guilds')
        .update({ icon_url: icon.iconUrl })
        .eq('id', guild_id)

      if (updateError) {
        console.error('Error saving refreshed guild icon:', updateError)
        return NextResponse.json({ error: 'Failed to refresh guild icon' }, { status: 500 })
      }
    }

    // The stored logo can already be current while the caller's cached bundle is
    // not, so the bundle is dropped either way.
    revalidateUserBundle(user.id)
    return NextResponse.json({ icon_url: icon.iconUrl })
  } catch (error) {
    console.error('Error in POST /api/guilds/refresh-icon:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
