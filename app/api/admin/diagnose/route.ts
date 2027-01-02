import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, guildToday, resolveAttendanceWindow } from '@/domain/scoring'
import { pickScheduleSource, type RaidScheduleRow } from '@/domain/raid-team/pick-schedule-source'
import { countBusiestTeamRaidDays, resolveRaidDays } from '@/domain/raid-team/settings'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import type { RaidTeam, TeamSchedule } from '@/domain/raid-team/types'
import { readMarkedRaidIds, readTeamSchedules } from '@/lib/attendance/marked-raids'
import { ATTENDANCE_SETTINGS_COLUMNS } from '@/lib/attendance/settings-columns'
import { readVacationWeeks } from '@/lib/attendance/vacation-weeks'
import { toDateString, parseDate } from '@/utils/date'

/**
 * GET /api/admin/diagnose?guild_id=X&character_name=Y
 *
 * Diagnostic endpoint for officers to check a character's data integrity.
 * Returns: character info, guild membership, loot submissions, attendance records,
 * and computed attendance score.
 */
export async function GET(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const guildId = searchParams.get('guild_id')
    const characterName = searchParams.get('character_name')

    if (!guildId || !characterName) {
      return NextResponse.json({ error: 'guild_id and character_name are required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission, error: permError } = await verifyPermission(serviceSupabase, user.id, guildId, 'manage_settings')
    if (!hasPermission) {
      return NextResponse.json({ error: permError || 'Officer permissions required' }, { status: 403 })
    }

    // Find character
    const { data: character } = await serviceSupabase
      .from('characters')
      .select('id, name, user_id, class:wow_classes(name)')
      .ilike('name', characterName)
      .limit(5)

    if (!character?.length) {
      return NextResponse.json({ error: `No character found matching "${characterName}"` }, { status: 404 })
    }

    // Find the one in this guild
    const charIds = character.map(c => c.id)
    const { data: memberships } = await serviceSupabase
      .from('character_guild_memberships')
      .select('character_id, role, is_active, joined_at')
      .eq('guild_id', guildId)
      .in('character_id', charIds)

    const membership = memberships?.[0]
    const charId = membership?.character_id
    const char = character.find(c => c.id === charId)

    if (!charId || !char) {
      return NextResponse.json({
        error: `Character "${characterName}" found but not a member of this guild`,
        characters_found: character.map(c => ({ id: c.id, name: c.name })),
      }, { status: 404 })
    }

    // Check active character setting
    const { data: activeChar } = await serviceSupabase
      .from('user_active_characters')
      .select('active_character_id, active_guild_id')
      .eq('user_id', char.user_id)
      .single()

    // Check loot submissions
    const { data: submissions } = await serviceSupabase
      .from('loot_submissions')
      .select('id, status, phase_id, created_at, updated_at')
      .eq('character_id', charId)
      .eq('guild_id', guildId)

    // Check submission item counts
    const submissionItems: Record<string, number> = {}
    if (submissions?.length) {
      const subIds = submissions.map(s => s.id)
      const { data: items } = await serviceSupabase
        .from('loot_submission_items')
        .select('submission_id')
        .in('submission_id', subIds)
        .is('removed_at', null)

      items?.forEach(item => {
        submissionItems[item.submission_id] = (submissionItems[item.submission_id] || 0) + 1
      })
    }

    // Get guild settings
    const { data: settings } = await serviceSupabase
      .from('guild_settings')
      .select(ATTENDANCE_SETTINGS_COLUMNS)
      .eq('guild_id', guildId)
      .single()

    // Get expansion raid days
    const { data: guild } = await serviceSupabase
      .from('guilds')
      .select('active_expansion_id')
      .eq('id', guildId)
      .single()

    let expansionRaidDays: RaidScheduleRow & { raid_start_date?: string | null; timezone?: string | null } | null = null
    if (guild?.active_expansion_id) {
      const { data: exp } = await serviceSupabase
        .from('expansions')
        .select('first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, raid_days_per_week, raid_start_date, timezone')
        .eq('id', guild.active_expansion_id)
        .single()
      expansionRaidDays = exp
    }

    const raidDaysSource = expansionRaidDays || settings
    // The guild's date, as the website and the bot score it, not this server's.
    const today = guildToday(expansionRaidDays?.timezone)

    // Look up this character's raid teams for team-aware scoring
    const { data: charTeams } = await serviceSupabase
      .from('raid_team_members')
      .select('raid_team_id, raid_teams(raid_days_override, rolling_weeks_override, schedule_history, sort_order)')
      .eq('guild_id', guildId)
      .eq('character_id', charId)
    const teams = (charTeams ?? []).map(row => {
      const team = (Array.isArray(row.raid_teams) ? row.raid_teams[0] : row.raid_teams) as Partial<RaidTeam> | null
      return {
        id: row.raid_team_id as string,
        raid_days_override: team?.raid_days_override ?? null,
        rolling_weeks_override: team?.rolling_weeks_override ?? null,
        schedule_history: team?.schedule_history ?? null,
        sort_order: team?.sort_order ?? 0,
      } satisfies TeamSchedule & Pick<RaidTeam, 'rolling_weeks_override' | 'sort_order'>
    }).sort((a, b) => a.sort_order - b.sort_order)
    // Null for a raider on no team, and for one on several: they have their best team's
    // score, or one from all of their teams together.
    const team = teams.length === 1 ? teams[0] : null
    const raiderTeamId = team?.id ?? null
    const combined = settings?.combined_team_attendance && teams.length > 0

    // The weeks a team's raids are scored over, and the first raid day of them.
    // Scored together, the teams go by the guild's number of weeks.
    const windowFor = (scored: typeof team) => resolveAttendanceWindow({
      guildRollingWeeks: settings?.rolling_attendance_weeks,
      teamRollingWeeksOverride: combined ? null : scored?.rolling_weeks_override,
      asOfDate: today,
      weekResetDay: settings?.week_reset_day,
    })
    // The longest of the raider's teams, when they are on several.
    const readFrom = (teams.length > 1 ? teams : [team]).map(scored => windowFor(scored).fetchStart).sort()[0]

    // Get raid events in window (include raid_team_id for team-aware scoring)
    const { data: raidEvents } = await serviceSupabase
      .from('raid_events')
      .select('id, raid_date, is_skipped, raid_team_id, is_bonus')
      .eq('guild_id', guildId)
      .gte('raid_date', readFrom)
      .lte('raid_date', today)
      .eq('is_skipped', false)
      .order('raid_date', { ascending: true })

    // A raider on no team can join any team's raids
    const { data: guildTeams } = await serviceSupabase
      .from('raid_teams')
      .select('raid_days_override')
      .eq('guild_id', guildId)
    const guildRaidDays = pickScheduleSource(expansionRaidDays, settings)

    // Get attendance records for this character
    const eventIds = raidEvents?.map(e => e.id) || []
    const { data: attendanceRecords } = await serviceSupabase
      .from('attendance_records')
      .select('raid_event_id, attended, signed_up, no_call_no_show, was_late, was_benched, is_excused, status, points_override')
      .eq('character_id', charId)
      .in('raid_event_id', eventIds)

    // Build attendance by date
    const eventMap = new Map(raidEvents?.map(e => [e.id, e]) || [])
    const attendanceByDate = attendanceRecords?.map(r => {
      const event = eventMap.get(r.raid_event_id)
      return {
        date: event?.raid_date,
        day: event ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parseDate(event.raid_date).getDay()] : '?',
        attended: r.attended,
        status: r.status,
        was_late: r.was_late,
        was_benched: r.was_benched,
      }
    }).sort((a, b) => (a.date || '').localeCompare(b.date || ''))

    // Compute attendance score on the raider's own raid days: their team's, else the guild's
    const raidDays = guildRaidDays ? resolveRaidDays(guildRaidDays, team?.raid_days_override) : []
    const allRaidDays = guildRaidDays && teams.length > 1
      ? [...new Set(teams.flatMap(t => resolveRaidDays(guildRaidDays, t.raid_days_override)))].sort((a, b) => a - b)
      : raidDays

    // Raids the team held before it changed its nights. They still count.
    const oldNightRaidIds = team
      ? await readMarkedRaidIds(serviceSupabase, findOldNightRaids(raidEvents ?? [], { id: team.id, raidDays, history: team.schedule_history }))
      : undefined

    let computedScore = null
    /** The team the score is from: their only one, or the best of several. */
    let scoredTeam = team
    const vacationWeeks = (await readVacationWeeks(serviceSupabase, guildId, settings, charId)).get(charId)
    if ((attendanceRecords?.length || vacationWeeks) && raidEvents?.length) {
      const newMemberMode = (settings?.new_member_mode || 'raw') as 'raw' | 'fair' | 'minimum_gate'
      const input = {
        records: attendanceRecords ?? [],
        raidEvents,
        config: { ...settings, rolling_attendance_weeks: windowFor(team).rollingWeeks },
        memberJoinedAt: membership.joined_at ? toDateString(new Date(membership.joined_at)) : undefined,
        newMemberMode,
        asOfDate: today,
        raidStartDate: expansionRaidDays?.raid_start_date || undefined,
        vacationWeeks,
        weekResetDay: (settings as { week_reset_day?: number | null } | null)?.week_reset_day ?? undefined,
      }
      if (guildRaidDays && (combined || teams.length > 1)) {
        const schedules = await readTeamSchedules(serviceSupabase, guildRaidDays, teams, raidEvents)
        if (combined) {
          computedScore = computeCombinedAttendance(input, schedules)
        } else {
          const best = computeBestTeamAttendance(
            input, schedules.map((schedule, i) => ({ ...schedule, rollingWeeks: windowFor(teams[i]).rollingWeeks })))
          scoredTeam = teams.find(t => t.id === best.teamId) ?? null
          computedScore = best
        }
      } else {
        computedScore = computeAttendance({
          ...input,
          raidDays,
          raiderTeamId,
          teamRaidDays: team
            ? team.raid_days_override?.raid_days_per_week ?? raidDaysSource?.raid_days_per_week ?? undefined
            : guildRaidDays ? countBusiestTeamRaidDays(guildRaidDays, guildTeams ?? []) : undefined,
          oldNightRaidIds,
        })
      }
    }

    // The weeks that score is over, and the raids since they began. The ones
    // since the last weekly reset are listed too, but don't count yet.
    const { rollingWeeks: weeks, fetchStart: windowStart } = windowFor(scoredTeam)
    const listedRaids = raidEvents?.filter(e => e.raid_date >= windowStart) ?? []
    const listedRecords = attendanceByDate?.filter(r => (r.date ?? '') >= windowStart) ?? []

    return NextResponse.json({
      character: {
        id: charId,
        name: char.name,
        class: (char.class as { name?: string } | null)?.name,
        user_id: char.user_id,
      },
      membership: {
        role: membership.role,
        is_active: membership.is_active,
        joined_at: membership.joined_at,
      },
      active_character: activeChar ? {
        is_this_character: activeChar.active_character_id === charId,
        is_this_guild: activeChar.active_guild_id === guildId,
        active_character_id: activeChar.active_character_id,
        active_guild_id: activeChar.active_guild_id,
      } : null,
      submissions: submissions?.map(s => ({
        id: s.id,
        status: s.status,
        phase_id: s.phase_id,
        item_count: submissionItems[s.id] || 0,
        updated_at: s.updated_at,
      })) || [],
      attendance: {
        window: `${windowStart} to ${today}`,
        weeks,
        raid_days: allRaidDays.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]),
        total_events: listedRaids.length,
        records_found: listedRecords.length,
        by_date: listedRecords,
        computed_score: computedScore,
      },
      settings_loaded: !!settings,
    })
  } catch (error) {
    console.error('Error in GET /api/admin/diagnose:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
