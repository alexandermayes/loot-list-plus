import { createClient, getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { NextResponse, after } from 'next/server'
import { logAudit } from '@/utils/audit/log'
import { trackEvent, trackApiError } from '@/utils/analytics/server'
import { evaluateGuildFunnel } from '@/utils/analytics/funnel'
import { toDateString } from '@/utils/date'
import { validateRaiderModifiers } from '@/domain/scoring/raider-bonus'
import { VACATION_WEEKS_BANKED_MAX, VACATION_WEEKS_REQUIRED_MAX } from '@/domain/scoring/vacation'
import { isLootStyleId } from '@/domain/guild/loot-style-presets'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// API-only message: the UI never shows it, because the preset picker only offers
// the three ids. The guild_settings_loot_style_check constraint is the backstop.
const LOOT_STYLE_INVALID_ERROR = 'loot_style must be one of the loot style presets'

// A Discord channel id is a snowflake: 17 to 20 digits and nothing else.
// regression for WR-02 (Phase 4 review): the stored id is interpolated into
// bot-token Discord URLs (the raid summary, loot announcements and Set your 5
// posts), so a value with a path in it could re-target those requests.
const DISCORD_SNOWFLAKE = /^\d{17,20}$/
// API-only copy, owner review pending (04-19 sign-off predates it). The guild
// settings page saves an id from the Discord channel list or null, so only a
// direct API caller can see it.
const RAID_SUMMARY_CHANNEL_INVALID_ERROR = 'raid_summary_channel_id must be a Discord channel id or null'

// Explicit allowlist of fields that can be updated by the client.
// Fields like id, guild_id, created_at, and updated_at are never client-modifiable.
const ALLOWED_SETTINGS_FIELDS = [
  // General Settings
  'raid_days_per_week',
  'first_raid_day',
  'second_raid_day',
  'third_raid_day',
  'fourth_raid_day',
  'fifth_raid_day',
  'reset_date',
  'decimal_places',

  // Attendance Settings
  'attendance_type',
  'rolling_attendance_weeks',
  'use_signups',
  'signup_weight',

  // Attendance Bonus Tiers
  'max_attendance_bonus',
  'max_attendance_threshold',
  'middle_attendance_bonus',
  'middle_attendance_threshold',
  'bottom_attendance_bonus',
  'bottom_attendance_threshold',

  // Minimum Raids
  'minimum_raid_days_enabled',
  'minimum_raid_days',
  'weekly_attendance_minimum',
  'week_reset_day',
  'combined_team_attendance',
  'vacation_weeks_enabled',
  'vacation_weeks_required',
  'vacation_weeks_max_banked',

  // New Member Policy
  'new_member_mode',

  // Late/Early Penalty
  'late_early_penalty_enabled',
  'late_early_penalty_value',

  // Rank, Role, Class Bonuses
  'guild_rank_bonuses_enabled',
  'number_of_ranks',
  'rank_modifiers',
  'role_bonus_priority_single_item',
  'class_bonus_priority_single_item',
  'raid_roles_overall_bonus_priority',
  'role_modifiers',
  'single_raider_overall_bonus',
  'single_raider_modifiers',
  'single_raider_bonus_single_item',

  // Donation Settings
  'donation_bonuses_enabled',
  'donation_cap_enabled',
  'donation_cap_points',
  'donation_bonus_type',
  'donation_rolling_weeks',
  'donation_reset_at',

  // Trial System
  'trial_penalty_enabled',
  'trial_penalty_value',
  'trial_auto_promote_enabled',
  'trial_auto_promote_weeks',
  'new_members_start_as_trial',

  // Bad Luck Protection
  'blp_enabled',
  'blp_increment',
  'blp_maximum',
  'blp_includes_benched',
  'blp_reset_at',

  // Loot List Rules
  'enforce_slot_restrictions',
  'max_allocation_points_per_bracket',
  'max_tokens_per_bracket',
  'max_category_per_bracket',
  'award_slot_lock_enabled',

  // Loot style preset
  'loot_style',

  // Discord Integration
  'raid_summary_channel_id',
  'loot_announcements_enabled',

  // Warcraft Logs Integration
  'wcl_guild_url',
] as const

/**
 * Pick only allowed fields from the input object.
 * Any keys not in the allowlist are silently dropped.
 */
function pickAllowedSettings(input: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {}
  for (const field of ALLOWED_SETTINGS_FIELDS) {
    if (field in input) {
      sanitized[field] = input[field]
    }
  }
  return sanitized
}

export async function GET(request: Request) {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get guild_id from query params
    const { searchParams } = new URL(request.url)
    const guildId = searchParams.get('guild_id')

    if (!guildId) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    // Verify user is a member of this guild
    // First get user's characters
    const { data: userCharacters } = await supabase
      .from('characters')
      .select('id')
      .eq('user_id', user.id)

    if (!userCharacters || userCharacters.length === 0) {
      return NextResponse.json({ error: 'No characters found' }, { status: 403 })
    }

    const characterIds = userCharacters.map(c => c.id)

    // Check if any of the user's characters are in this guild
    const { data: membership } = await supabase
      .from('character_guild_memberships')
      .select('id')
      .eq('guild_id', guildId)
      .in('character_id', characterIds)
      .limit(1)

    if (!membership || membership.length === 0) {
      return NextResponse.json({ error: 'Not a member of this guild' }, { status: 403 })
    }

    // Get guild settings
    const { data: settings, error } = await supabase
      .from('guild_settings')
      .select('*')
      .eq('guild_id', guildId)
      .single()

    if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
      console.error('Error fetching guild settings:', error)
      return NextResponse.json({ error: 'Failed to fetch guild settings' }, { status: 500 })
    }

    // If no settings exist yet, return defaults
    if (!settings) {
      // Default reset date to 4 weeks ago
      const defaultResetDate = new Date()
      defaultResetDate.setDate(defaultResetDate.getDate() - 28)

      return NextResponse.json(
        {
          settings: {
            // General Settings
            raid_days_per_week: 2,
            first_raid_day: 2, // Tuesday
            second_raid_day: 1, // Monday
            third_raid_day: null,
            reset_date: toDateString(defaultResetDate),
            decimal_places: 2,

            // Attendance Settings
            attendance_type: 'points-per-raid',
            rolling_attendance_weeks: 4,
            use_signups: true,
            signup_weight: 0.25,

            // Attendance Bonus Tiers
            max_attendance_bonus: 4.0,
            max_attendance_threshold: 0.9,
            middle_attendance_bonus: 2.0,
            middle_attendance_threshold: 0.5,
            bottom_attendance_bonus: 1.0,
            bottom_attendance_threshold: 0.25,

            // Minimum Raids
            minimum_raid_days_enabled: true,
            minimum_raid_days: 2,
            weekly_attendance_minimum: null,
            week_reset_day: 2,
            combined_team_attendance: false,
            vacation_weeks_enabled: false,
            vacation_weeks_required: 8,
            vacation_weeks_max_banked: 1,

            // Late/Early Penalty
            late_early_penalty_enabled: true,
            late_early_penalty_value: 0.25,

            // Rank, Role, Class Bonuses
            guild_rank_bonuses_enabled: true,
            number_of_ranks: 5,
            rank_modifiers: {
              'Guild Master': 0,
              'Officer': 0,
              'Member': 0
            },
            role_bonus_priority_single_item: true,
            class_bonus_priority_single_item: true,
            raid_roles_overall_bonus_priority: true,
            single_raider_overall_bonus: true,
            single_raider_bonus_single_item: true,

            // Donation Settings
            donation_bonuses_enabled: false,
            donation_cap_enabled: false,
            donation_bonus_type: 'rolling',

            // Trial System
            trial_penalty_enabled: false,
            trial_penalty_value: -2.0,
            trial_auto_promote_enabled: false,
            trial_auto_promote_weeks: 4,
            new_members_start_as_trial: false,

            // Discord Integration
            raid_summary_channel_id: null,

            // Loot List Rules
            max_allocation_points_per_bracket: 3,
            max_tokens_per_bracket: 1,
            max_category_per_bracket: 1,
            award_slot_lock_enabled: false,

            // Loot style preset: null reads as Custom
            loot_style: null,

            // Warcraft Logs Integration
            wcl_guild_url: null
          }
        },
        {
          headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        }
      )
    }

    return NextResponse.json(
      { settings },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      }
    )
  } catch (error) {
    console.error('Error in guild settings GET:', error)
    trackApiError('unknown', 'GET /api/guild-settings', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    // Fast auth check using getSession (no network call)
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    const body = await request.json()
    const { guild_id, settings } = body

    if (!guild_id || !settings) {
      return NextResponse.json({ error: 'guild_id and settings are required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission } = await verifyPermission(serviceSupabase, user.id, guild_id, 'manage_settings')
    if (!hasPermission) {
      return NextResponse.json({ error: 'Only officers can update guild settings' }, { status: 403 })
    }

    // Check if settings exist and get current values for audit logging
    const { data: existingSettings } = await serviceSupabase
      .from('guild_settings')
      .select('*')
      .eq('guild_id', guild_id)
      .single()

    // Sanitize input: only pick fields from the explicit allowlist
    const sanitizedSettings = pickAllowedSettings(settings)

    if (Object.keys(sanitizedSettings).length === 0) {
      return NextResponse.json({ error: 'No valid settings fields provided' }, { status: 400 })
    }

    // Raider bonuses are read by every member's score and the addon export, so
    // reject malformed shapes (for example a string amount) before writing, and
    // store only the sanitised copy (#329).
    if ('single_raider_modifiers' in sanitizedSettings) {
      const checked = validateRaiderModifiers(sanitizedSettings.single_raider_modifiers)
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 })
      }
      sanitizedSettings.single_raider_modifiers = checked.value
    }

    // A rule that is not a boolean would be stored as a string or number and
    // silently read as on or off, so refuse it before writing.
    for (const rule of ['award_slot_lock_enabled', 'combined_team_attendance', 'vacation_weeks_enabled'] as const) {
      if (rule in sanitizedSettings && typeof sanitizedSettings[rule] !== 'boolean') {
        return NextResponse.json({ error: `${rule} must be true or false` }, { status: 400 })
      }
    }

    // The same limits as the column checks, which would answer with a 500.
    for (const [rule, max] of [['vacation_weeks_required', VACATION_WEEKS_REQUIRED_MAX], ['vacation_weeks_max_banked', VACATION_WEEKS_BANKED_MAX]] as const) {
      const value = sanitizedSettings[rule]
      if (rule in sanitizedSettings && !(Number.isInteger(value) && (value as number) >= 1 && (value as number) <= max)) {
        return NextResponse.json({ error: `${rule} must be a whole number from 1 to ${max}` }, { status: 400 })
      }
    }

    // A preset id is stored together with its knobs in this one update (D-18).
    // Anything that is not null or a known id would otherwise reach the column
    // check and surface as a 500, so refuse it here with a 400.
    if ('loot_style' in sanitizedSettings
      && sanitizedSettings.loot_style !== null
      && !isLootStyleId(sanitizedSettings.loot_style)) {
      return NextResponse.json({ error: LOOT_STYLE_INVALID_ERROR }, { status: 400 })
    }

    // Null or an empty string clears the channel and is stored as null, which
    // every reader already treats as "no channel".
    if ('raid_summary_channel_id' in sanitizedSettings) {
      const channelId = sanitizedSettings.raid_summary_channel_id
      if (channelId === null || channelId === '') {
        sanitizedSettings.raid_summary_channel_id = null
      } else if (typeof channelId !== 'string' || !DISCORD_SNOWFLAKE.test(channelId)) {
        return NextResponse.json({ error: RAID_SUMMARY_CHANNEL_INVALID_ERROR }, { status: 400 })
      }
    }

    let result
    if (existingSettings) {
      // Update existing settings
      const { data, error } = await serviceSupabase
        .from('guild_settings')
        .update({
          ...sanitizedSettings,
          updated_at: new Date().toISOString()
        })
        .eq('guild_id', guild_id)
        .select()
        .single()

      if (error) {
        console.error('Error updating guild settings:', error)
        return NextResponse.json({ error: 'Failed to update guild settings' }, { status: 500 })
      }
      result = data
    } else {
      // Insert new settings
      const { data, error } = await serviceSupabase
        .from('guild_settings')
        .insert({
          guild_id,
          ...sanitizedSettings
        })
        .select()
        .single()

      if (error) {
        console.error('Error inserting guild settings:', error)
        return NextResponse.json({ error: 'Failed to create guild settings' }, { status: 500 })
      }
      result = data
    }

    // The BLP reset anchor is read inside recompute_blp_for_item, so moving it
    // only changes scores once each item is recomputed. Without this the new
    // anchor would trickle in item-by-item as loot happens to be re-awarded.
    // Deferred like every other recompute call site — it walks every awarded
    // item and shouldn't hold up the settings save.
    const previousBlpReset = existingSettings?.blp_reset_at ?? null
    if (result && (result.blp_reset_at ?? null) !== previousBlpReset) {
      after(async () => {
        const { error: recomputeError } = await serviceSupabase.rpc('recompute_blp_for_guild', {
          p_guild_id: guild_id,
        })
        if (recomputeError) {
          console.error('BLP recompute after reset-anchor change failed:', recomputeError)
        }
      })
    }

    // Audit logging - track settings changes
    if (result) {
      await logAudit({
        supabase,
        guildId: guild_id,
        tableName: 'guild_settings',
        recordId: result.id,
        action: existingSettings ? 'UPDATE' : 'INSERT',
        userId: user.id,
        oldData: existingSettings || null,
        newData: result,
      })

      // Analytics tracking
      await trackEvent({
        event: 'guild_settings_updated',
        userId: user.id,
        guildId: guild_id,
        properties: {
          guild_id,
          is_new_settings: !existingSettings,
        },
      })
    }
    evaluateGuildFunnel(serviceSupabase, guild_id, { lootSettingsUpdated: true })

    return NextResponse.json({ settings: result })
  } catch (error) {
    console.error('Error in guild settings PUT:', error)
    trackApiError('unknown', 'PUT /api/guild-settings', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
