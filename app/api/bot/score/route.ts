/**
 * GET /api/bot/score?discord_guild_id=X&character_name=Y
 *
 * Called by the LootList+ Discord bot to back the `/score` slash command.
 * Returns a character's current attendance-driven score and rolling ratio.
 *
 * Scope (v1): attendance only. Rank/role/trial modifiers are computed in
 * the master sheet today; bringing them here means duplicating the per-spec
 * lookups. Punted until users ask for them.
 *
 * Guilds without LootList+ Premium get 403 { error: 'premium_required',
 * guild_name, premium_url } before any guild data is read
 * (requireBotLookupAccess).
 */

import { NextResponse } from 'next/server'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, guildToday } from '@/domain/scoring'
import type { AttendanceInput, ScoringConfig } from '@/domain/types'
import { countBusiestTeamRaidDays, resolveRaidDays, resolveRollingWeeks } from '@/domain/raid-team/settings'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import type { RaidDaysOverride, RaidTeam, TeamSchedule } from '@/domain/raid-team/types'
import { readMarkedRaidIds, readTeamSchedules } from '@/lib/attendance/marked-raids'
import { ATTENDANCE_SETTINGS_COLUMNS } from '@/lib/attendance/settings-columns'
import { readVacationWeeks } from '@/lib/attendance/vacation-weeks'
import { trackApiError } from '@/utils/analytics/server'
import { checkBotAuth, resolveGuildFromDiscord, requireBotLookupAccess } from '../_helpers'

export async function GET(request: Request) {
  try {
    const authError = checkBotAuth(request)
    if (authError) return authError

    const { searchParams } = new URL(request.url)
    const discordGuildId = searchParams.get('discord_guild_id') || ''
    const characterName = (searchParams.get('character_name') || '').trim()

    if (!discordGuildId || !characterName) {
      return NextResponse.json(
        { error: 'discord_guild_id and character_name are required' },
        { status: 400 }
      )
    }

    const supabase = createTypedServiceRoleClient()
    const guild = await resolveGuildFromDiscord(supabase, discordGuildId)
    if (!guild) {
      return NextResponse.json({ error: 'no_guild_linked' }, { status: 404 })
    }
    const blocked = await requireBotLookupAccess(supabase, guild)
    if (blocked) return blocked

    // Find character by name within this guild (case-insensitive)
    const { data: memberships } = await supabase
      .from('character_guild_memberships')
      .select('character_id, joined_at, characters(id, name)')
      .eq('guild_id', guild.id)
      .eq('is_active', true)

    let characterId: string | null = null
    let resolvedName = characterName
    let joinedAt: string | null = null
    for (const m of memberships || []) {
      const char = Array.isArray(m.characters) ? m.characters[0] : m.characters
      if (char && (char as { name: string }).name?.toLowerCase() === characterName.toLowerCase()) {
        characterId = (char as { id: string }).id
        resolvedName = (char as { name: string }).name
        joinedAt = m.joined_at
        break
      }
    }
    if (!characterId) {
      return NextResponse.json({ error: 'character_not_found', character_name: characterName }, { status: 404 })
    }

    // Look up the character's raid teams so the score reads the same as the
    // master sheet — team overrides change raid_days/rolling_weeks, and
    // team filtering drops events that belong to other teams. Without this
    // a Sunday-team raider sees "4/8" (their Sundays + the Monday team's
    // Mondays in the denominator) instead of the correct "4/4".
    const { data: teamRows, error: teamsError } = await supabase
      .from('raid_team_members')
      .select('raid_team_id, raid_teams(id, name, sort_order, raid_days_override, rolling_weeks_override, schedule_history)')
      .eq('character_id', characterId)
      .eq('guild_id', guild.id)
    if (teamsError) throw new Error(`Failed to read the character's raid teams: ${teamsError.message}`)

    type ScoredTeam = TeamSchedule & Pick<RaidTeam, 'name' | 'sort_order' | 'rolling_weeks_override'>
    const teams = (teamRows ?? [])
      .flatMap(row => row.raid_teams ?? [])
      .map(row => row as unknown as ScoredTeam)
      .sort((a, b) => a.sort_order - b.sort_order)
    // Null for a raider on no team, and for one on several: they have their best team's
    // score, or one from all of their teams together.
    const team = teams.length === 1 ? teams[0] : null
    const raiderTeamId = team?.id ?? null

    // Load minimum data for computeAttendance
    const [settingsResult, raidEventsResult, recordsResult, expansionResult, guildTeamsResult] = await Promise.all([
      supabase
        .from('guild_settings')
        .select(ATTENDANCE_SETTINGS_COLUMNS)
        .eq('guild_id', guild.id)
        .single(),
      supabase
        .from('raid_events')
        .select('id, raid_date, is_bonus, is_skipped, raid_team_id')
        .eq('guild_id', guild.id)
        .eq('is_skipped', false),
      supabase
        .from('attendance_records')
        .select('raid_event_id, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused, points_override')
        .eq('character_id', characterId),
      guild.active_expansion_id
        ? supabase
            .from('expansions')
            .select('raid_start_date, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, timezone')
            .eq('id', guild.active_expansion_id)
            .maybeSingle()
        : { data: null, error: null },
      // A raider on no team can join any team's raids.
      teams.length > 0
        ? { data: [], error: null }
        : supabase.from('raid_teams').select('raid_days_override').eq('guild_id', guild.id),
    ])

    const settings = settingsResult.data
    if (!settings) {
      return NextResponse.json({ error: 'guild_settings_missing' }, { status: 500 })
    }
    // Without the expansion the score would come from the wrong raids.
    if (expansionResult.error) {
      throw new Error(`Failed to read the expansion's raid schedule: ${expansionResult.error.message}`)
    }
    if (guildTeamsResult.error) {
      throw new Error(`Failed to read the guild's raid teams: ${guildTeamsResult.error.message}`)
    }
    const expansion = expansionResult.data

    const raidEvents = (raidEventsResult.data || []).map((e) => ({
      id: e.id,
      raid_date: e.raid_date,
      is_bonus: e.is_bonus ?? false,
      raid_team_id: e.raid_team_id ?? null,
    }))

    // raid_days_per_week + first..fifth_raid_day are the canonical day-of-week
    // integers (0=Sun) the scoring engine wants. The legacy `raid_days` string
    // array (["Sunday","Monday"]) is not what we want — passing names where
    // numbers are expected made the day-of-week filter drop every event → 0/0.
    // Officers set the raid days on the expansion, so it comes first, as on the
    // Master Sheet. The guild_settings copy is only for a guild with none.
    const raidDaySource = expansion ?? settings
    const guildRaidDays = {
      raid_days_per_week: raidDaySource.raid_days_per_week ?? 2,
      first_raid_day: raidDaySource.first_raid_day,
      second_raid_day: raidDaySource.second_raid_day,
      third_raid_day: raidDaySource.third_raid_day,
      fourth_raid_day: raidDaySource.fourth_raid_day,
      fifth_raid_day: raidDaySource.fifth_raid_day,
    }
    const raidDays = resolveRaidDays(guildRaidDays, team?.raid_days_override)

    // Raids the team held before it changed its nights. They still count.
    const oldNightRaidIds = team
      ? await readMarkedRaidIds(supabase, findOldNightRaids(raidEvents, { id: team.id, raidDays, history: team.schedule_history }))
      : undefined

    const weeksOf = (scored: ScoredTeam | null | undefined) =>
      resolveRollingWeeks(settings.rolling_attendance_weeks ?? 4, scored?.rolling_weeks_override ?? null)

    const input = {
      // Cast only, no default substitution: the typed client reports these
      // attendance flags as nullable, and the values must reach the scoring
      // engine exactly as they did before the typed client (Pitfall 9).
      records: (recordsResult.data || []) as AttendanceInput['records'],
      raidEvents,
      // Cast only: attendance_type is a string column that the database
      // constrains to 'linear' | 'breakpoint' | 'points-per-raid'
      // (guild_settings_attendance_type_check), and the nullable columns are
      // passed through unchanged rather than defaulted.
      config: { ...settings, rolling_attendance_weeks: weeksOf(team) } as Partial<ScoringConfig>,
      raidStartDate: expansion?.raid_start_date ?? undefined,
      weekResetDay: settings.week_reset_day,
      // The guild's date, not this server's: on UTC a US Monday evening is
      // already the Tuesday reset, and the bot would count the week early.
      asOfDate: guildToday(expansion?.timezone),
      // Which raids count for a new member. Whether they made the minimum raids
      // can also decide which team is their best.
      memberJoinedAt: joinedAt ? guildToday(expansion?.timezone, new Date(joinedAt)) : undefined,
      newMemberMode: settings.new_member_mode as AttendanceInput['newMemberMode'],
      vacationWeeks: (await readVacationWeeks(supabase, guild.id, settings, characterId)).get(characterId),
    }
    // One score from all of their teams' raids, over the guild's weeks.
    const combined = settings.combined_team_attendance && teams.length > 0
    const best = !combined && teams.length > 1
      ? computeBestTeamAttendance(input, (await readTeamSchedules(supabase, guildRaidDays, teams, raidEvents))
          .map((schedule, i) => ({ ...schedule, rollingWeeks: weeksOf(teams[i]) })))
      : null
    const attendance = combined
      ? computeCombinedAttendance(
          { ...input, config: { ...input.config, rolling_attendance_weeks: weeksOf(null) } },
          await readTeamSchedules(supabase, guildRaidDays, teams, raidEvents),
        )
      : best ?? computeAttendance({
      ...input,
      raidDays,
      raiderTeamId,
      teamRaidDays: raiderTeamId
        ? raidDays.length || raidDaySource.raid_days_per_week || undefined
        : countBusiestTeamRaidDays(guildRaidDays, guildTeamsResult.data as { raid_days_override: RaidDaysOverride | null }[]),
      oldNightRaidIds,
    })
    const scoredTeam = best ? teams.find(t => t.id === best.teamId) : team

    // Two metrics matter and we report both so the bot reads the same as
    // the attendance page in the app:
    //   - score / max_attendance_bonus: the "Attendance credit" the app
    //     leads with. Per-week capping means partial attendance can still
    //     produce a full score, so this is what actually feeds Loot Score.
    //   - raidsAttended / raidsInWindow: "you made N of the M raids that
    //     count". Useful for context but not what drives priority. With a
    //     weekly minimum, M can be fewer than the raids held.
    const maxAttendanceBonus = settings.max_attendance_bonus ?? 4
    const score = Math.round(attendance.score * 100) / 100
    const scorePercent = maxAttendanceBonus > 0
      ? Math.round((score / maxAttendanceBonus) * 100)
      : 0

    return NextResponse.json({
      character_name: resolvedName,
      guild_name: guild.name,
      // For a raider on several teams, the one this score is from: their best.
      // Null when the guild counts attendance across teams.
      team_name: scoredTeam?.name ?? null,
      attendance: {
        score,
        max_score: maxAttendanceBonus,
        score_percent: scorePercent,
        raids_attended: attendance.raidsAttended,
        raids_in_window: attendance.raidsInWindow,
      },
      rolling_weeks: weeksOf(combined ? null : scoredTeam),
    })
  } catch (error) {
    console.error('Error in GET /api/bot/score:', error)
    trackApiError('unknown', 'GET /api/bot/score', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
