import { NextRequest, NextResponse } from 'next/server'
import { createClient, getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { seedExpansionForGuild, isSupportedExpansion, getExpansionGame } from '@/app/services/expansionSeeder'
import { parseForeverRuleset } from '@/data/wow-realms'
import { getCached, invalidateCache, cacheKeys } from '@/utils/cache'
import { revalidateUserBundle } from '@/lib/cache/user-bundle'
import { trackApiError, trackEvent, setUserMilestone } from '@/utils/analytics/server'
import { evaluateGuildFunnel } from '@/utils/analytics/funnel'
import { checkUserManagesDiscordServer, discordServerAccessError } from '@/lib/discord-server-access'
import { discordGuildIconUrl } from '@/lib/discord-guild-icon'
import { getStripe } from '@/lib/billing/stripe'
import { isLootStyleId, LOOT_STYLE_PRESETS } from '@/domain/guild/loot-style-presets'
import { endGuildBillingBeforeDelete, GUILD_DELETE_BILLING_ERRORS } from '@/lib/billing/cancel-guild-subscription'
import { readTimeZone } from '@/utils/time-zone'

// API-only message, kept in step with the guild-settings route (route modules do
// not import each other). The creation picker only offers the three ids.
const LOOT_STYLE_INVALID_ERROR = 'loot_style must be one of the loot style presets'

// POST - Create a new guild
export async function POST(request: NextRequest) {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Check if user has Discord verified
    const { data: prefs } = await supabase
      .from('user_preferences')
      .select('discord_verified')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!prefs?.discord_verified) {
      return NextResponse.json(
        { error: 'Discord verification required to create a guild' },
        { status: 403 }
      )
    }

    // Parse request body
    const body = await request.json()
    const { name, realm, faction, discord_server_id, expansion, game: requestedGame, loot_style, timezone } = body

    // Validate required fields
    if (!name || !faction) {
      return NextResponse.json(
        { error: 'Guild name and faction are required' },
        { status: 400 }
      )
    }

    // Validate faction
    if (!['Alliance', 'Horde'].includes(faction)) {
      return NextResponse.json(
        { error: 'Faction must be Alliance or Horde' },
        { status: 400 }
      )
    }

    // Validate expansion
    if (!isSupportedExpansion(expansion)) {
      return NextResponse.json(
        { error: 'Valid expansion is required' },
        { status: 400 }
      )
    }

    // Derive the game version from the registry (D-05, D-06) -- the
    // expansion is the source of truth, never a client-sent value alone.
    const derivedGame = getExpansionGame(expansion)
    if (!derivedGame) {
      return NextResponse.json(
        { error: 'Valid expansion is required' },
        { status: 400 }
      )
    }

    if (requestedGame !== undefined && requestedGame !== derivedGame) {
      return NextResponse.json(
        { error: 'Game version does not match the selected expansion.' },
        { status: 400 }
      )
    }

    // The loot style is optional; null or a missing key means the guild starts
    // with today's defaults. Refuse an unknown id before anything is created.
    const lootStyle = loot_style === undefined || loot_style === null ? null : loot_style
    if (lootStyle !== null && !isLootStyleId(lootStyle)) {
      return NextResponse.json({ error: LOOT_STYLE_INVALID_ERROR }, { status: 400 })
    }

    // WoW Forever has no realms; guilds.realm stores a "{Ruleset} ({Region})"
    // value instead. Other expansions keep their existing (unvalidated) realm.
    if (derivedGame === 'forever' && !parseForeverRuleset(realm)) {
      return NextResponse.json(
        { error: 'Select a valid WoW Forever ruleset.' },
        { status: 400 }
      )
    }

    // A Discord server can be linked only by someone who owns or manages it.
    // A blank or missing id creates the guild without a link.
    let verifiedDiscordServerId: string | null = null
    if (discord_server_id !== undefined && discord_server_id !== null && discord_server_id !== '') {
      if (typeof discord_server_id !== 'string') {
        const { status, body: errorBody } = discordServerAccessError('not_manager')
        return NextResponse.json(errorBody, { status })
      }
      const trimmedServerId = discord_server_id.trim()
      if (trimmedServerId) {
        const access = await checkUserManagesDiscordServer(trimmedServerId)
        if (!access.ok) {
          const { status, body: errorBody } = discordServerAccessError(access.reason)
          return NextResponse.json(errorBody, { status })
        }
        verifiedDiscordServerId = trimmedServerId
      }
    }

    // Service role client for the link write, seeding and rollbacks. guilds
    // has no DELETE policy, so removing a guild after a failed step must use
    // the service role (a user-session delete would remove nothing).
    const serviceSupabase = createServiceRoleClient()

    // Create guild. The Discord server link is written by the server below,
    // not by the user session.
    const { data: guild, error: guildError } = await supabase
      .from('guilds')
      .insert({
        name,
        realm: realm || null,
        faction,
        game: derivedGame,
        created_by: user.id,
        is_active: true,
        require_discord_verification: false,
        active_expansion_id: null // Will be set after seeding expansion
      })
      .select()
      .single()

    if (guildError) {
      console.error('Error creating guild:', guildError)
      return NextResponse.json(
        { error: 'Failed to create guild' },
        { status: 500 }
      )
    }

    // Link the verified Discord server with the service role
    if (verifiedDiscordServerId) {
      const { error: linkError } = await serviceSupabase
        .from('guilds')
        .update({ discord_server_id: verifiedDiscordServerId })
        .eq('id', guild.id)

      if (linkError) {
        console.error('Error linking Discord server to new guild:', linkError)
        await serviceSupabase.from('guilds').delete().eq('id', guild.id)
        return NextResponse.json(
          { error: 'Failed to create guild' },
          { status: 500 }
        )
      }
    }

    // Seed expansion and raid tiers using service role client (bypasses RLS)
    const { expansionId, error: seedError } = await seedExpansionForGuild(
      serviceSupabase,
      guild.id,
      expansion,
      true, // setAsCurrent - set this expansion as the guild's current expansion
      true, // useServiceRole - use direct inserts instead of RPC (bypasses RLS)
      readTimeZone(timezone) // the creator's own zone; officers can change it in Guild Settings
    )

    if (seedError) {
      console.error('Error seeding expansion:', seedError)
      // Rollback: delete the guild since expansion seeding failed
      await serviceSupabase.from('guilds').delete().eq('id', guild.id)
      return NextResponse.json(
        { error: 'Couldn\'t set up the expansion. Try again.' },
        { status: 500 }
      )
    }

    // Set the active expansion for the guild (use service role to bypass RLS)
    const { error: updateError } = await serviceSupabase
      .from('guilds')
      .update({ active_expansion_id: expansionId })
      .eq('id', guild.id)

    if (updateError) {
      console.error('Error setting active expansion:', updateError)
      // Continue anyway - the expansion was created, just not set as active
    }

    // Auto-fetch Discord icon directly from Discord API
    if (verifiedDiscordServerId && process.env.DISCORD_BOT_TOKEN) {
      try {
        const discordResponse = await fetch(`https://discord.com/api/v10/guilds/${encodeURIComponent(verifiedDiscordServerId)}`, {
          headers: { 'Authorization': `Bot ${process.env.DISCORD_BOT_TOKEN}` }
        })

        if (discordResponse.ok) {
          const guildData = await discordResponse.json()
          const iconUrl = discordGuildIconUrl(verifiedDiscordServerId, guildData.icon)
          if (iconUrl) {
            await serviceSupabase
              .from('guilds')
              .update({ icon_url: iconUrl })
              .eq('id', guild.id)
          }
        }
      } catch (iconError) {
        console.error('Failed to auto-fetch Discord icon:', iconError)
        // Non-critical, continue
      }
    }

    // Create default guild settings. A chosen preset rides on this insert (D-19
    // amended) instead of going through the settings PUT, because that route
    // marks the loot_settings_completed_at activation milestone and creation
    // is not an officer tuning settings.
    const { error: settingsError } = await supabase
      .from('guild_settings')
      .insert({
        guild_id: guild.id,
        attendance_type: 'linear',
        rolling_attendance_weeks: 8,
        use_signups: false,
        signup_weight: 0,
        ...(lootStyle !== null && isLootStyleId(lootStyle)
          ? { ...LOOT_STYLE_PRESETS[lootStyle].knobs, loot_style: lootStyle }
          : {}),
      })

    if (settingsError) {
      console.error('Error creating guild settings:', settingsError)
      // Continue anyway - settings can be created later
    }

    // The create_guild_default_roles trigger already inserts Member, Officer and Guild Master
    // when the guild row is inserted, so a second insert here only hit unique_role_per_guild (GH #351).

    // Auto-generate an invite code so the admin can share immediately
    const inviteCode = Math.random().toString(36).substring(2, 10).toUpperCase()
    const { error: inviteError } = await serviceSupabase
      .from('guild_invite_codes')
      .insert({
        guild_id: guild.id,
        code: inviteCode,
        created_by: user.id,
        is_active: true,
        max_uses: null,
        expires_at: null,
      })

    if (inviteError) {
      console.error('Error creating invite code:', inviteError)
      // Non-critical — admin can create one manually in settings
    }

    // Check if user has a properly configured character (with class set)
    const { data: existingCharacters } = await serviceSupabase
      .from('characters')
      .select('id, class_id')
      .eq('user_id', user.id)
      .not('class_id', 'is', null)
      .order('is_main', { ascending: false })
      .limit(1)

    let characterId: string | null = null
    let needsCharacterCreation = false

    if (existingCharacters && existingCharacters.length > 0) {
      // Use existing properly configured character
      characterId = existingCharacters[0].id

      // Create character guild membership for creator as Guild Master
      const { error: memberError } = await serviceSupabase
        .from('character_guild_memberships')
        .insert({
          character_id: characterId,
          guild_id: guild.id,
          role: 'Guild Master',
          is_active: true,
          joined_at: new Date().toISOString(),
          joined_via: 'manual'
        })

      if (memberError) {
        console.error('[GUILD CREATE] Error creating character guild membership:', memberError)
        await serviceSupabase.from('guilds').delete().eq('id', guild.id)
        return NextResponse.json(
          { error: 'Couldn\'t create guild membership. Try again.' },
          { status: 500 }
        )
      }

    } else {
      // No valid character - user will be prompted to create one
      // Guild Master role will be assigned when character is created (both attach routes grant it through domain/guild/join-membership)
      needsCharacterCreation = true
    }

    // Set as active character and guild for user
    await serviceSupabase
      .from('user_active_characters')
      .upsert({
        user_id: user.id,
        active_character_id: characterId,
        active_guild_id: guild.id,
        updated_at: new Date().toISOString()
      })

    // Invalidate guilds cache after creating
    await invalidateCache(cacheKeys.userGuilds(user.id))
    revalidateUserBundle(user.id)

    trackEvent({ event: 'guild_created', userId: user.id, guildId: guild.id, properties: { guild_id: guild.id } })
    setUserMilestone(user.id, 'first_guild_created_at')
    evaluateGuildFunnel(serviceSupabase, guild.id)

    return NextResponse.json({
      success: true,
      needs_character_creation: needsCharacterCreation,
      guild: {
        id: guild.id,
        name: guild.name,
        realm: guild.realm,
        faction: guild.faction
      }
    })
  } catch (error) {
    console.error('Error in POST /api/guilds:', error)
    trackApiError('unknown', 'POST /api/guilds', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET - List user's guilds
// Optimized: Fast auth (getSession), single query using inner join, Redis caching (60s TTL)
export async function GET() {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Use cached data if available (30 second TTL)
    const guilds = await getCached(
      cacheKeys.userGuilds(user.id),
      async () => {
        const { data: memberships, error: memberError } = await supabase
          .from('character_guild_memberships')
          .select(`
            id,
            character_id,
            role,
            joined_at,
            character:characters!inner (
              id,
              name,
              user_id
            ),
            guild:guilds (
              id,
              name,
              realm,
              faction,
              discord_server_id,
              icon_url,
              created_by,
              is_active
            )
          `)
          .eq('character.user_id', user.id)
          .eq('is_active', true)

        if (memberError) {
          throw memberError
        }

        interface MembershipRow {
          id: string
          character_id: string
          role: string
          joined_at: string
          character: { id: string; name: string; user_id: string } | null
          guild: {
            id: string
            name: string
            realm: string | null
            faction: string
            discord_server_id: string | null
            icon_url: string | null
            created_by: string
            is_active: boolean
          } | null
        }

        return (memberships as unknown as MembershipRow[] | null)?.map((m) => ({
          membership_id: m.id,
          character_id: m.character_id,
          character_name: m.character?.name || 'Unknown',
          role: m.role,
          joined_at: m.joined_at,
          guild: m.guild
        })) || []
      },
      60 // 60 second cache
    )

    return NextResponse.json({ guilds })
  } catch (error) {
    console.error('Error in GET /api/guilds:', error)
    trackApiError('unknown', 'GET /api/guilds', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE - Delete a guild
export async function DELETE(request: NextRequest) {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Parse request body
    const body = await request.json()
    const { guild_id } = body

    // Validate required fields
    if (!guild_id) {
      return NextResponse.json(
        { error: 'Guild ID is required' },
        { status: 400 }
      )
    }

    // Permission is checked here, before any Stripe call, because a
    // subscription cancellation cannot be undone: delete_guild enforces the
    // same is_guild_master rule on its own, but only after billing would
    // already have run.
    const { data: isMaster, error: masterError } = await supabase.rpc('is_guild_master', {
      target_guild_id: guild_id
    })

    if (masterError) {
      console.error('Error checking is_guild_master:', masterError)
      return NextResponse.json(
        { error: 'Couldn\'t delete guild. Try again.' },
        { status: 500 }
      )
    }

    if (isMaster !== true) {
      return NextResponse.json(
        { error: 'Only the guild master can delete this guild.' },
        { status: 403 }
      )
    }

    // Billing ends first: cancel every live Stripe subscription of this
    // guild before delete_guild runs, so a deleted guild never leaves a
    // live, billing subscription behind.
    const billing = await endGuildBillingBeforeDelete(createServiceRoleClient(), getStripe(), guild_id)
    if (!billing.ok) {
      return NextResponse.json({ error: billing.error }, { status: billing.status })
    }

    // Delete guild using RPC (bypasses RLS and verifies creator)
    const { error: deleteError } = await supabase.rpc('delete_guild', {
      p_guild_id: guild_id
    })

    if (deleteError) {
      console.error('Error deleting guild:', deleteError)
      return NextResponse.json(
        {
          error: billing.canceled.length > 0
            ? GUILD_DELETE_BILLING_ERRORS.canceledButNotDeleted
            : GUILD_DELETE_BILLING_ERRORS.deleteFailed
        },
        { status: 500 }
      )
    }

    // Same as after creating a guild: without this the next page still loads
    // with the deleted guild as the active one (GH #528).
    await invalidateCache(cacheKeys.userGuilds(user.id))
    revalidateUserBundle(user.id)

    return NextResponse.json({
      success: true,
      message: 'Guild deleted successfully'
    })
  } catch (error) {
    console.error('Error in DELETE /api/guilds:', error)
    trackApiError('unknown', 'DELETE /api/guilds', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
