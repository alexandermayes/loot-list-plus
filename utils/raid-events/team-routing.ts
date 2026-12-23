import { createHash } from 'crypto'
import { teamIdsByCharacter } from '@/domain/raid-team/membership'
import { resolveStatus } from '@/domain/scoring'
import type { createServiceRoleClient } from '@/utils/supabase/service-role'
import { selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { assignAttendees } from './assign-attendees'
import { isTeamRaidDay, loadTeamSchedule } from './team-schedule'

type Service = ReturnType<typeof createServiceRoleClient>

/**
 * Team-aware raid event routing.
 *
 * In a multi-team guild every raid night is modeled as one raid_event PER team
 * (raid_events.raid_team_id). Bulk writers (attendance import, loot awards) used
 * to dump every record onto a single arbitrary team's event, so members of the
 * other team(s) showed up absent / loot-less in their own team views.
 *
 * This routes each record to the event matching the *character's* team for that
 * night. Single-team / no-team guilds are left untouched.
 */

export interface GuildTeamRouting {
  /** The team of each character who is on exactly one. */
  charTeam: Map<string, string>
  /** Every team of each character who is on at least one (GH #619). */
  charTeams: Map<string, string[]>
  /** True when the guild has any team assignments, so it uses raid teams. */
  hasTeams: boolean
}

/**
 * Map characters to their raid teams, from the raid_team_members join table.
 *
 * Throws when the read fails. Treating that as a guild without teams would put
 * every record on a raid with no team.
 */
export async function getGuildTeamRouting(
  service: Service,
  guildId: string,
): Promise<GuildTeamRouting> {
  const rows = await selectAllPagesOrThrow('raid team members', (start, end) =>
    service
      .from('raid_team_members')
      .select('character_id, raid_team_id')
      .eq('guild_id', guildId)
      .order('id', { ascending: true })
      .range(start, end))

  const charTeams = teamIdsByCharacter(rows)
  const charTeam = new Map<string, string>()
  for (const [charId, teams] of charTeams) if (teams.length === 1) charTeam.set(charId, teams[0])

  return { charTeam, charTeams, hasTeams: rows.length > 0 }
}

/**
 * The event a record was marked on, when routing moves it to another team's
 * event for the same night. Only a bonus source changes anything.
 */
export interface RoutingSourceEvent {
  is_bonus: boolean
  notes: string | null
  /** The team the event belongs to, or null for a bonus day for every team. */
  raid_team_id: string | null
}

/**
 * The id of the bonus day routing creates for a team. Bonus events are exempt
 * from the unique index on (guild, date, team), so two requests at once (an
 * officer marking raiders quickly) would each insert one and split the marks.
 * With a fixed id the second insert hits the primary key instead.
 */
function routedBonusEventId(guildId: string, raidDate: string, teamId: string): string {
  const hex = createHash('sha256').update(`routed-bonus:${guildId}:${raidDate}:${teamId}`).digest('hex')
  // A version 8 (custom) UUID, variant 10xx.
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** The team's event that date, its bonus event first when preferBonus is set. */
async function findTeamEvent(
  service: Service,
  guildId: string,
  raidDate: string,
  teamId: string | null,
  preferBonus: boolean,
): Promise<string | null> {
  const lookUp = async (bonusOnly: boolean): Promise<string | null> => {
    let query = service
      .from('raid_events')
      .select('id')
      .eq('guild_id', guildId)
      .eq('raid_date', raidDate)
    if (bonusOnly) query = query.eq('is_bonus', true)
    query = teamId ? query.eq('raid_team_id', teamId) : query.is('raid_team_id', null)
    const { data } = await query.limit(1).maybeSingle()
    return data?.id ?? null
  }

  return (preferBonus ? await lookUp(true) : null) ?? lookUp(false)
}

/**
 * Find the raid_event for (guild, date, team), creating it if absent. A newly
 * created team event copies raid_tier_id from any sibling event already on that
 * date so the whole night stays on the same tier. Pass teamId=null for guilds
 * that don't use raid teams (the single null-team event for the night).
 *
 * Pass `source` when the record comes from an officer-created bonus raid day.
 * A team may hold a bonus event and a scheduled event on the same date, so a
 * bonus source looks for the team's bonus event first. When the team has no
 * event that date, what happens depends on the source:
 *
 * - The team was due to raid that day: a plain event, as for any other night.
 * - A bonus day for every team (no team): a bonus event for the team, with the
 *   source's notes. A plain event on a day the team does not raid is hidden by
 *   Raid Tracking's team view and dropped by attendance scoring, so marks made
 *   on a bonus day used to vanish there. A bonus day with no team already
 *   counts for every team, so this adds no extra raid to anyone's score.
 * - Another team's bonus day: null, so the record stays where it was marked.
 *   Giving the raider's team a scored day for one fill-in or one drop would
 *   count everyone else on that team as absent.
 */
export async function findOrCreateTeamEvent(
  service: Service,
  guildId: string,
  raidDate: string,
  teamId: string | null,
  source?: RoutingSourceEvent,
): Promise<string | null> {
  const fromBonus = source?.is_bonus === true

  const existing = await findTeamEvent(service, guildId, raidDate, teamId, fromBonus)
  if (existing) return existing

  let createBonus = false
  if (fromBonus && teamId) {
    const schedule = await loadTeamSchedule(service, guildId, teamId)
    if (!schedule || !isTeamRaidDay(schedule, raidDate)) {
      if (source.raid_team_id !== null) return null
      createBonus = true
    }
  }

  const { data: sibling } = await service
    .from('raid_events')
    .select('raid_tier_id')
    .eq('guild_id', guildId)
    .eq('raid_date', raidDate)
    .limit(1)
    .maybeSingle()

  const { data: created, error } = await service
    .from('raid_events')
    .insert({
      guild_id: guildId,
      raid_date: raidDate,
      raid_team_id: teamId,
      raid_tier_id: sibling?.raid_tier_id ?? null,
      ...(createBonus && teamId
        ? { id: routedBonusEventId(guildId, raidDate, teamId), is_bonus: true, notes: source?.notes ?? null }
        : {}),
    })
    .select('id')
    .single()

  // 23505: another request created the team's event first, so use that one.
  if (error?.code === '23505') {
    const winner = await findTeamEvent(service, guildId, raidDate, teamId, fromBonus)
    if (winner) return winner
  }

  if (error || !created) {
    console.error('findOrCreateTeamEvent failed:', { guildId, raidDate, teamId }, error)
    return null
  }
  return created.id
}

const RAID_NIGHT_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Normalises an award's date to a raid night date (YYYY-MM-DD), GH #295.
 * Takes strings only, uses the text before the first 'T' (so an ISO
 * timestamp such as the addon's UTC awardedAt gives its UTC date), and
 * requires a real calendar date. Anything else gives null.
 */
export function toRaidNightDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const datePart = value.split('T')[0].trim()
  const match = RAID_NIGHT_DATE_PATTERN.exec(datePart)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return null
  }
  return datePart
}

export type AwardRaidNightOutcome = 'linked' | 'no_date' | 'no_raid_night' | 'ambiguous'

export interface AwardRaidNightResult {
  raidEventId: string | null
  outcome: AwardRaidNightOutcome
}

/**
 * Picks the raid night an addon or companion award belongs to, from the
 * guild's raid_events on the award's date (GH #295 PD-04). Pure; the rules
 * mirror the raid-tracking import:
 *
 * - No-team guild: the null-team night, the one importAttendanceByTeam
 *   writes for a no-team guild. Else the only night that date. More than
 *   one night is ambiguous.
 * - Team guild, raider on one team: that team's night, as
 *   routeRecordsToTeamEvents routes a teamed record, or nothing. Never
 *   another team's night, and never the null-team night (the cross-team
 *   leak routeRecordsToTeamEvents exists to prevent).
 * - Team guild, raider on several teams (GH #619): the night they were marked
 *   present on, whichever team raided. Marked on none, or with two teams, is
 *   ambiguous. A night of their team is not enough: the award can arrive before
 *   the night they were really on, and a linked award is never moved.
 * - Team guild, raider on no team (unmatched name or unassigned):
 *   routeRecordsToTeamEvents leaves such a record where the officer put it, and
 *   with no officer here the only safe pick is the only night that date. Two or
 *   more is ambiguous.
 *
 * raid_events.raid_tier_id is deliberately not used: the unique index
 * allows one night per guild, date and team anyway, and the column holds
 * the phase's active tier (set by /api/raid-events/ensure), not the raid
 * that was actually run, so it would wrongly reject AQ40 awards on an
 * AQ20-tagged night.
 */
export function pickAwardRaidEvent(
  events: ReadonlyArray<{ id: string; raid_team_id: string | null }>,
  routing: {
    hasTeams: boolean
    teamIds: readonly string[]
    /** Raid event id -> whether the raider was there. Only read for a raider on several teams. */
    presence?: ReadonlyMap<string, boolean>
  },
): AwardRaidNightResult {
  if (events.length === 0) return { raidEventId: null, outcome: 'no_raid_night' }

  if (!routing.hasTeams) {
    const nullTeam = events.find(e => e.raid_team_id === null)
    if (nullTeam) return { raidEventId: nullTeam.id, outcome: 'linked' }
    if (events.length === 1) return { raidEventId: events[0].id, outcome: 'linked' }
    return { raidEventId: null, outcome: 'ambiguous' }
  }

  if (routing.teamIds.length > 0) {
    const nights = events.filter(e => e.raid_team_id !== null && routing.teamIds.includes(e.raid_team_id))
    if (routing.teamIds.length > 1) {
      const attended = events.filter(e => routing.presence?.get(e.id) === true)
      if (attended.length > 0 && attended.every(e => e.raid_team_id === attended[0].raid_team_id)) {
        return { raidEventId: attended[0].id, outcome: 'linked' }
      }
      return { raidEventId: null, outcome: attended.length > 0 || nights.length > 0 ? 'ambiguous' : 'no_raid_night' }
    }
    if (nights.length === 0) return { raidEventId: null, outcome: 'no_raid_night' }
    return { raidEventId: nights[0].id, outcome: 'linked' }
  }

  if (events.length === 1) return { raidEventId: events[0].id, outcome: 'linked' }
  return { raidEventId: null, outcome: 'ambiguous' }
}

/** Character id -> raid event id -> whether they were there. */
export type RaiderPresence = Map<string, Map<string, boolean>>

/**
 * For each raider, whether they were at each of the given raids. A raid is left
 * out when nothing says so either way: no record, a sign-up only, or benched.
 */
export async function loadRaiderPresence(
  service: Service,
  raidEventIds: string[],
  characterIds: string[],
): Promise<RaiderPresence> {
  const { data, error } = await service
    .from('attendance_records')
    .select('character_id, raid_event_id, status, attended, was_late, was_benched, no_call_no_show, signed_up, is_excused')
    .in('raid_event_id', raidEventIds)
    .in('character_id', characterIds)
  if (error) throw new Error(`Failed to read attendance for awards: ${error.message}`)

  const presence: RaiderPresence = new Map()
  for (const record of data ?? []) {
    if (!record.character_id || !record.raid_event_id) continue
    const status = resolveStatus(record)
    if (status === 'signed_up' || status === 'benched') continue
    const raids = presence.get(record.character_id) ?? new Map<string, boolean>()
    raids.set(record.raid_event_id, status === 'attended' || status === 'late')
    presence.set(record.character_id, raids)
  }
  return presence
}

/**
 * Finds (never creates) the guild's raid night for an addon or companion
 * award (GH #295, OD-1). The raid_events query always filters by guild_id,
 * so a linked raid_event_id always belongs to the award's guild and passes
 * the #313 loot_history trigger; another guild's night on the same date is
 * never seen (D-05). Team rules come from getGuildTeamRouting, via
 * pickAwardRaidEvent.
 *
 * An invalid date gives 'no_date' with no query. No night that date gives
 * 'no_raid_night' with no team query. A raid_events query error throws;
 * callers save the award unlinked rather than fail it (PD-05).
 */
export async function findAwardRaidEvent(
  service: Service,
  guildId: string,
  rawDate: unknown,
  characterId: string | null,
): Promise<AwardRaidNightResult> {
  const date = toRaidNightDate(rawDate)
  if (!date) return { raidEventId: null, outcome: 'no_date' }

  const { data: events, error } = await service
    .from('raid_events')
    .select('id, raid_team_id')
    .eq('guild_id', guildId)
    .eq('raid_date', date)
    // A team can hold two raids on one date. The same one is picked every time.
    .order('id', { ascending: true })

  if (error) {
    throw new Error(`Failed to look up raid nights for award: ${error.message}`)
  }

  const nights = (events ?? []) as Array<{ id: string; raid_team_id: string | null }>
  if (nights.length === 0) return { raidEventId: null, outcome: 'no_raid_night' }

  const { charTeams, hasTeams } = await getGuildTeamRouting(service, guildId)
  const teamIds = characterId ? charTeams.get(characterId) ?? [] : []
  const presence = characterId && teamIds.length > 1
    ? (await loadRaiderPresence(service, nights.map(night => night.id), [characterId])).get(characterId)
    : undefined
  return pickAwardRaidEvent(nights, { hasTeams, teamIds, presence })
}

/**
 * A mark the addon (2.1 and later) can put on a raider for a night. They
 * are stored exactly as Raid Tracking stores the matching cell
 * (app/(app)/raid-tracking/_client.tsx, through POST /api/attendance/bulk
 * and resolveStatus):
 *
 * - late: attended, was_late, status 'late'.
 * - left_early: the same row as late. attendance_records has no left-early
 *   column; the late or early penalty (late_early_penalty_*) reads was_late
 *   for both.
 * - benched: not attended, was_benched, status 'benched' (Raid Tracking's
 *   Standby cell). Scoring credits a benched raider like one who attended.
 * - excused: not attended, is_excused, status 'excused'. Scoring leaves the
 *   raid out of the raider's total.
 *
 * Every other flag of a marked row is false, as a Raid Tracking cell sets it.
 */
export type AttendanceMark = 'late' | 'left_early' | 'benched' | 'excused'

const ATTENDANCE_MARKS: ReadonlySet<string> = new Set<AttendanceMark>(['late', 'left_early', 'benched', 'excused'])

/**
 * Reads an attendance record's marks ({ name: mark }) into lowercased name
 * -> mark. Unknown marks, non-string values and a value that is not an
 * object are ignored.
 */
export function parseAttendanceMarks(raw: unknown): Map<string, AttendanceMark> {
  const marks = new Map<string, AttendanceMark>()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return marks
  for (const [name, mark] of Object.entries(raw as Record<string, unknown>)) {
    const key = name.trim().toLowerCase()
    if (key && typeof mark === 'string' && ATTENDANCE_MARKS.has(mark)) marks.set(key, mark as AttendanceMark)
  }
  return marks
}

/** The attendance columns a night's import writes for one raider (signed_up aside). */
function attendanceFlags(attendedInRoster: boolean, mark: AttendanceMark | undefined) {
  switch (mark) {
    case 'late':
    case 'left_early':
      return { attended: true, was_late: true, was_benched: false, is_excused: false, no_call_no_show: false, status: 'late' }
    case 'benched':
      return { attended: false, was_late: false, was_benched: true, is_excused: false, no_call_no_show: false, status: 'benched' }
    case 'excused':
      return { attended: false, was_late: false, was_benched: false, is_excused: true, no_call_no_show: false, status: 'excused' }
    default:
      // Unmarked: the columns the import always wrote, and nothing else.
      return { attended: attendedInRoster, status: attendedInRoster ? 'attended' : 'absent' }
  }
}

interface TeamNight {
  /** The guild's team raids that date. */
  raidEventIds: string[]
  /** Everyone marked as attending them, by team. */
  attendedByTeam: Map<string, Set<string>>
}

/** What is already saved for the guild's team raids on a date. */
async function loadTeamNight(service: Service, guildId: string, raidDate: string): Promise<TeamNight> {
  const { data: events, error } = await service
    .from('raid_events')
    .select('id, raid_team_id')
    .eq('guild_id', guildId)
    .eq('raid_date', raidDate)
  if (error) throw new Error(`Failed to read raids on ${raidDate}: ${error.message}`)

  const teamOfEvent = new Map<string, string>()
  for (const event of events ?? []) if (event.raid_team_id) teamOfEvent.set(event.id, event.raid_team_id)
  const attendedByTeam = new Map<string, Set<string>>()
  const raidEventIds = [...teamOfEvent.keys()]
  if (raidEventIds.length === 0) return { raidEventIds, attendedByTeam }

  const rows = await selectAllPagesOrThrow(`attendance on ${raidDate}`, (start, end) =>
    service
      .from('attendance_records')
      .select('raid_event_id, character_id')
      .in('raid_event_id', raidEventIds)
      .eq('attended', true)
      .order('id', { ascending: true })
      .range(start, end))
  for (const { raid_event_id, character_id } of rows) {
    const teamId = raid_event_id && teamOfEvent.get(raid_event_id)
    if (!teamId || !character_id) continue
    attendedByTeam.set(teamId, (attendedByTeam.get(teamId) ?? new Set()).add(character_id))
  }
  return { raidEventIds, attendedByTeam }
}

/**
 * Takes back the absences an earlier import wrote for raiders who turned out to
 * be with another of their teams that night. Only a row that says nothing else
 * goes: one an officer saved (modified_by) or with a sign-up on it stays.
 */
async function removeImportedAbsences(service: Service, raidEventIds: string[], characterIds: string[]): Promise<void> {
  if (raidEventIds.length === 0 || characterIds.length === 0) return
  const { error } = await service
    .from('attendance_records')
    .delete()
    .in('raid_event_id', raidEventIds)
    .in('character_id', characterIds)
    .eq('status', 'absent')
    .eq('signed_up', false)
    .is('modified_by', null)
  if (error) throw new Error(`Failed to remove absences for raiders on another team: ${error.message}`)
}

/**
 * Picks between teams that have equally many of the night's attendees on their
 * roster: the one these players are already marked with, then one nobody is
 * marked with yet, so a second group on the same night does not land on the
 * first group's raid. Then a team scheduled that day, then the guild's team
 * order.
 */
async function pickTiedTeam(
  service: Service,
  guildId: string,
  raidDate: string,
  teamIds: string[],
  attendees: ReadonlySet<string>,
  attendedByTeam: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<string> {
  const { data: teams, error } = await service
    .from('raid_teams')
    .select('id')
    .eq('guild_id', guildId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw new Error(`Failed to read raid teams: ${error.message}`)
  const order = (teams ?? []).map(team => team.id)

  const ranked = await Promise.all(teamIds.map(async teamId => {
    const marked = [...(attendedByTeam.get(teamId) ?? [])]
    const same = marked.filter(charId => attendees.has(charId)).length
    const schedule = await loadTeamSchedule(service, guildId, teamId)
    return {
      teamId,
      group: marked.length === 0 ? 1 : same * 2 > marked.length ? 0 : 2,
      unscheduled: schedule && isTeamRaidDay(schedule, raidDate) ? 0 : 1,
      position: order.includes(teamId) ? order.indexOf(teamId) : order.length,
    }
  }))
  ranked.sort((a, b) => a.group - b.group || a.unscheduled - b.unscheduled || a.position - b.position)
  return ranked[0].teamId
}

/**
 * Import a night's attendance, routed by team. Given the night's date and the
 * full active roster (charId + lowercased name), writes each raider's
 * attended/absent record onto THEIR team's event for the date (creating it if
 * needed). Only teams that fielded an attendee get an event + absent marks;
 * a raider marked late or left_early counts as an attendee.
 *
 * A raider on several teams (GH #619) is recorded with one of them, chosen by
 * assignAttendees, and gets no row for the others. When they did not come they
 * are absent on each of their teams that raided, unless they are already marked
 * as attending a raid that date. When they did come, an absence an earlier
 * import wrote for them that date is taken back. So each team can be imported on
 * its own, in either order.
 *
 * `marks` (lowercased name -> mark, see AttendanceMark) sets late, left
 * early, benched and excused rows the way Raid Tracking stores them. A
 * benched or excused raider is written whether or not they are in
 * attendedSet. Unmarked raiders get the same columns as before.
 *
 * signed_up is written only when the import creates the row (false). A row
 * that already exists, from a Raid-Helper import or an officer's sign-up
 * mark, keeps its signed_up, so the sign-up credit is not lost.
 *
 * Used by the addon import routes, which start from a raid date rather than an
 * existing raid_event_id. Non-team guilds get a single null-team event.
 *
 * Returns the affected event ids plus attended/absent counts (for callers that
 * surface them, e.g. the addon response). A raider counts as attended when
 * the row's attended column is true.
 */
export async function importAttendanceByTeam(
  service: Service,
  guildId: string,
  raidDate: string,
  members: Array<{ charId: string; name: string }>,
  attendedSet: Set<string>,
  marks: ReadonlyMap<string, AttendanceMark> = new Map(),
): Promise<{ eventIds: string[]; attendedCount: number; absentCount: number }> {
  let attendedCount = 0
  let absentCount = 0

  const presentSet = new Set(attendedSet)
  for (const [name, mark] of marks) {
    if (mark === 'late' || mark === 'left_early') presentSet.add(name)
  }

  const writeRoster = async (eventId: string, roster: Array<{ charId: string; name: string }>) => {
    // Rows already on the night keep their signed_up (see above). Bounded by
    // one night's records, far below the 1000-row cap.
    const { data: existingRows, error: existingError } = await service
      .from('attendance_records')
      .select('character_id')
      .eq('raid_event_id', eventId)
    if (existingError) {
      throw new Error(`Failed to read attendance for raid event ${eventId}: ${existingError.message}`)
    }
    const existing = new Set((existingRows ?? []).map(r => r.character_id as string | null))

    for (const m of roster) {
      const flags = attendanceFlags(attendedSet.has(m.name), marks.get(m.name))
      const update = () => service
        .from('attendance_records')
        .update(flags)
        .eq('raid_event_id', eventId)
        .eq('character_id', m.charId)
      let { error } = existing.has(m.charId)
        ? await update()
        : await service
            .from('attendance_records')
            .insert({ raid_event_id: eventId, character_id: m.charId, signed_up: false, ...flags })
      // 23505: the row was created meanwhile, so update it and keep its signed_up.
      if (error?.code === '23505') ({ error } = await update())
      if (error) { console.error(`Failed to write attendance for ${m.name}:`, error); continue }
      if (flags.attended) attendedCount++; else absentCount++
    }
  }

  const { charTeams, hasTeams } = await getGuildTeamRouting(service, guildId)

  if (!hasTeams) {
    const eventId = await findOrCreateTeamEvent(service, guildId, raidDate, null)
    if (!eventId) return { eventIds: [], attendedCount: 0, absentCount: 0 }
    await writeRoster(eventId, members)
    return { eventIds: [eventId], attendedCount, absentCount }
  }

  // Members on no team are left out: never force them onto a wrong or null-team event.
  const teamed = members.flatMap(m => {
    const teamIds = charTeams.get(m.charId)
    return teamIds ? [{ ...m, teamIds }] : []
  })
  const attendees = teamed.filter(m => presentSet.has(m.name))
  const attendeeIds = new Set(attendees.map(m => m.charId))
  const { raidEventIds: savedEventIds, attendedByTeam }: TeamNight = teamed.some(m => m.teamIds.length > 1)
    ? await loadTeamNight(service, guildId, raidDate)
    : { raidEventIds: [], attendedByTeam: new Map() }
  const { raidedTeamIds, teamOf } = await assignAttendees(
    attendees,
    tied => pickTiedTeam(service, guildId, raidDate, tied, attendeeIds, attendedByTeam),
    attendedByTeam,
  )

  const belongsWith = (m: (typeof teamed)[number], teamId: string): boolean => {
    const assigned = teamOf.get(m.charId)
    if (assigned) return assigned === teamId
    if (!m.teamIds.includes(teamId)) return false
    if (m.teamIds.length === 1) return true
    const mark = marks.get(m.name)
    if (mark === 'benched') return teamId === raidedTeamIds.find(raided => m.teamIds.includes(raided))
    return mark === 'excused' || ![...attendedByTeam.values()].some(attended => attended.has(m.charId))
  }

  const eventIds: string[] = []
  for (const teamId of raidedTeamIds) {
    const eventId = await findOrCreateTeamEvent(service, guildId, raidDate, teamId)
    if (!eventId) continue
    await writeRoster(eventId, teamed.filter(m => belongsWith(m, teamId)))
    eventIds.push(eventId)
  }

  if (eventIds.length > 0) {
    const cameOnSeveralTeams = attendees.filter(m =>
      m.teamIds.length > 1 && attendanceFlags(attendedSet.has(m.name), marks.get(m.name)).attended)
    await removeImportedAbsences(service, savedEventIds, cameOnSeveralTeams.map(m => m.charId))
  }

  return { eventIds, attendedCount, absentCount }
}

/**
 * Rewrite each record's `raid_event_id` to the event matching that character's
 * team for the night. Mutates records in place and returns them.
 *
 * - No-op for guilds without raid teams.
 * - Records without a character_id, or whose character has no known team, are
 *   left untouched (we never route a raider onto a null-team event, which is the
 *   exact cross-team leak we're fixing).
 * - A record already on an event of the character's own team stays there. A
 *   team can hold a scheduled event and a bonus event on one date, and the
 *   officer chose which one to mark.
 * - A character on several teams is never moved off a raid an officer picked
 *   (GH #619). On a raid of one of their teams the officer chose which, and on
 *   any other raid nothing says which of their teams it was for. A raid nobody
 *   picked (raid_event_guessed) follows the addon's rule instead: the raid that
 *   night they are marked present at, or no raid (see pickAwardRaidEvent).
 * - The date is taken from the record's *current* raid_event_id, so loot and
 *   attendance both anchor to the real raid night regardless of awarded_date.
 * - A record marked on a bonus day for every team moves to the team's bonus day
 *   for that date, so it stays visible and scored. One marked on another team's
 *   bonus day moves only when the raider's own team raids that date, and stays
 *   put otherwise (see findOrCreateTeamEvent).
 */
export async function routeRecordsToTeamEvents<
  T extends { raid_event_id?: string | null; character_id?: string | null; raid_event_guessed?: unknown },
>(service: Service, guildId: string, records: T[]): Promise<T[]> {
  const { charTeam, charTeams, hasTeams } = await getGuildTeamRouting(service, guildId)
  if (!hasTeams) return records

  // Resolve date, team and bonus flag for every distinct incoming event.
  const eventIds = [...new Set(records.map(r => r.raid_event_id).filter((id): id is string => !!id))]
  if (eventIds.length === 0) return records
  const { data: events } = await service
    .from('raid_events')
    .select('id, raid_date, raid_team_id, is_bonus, notes')
    .in('id', eventIds)
  const sourceByEvent = new Map(
    (events ?? []).map(e => [
      e.id as string,
      {
        raid_date: e.raid_date as string,
        raid_team_id: (e.raid_team_id as string | null) ?? null,
        is_bonus: e.is_bonus === true,
        notes: (e.notes as string | null) ?? null,
      },
    ]),
  )

  const targetCache = new Map<string, string | null>() // `${date}|${team}|${source kind}` -> eventId

  for (const r of records) {
    if (!r.character_id || !r.raid_event_id) continue
    const team = charTeam.get(r.character_id)
    const source = sourceByEvent.get(r.raid_event_id)
    if (!team) {
      // Unknown, unassigned or on several teams: leave where the caller put it,
      // unless they are on several teams and nobody chose the raid.
      if (r.raid_event_guessed === true && charTeams.has(r.character_id)) {
        r.raid_event_id = (await findAwardRaidEvent(service, guildId, source?.raid_date, r.character_id)).raidEventId
      }
      continue
    }
    if (!source?.raid_date) continue
    if (source.raid_team_id === team) continue // already on this team's event

    const sourceKind = !source.is_bonus ? 'scheduled' : source.raid_team_id === null ? 'bonus' : 'team-bonus'
    const key = `${source.raid_date}|${team}|${sourceKind}`
    let target = targetCache.get(key)
    if (target === undefined) {
      target = await findOrCreateTeamEvent(
        service,
        guildId,
        source.raid_date,
        team,
        source.is_bonus ? source : undefined,
      )
      targetCache.set(key, target)
    }
    if (target) r.raid_event_id = target
  }

  return records
}
