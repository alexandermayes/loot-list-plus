import type { SupabaseClient } from '@supabase/supabase-js'
import { pickScheduleSource, type RaidScheduleRow } from '@/domain/raid-team/pick-schedule-source'
import { countBusiestTeamRaidDays, countTeamRaidDays, resolveTeamSchedule } from '@/domain/raid-team/settings'
import type { RaidDaysOverride } from '@/domain/raid-team/types'
import {
  addWeeks, countVacationWeeks, getAttendanceWindowEnd, getResetWeekStart, guildToday, judgeRaidWeeks, resolveAttendanceWindow,
  type AttendanceInput, type RaidEvent, type VacationRules,
} from '@/domain/scoring'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'

/** How far back to look for a streak in an expansion with no start date. */
const WEEKS_WITHOUT_A_START = 52

export interface RaiderVacation {
  character_id: string
  name: string
  class_color: string | null
  banked: number
  /** Weeks in a row toward the next one. */
  streak: number
  /** The ones taken that still matter to their score, and the ones to come. Oldest first. */
  taken: { id: string; week_start: string }[]
  /** Past weeks they missed a raid in that still count toward their score. Newest first. */
  missed: string[]
}

export interface VacationBank {
  rules: VacationRules
  /** First day of the reset week in progress. */
  this_week: string
  /** The guild's active raiders, by name. */
  raiders: RaiderVacation[]
}

type ClassRow = { color_hex: string | null }
type CharacterRow = { id: string; name: string; class: ClassRow | ClassRow[] | null }
const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? value[0] : value) ?? null

/**
 * The vacation weeks every raider in a guild has banked and taken, worked out
 * from the attendance of the whole expansion (domain/scoring/vacation.ts). Null
 * in a guild that has them off. Throws when a read fails, so nobody is shown an
 * empty bank they don't have. Takes a service-role client.
 */
export async function readVacationBank(supabase: SupabaseClient, guildId: string, now = new Date()): Promise<VacationBank | null> {
  const read = async <T,>(label: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> => {
    const { data, error } = await query
    if (error) throw new Error(`Failed to read ${label}: ${error.message}`)
    return data as T
  }

  type Settings = RaidScheduleRow & {
    rolling_attendance_weeks: number | null; week_reset_day: number | null; weekly_attendance_minimum: number | null
    combined_team_attendance: boolean; vacation_weeks_enabled: boolean; vacation_weeks_required: number; vacation_weeks_max_banked: number
  }
  const settings = await read<Settings | null>('guild settings', supabase
    .from('guild_settings')
    .select('rolling_attendance_weeks, week_reset_day, weekly_attendance_minimum, combined_team_attendance, vacation_weeks_enabled, vacation_weeks_required, vacation_weeks_max_banked, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day')
    .eq('guild_id', guildId)
    .maybeSingle())
  if (!settings?.vacation_weeks_enabled) return null

  type Team = { id: string; raid_days_override: RaidDaysOverride | null; rolling_weeks_override: number | null }
  const [guild, teams, teamMembers, memberships, uses] = await Promise.all([
    read<{ active_expansion_id: string | null } | null>('the guild', supabase
      .from('guilds').select('active_expansion_id').eq('id', guildId).maybeSingle()),
    read<Team[]>('raid teams', supabase
      .from('raid_teams').select('id, raid_days_override, rolling_weeks_override').eq('guild_id', guildId).order('sort_order', { ascending: true })),
    selectAllPagesOrThrow<{ character_id: string; raid_team_id: string }>('raid team members', (start, end) => supabase
      .from('raid_team_members').select('character_id, raid_team_id').eq('guild_id', guildId).order('id', { ascending: true }).range(start, end)),
    selectAllPagesOrThrow<{ character: unknown }>('guild members', (start, end) => supabase
      .from('character_guild_memberships').select('character:characters(id, name, class:wow_classes(color_hex))')
      .eq('guild_id', guildId).eq('is_active', true).order('id', { ascending: true }).range(start, end)),
    selectAllPagesOrThrow<{ id: string; character_id: string; week_start: string; created_at: string }>('vacation weeks', (start, end) => supabase
      .from('vacation_weeks').select('id, character_id, week_start, created_at').eq('guild_id', guildId).order('id', { ascending: true }).range(start, end)),
  ])
  const expansion = guild?.active_expansion_id
    ? await read<(RaidScheduleRow & { raid_start_date: string | null; timezone: string | null }) | null>('the expansion', supabase
        .from('expansions')
        .select('raid_start_date, timezone, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day')
        .eq('id', guild.active_expansion_id)
        .maybeSingle())
    : null

  const weekResetDay = settings.week_reset_day
  const today = guildToday(expansion?.timezone, now)
  const thisWeek = getResetWeekStart(today, weekResetDay)
  const firstDay = expansion?.raid_start_date ?? addWeeks(thisWeek, -WEEKS_WITHOUT_A_START)

  const raids = await selectAllPagesOrThrow<RaidEvent>('raids', (start, end) => supabase
    .from('raid_events').select('id, raid_date, is_bonus, raid_team_id')
    .eq('guild_id', guildId).eq('is_skipped', false)
    .gte('raid_date', firstDay).lte('raid_date', getAttendanceWindowEnd(today, weekResetDay))
    .order('id', { ascending: true }).range(start, end))
  type Mark = AttendanceInput['records'][number] & { character_id: string | null }
  const marks = (await Promise.all(chunkIds(raids.map(raid => raid.id)).map(ids =>
    selectAllPagesOrThrow<Mark>('attendance records', (start, end) => supabase
      .from('attendance_records')
      .select('character_id, raid_event_id, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused')
      .in('raid_event_id', ids).order('id', { ascending: true }).range(start, end))))).flat()

  // Raid Tracking adds an empty raid for every raid night. One nobody was marked
  // on is a night attendance was not taken, and says nothing about a raider.
  const markedIds = new Set(marks.map(mark => mark.raid_event_id))
  const held = raids.filter(raid => markedIds.has(raid.id))

  const guildRaidDays = pickScheduleSource(expansion, settings)
  const schedules = new Map(teams.map(team => [team.id, guildRaidDays
    ? resolveTeamSchedule(guildRaidDays, team)
    : { id: team.id, raidDays: [], raidsPerWeek: 0 }]))
  const raidsPerWeek = guildRaidDays
    ? countBusiestTeamRaidDays(guildRaidDays, teams) ?? countTeamRaidDays(guildRaidDays, null)
    : undefined

  // The longest of the windows a raider can be scored over.
  const scoredFrom = [null, ...settings.combined_team_attendance ? [] : teams.map(team => team.rolling_weeks_override)]
    .map(teamRollingWeeksOverride => resolveAttendanceWindow({
      guildRollingWeeks: settings.rolling_attendance_weeks, teamRollingWeeksOverride, asOfDate: today, weekResetDay,
    }).fetchStart)
    .sort()[0]

  const byCharacter = <T extends { character_id: string | null }>(rows: readonly T[]) => {
    const grouped = new Map<string, T[]>()
    for (const row of rows) {
      if (!row.character_id) continue
      const own = grouped.get(row.character_id)
      if (own) own.push(row)
      else grouped.set(row.character_id, [row])
    }
    return grouped
  }
  const [marksOf, usesOf, teamsOf] = [byCharacter(marks), byCharacter(uses), byCharacter(teamMembers)]
  const rules = { weeksRequired: settings.vacation_weeks_required, maxBanked: settings.vacation_weeks_max_banked }

  const raiders = memberships.flatMap(membership => {
    const character = one(membership.character as CharacterRow | CharacterRow[] | null)
    if (!character) return []
    const ownUses = (usesOf.get(character.id) ?? []).sort((a, b) => a.week_start.localeCompare(b.week_start))
    const ownTeams = new Set((teamsOf.get(character.id) ?? []).map(member => member.raid_team_id))
    const results = judgeRaidWeeks({
      raids: held,
      records: marksOf.get(character.id) ?? [],
      teams: teams.filter(team => ownTeams.has(team.id)).flatMap(team => schedules.get(team.id) ?? []),
      combined: settings.combined_team_attendance,
      raidsPerWeek,
      weeklyMinimum: settings.weekly_attendance_minimum,
      weekResetDay,
    })
    const { banked, streak } = countVacationWeeks({
      results,
      uses: ownUses.map(use => ({ week_start: use.week_start, given_on: guildToday(expansion?.timezone, new Date(use.created_at)) })),
      rules, firstDay, today, weekResetDay,
    })
    const takenWeeks = new Set(ownUses.map(use => getResetWeekStart(use.week_start, weekResetDay)))
    return [{
      character_id: character.id,
      name: character.name,
      class_color: one(character.class)?.color_hex ?? null,
      // Below zero means a week they were given before they had banked it.
      banked: Math.max(0, banked),
      streak,
      taken: ownUses.filter(use => addWeeks(use.week_start, 1) > scoredFrom).map(({ id, week_start }) => ({ id, week_start })),
      missed: [...results]
        .filter(([week, result]) => result === 'missed' && week < thisWeek && addWeeks(week, 1) > scoredFrom && !takenWeeks.has(week))
        .map(([week]) => week).sort().reverse(),
    }]
  }).sort((a, b) => a.name.localeCompare(b.name))

  return { rules, this_week: thisWeek, raiders }
}
