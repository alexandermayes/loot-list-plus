import { NextRequest, NextResponse } from 'next/server'
import { authenticateAddonRequest, authorizeAddonGuild } from '@/lib/addon/sync-tokens'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { trackApiError } from '@/utils/analytics/server'
import { getAttendanceWindowEnd, guildToday, resolveActiveRaiderModifiers } from '@/domain/scoring'
import { withFactionVariants } from '@/domain/loot/faction-item-aliases'
import { buildMemberRankedItems, fetchReceivedCounts, inExportExpansion } from '@/lib/addon/member-ranked-items'
import { isNeedRow } from '@/domain/loot/item-identity'
import { createNeedSkipScope, noteNeedSkipped } from '@/lib/loot/need-skip'
import { withoutLootStyle } from '@/lib/addon/without-loot-style'
import { ADDON_ATTENDANCE_COLUMNS, addonAttendanceStart, raiderOnNoTeam, summarizeAddonAttendance, teamsByCharacterId, type AddonAttendance } from '@/lib/addon/attendance-summary'
import { readVacationWeeks } from '@/lib/attendance/vacation-weeks'
import { pickScheduleSource, type RaidScheduleRow } from '@/domain/raid-team/pick-schedule-source'
import { buildAddonReserveRuns } from '@/lib/addon/reserve-runs-export'
import { buildAddonHistory } from '@/lib/addon/loot-history-export'

/**
 * GET /api/addon/guild-data
 *
 * Bulk fetch all data needed by the addon in JSON format.
 * Used by the companion desktop app for auto-sync.
 *
 * Query params:
 * - guild_id: Required
 *
 * Auth: Session cookie or Bearer sync token scoped to guild_id (GH #300)
 *
 * members[].items leave out removed list rows (FU-3 of #331, #293) and send
 * each raider's ranks best last (buildMemberRankedItems), so the companion's
 * last-wins collapse keeps the best rank. One listed entry per award of the
 * item to the raider is left out too, best rank first, as on the master
 * sheet and in the Gargul export (FU-C of 261001-tv5). members[].items
 * merge every approved list the raider has in the exported expansion
 * (GH #355); lists with no expansion_id still go out.
 *
 * Every read checks its PostgREST error. A failed read, the loot history read
 * behind the receive skip included, answers 500 { error: 'Internal server
 * error' } rather than a list that looks complete but is not (FIX-02, owner
 * decision 7). A missing guild_settings row, an absent BLP or priority row, or
 * a guild with no active expansion is not an error: those answer 200 with
 * empty values.
 *
 * Addon 2.1 adds reserveRuns (only with reserve access) and history, built
 * by the same helpers as GET /api/addon/export-string, so the companion and
 * the paste string carry the same values.
 */

/** Unwraps a PostgREST result, throwing into the route's catch (500 plus trackApiError) on error. */
function readOrThrow<T>(label: string, result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Failed to read ${label}: ${result.error.message}`)
  return result.data
}

/** readOrThrow for list reads: with the error ruled out, a null list can only be empty. */
function readRowsOrThrow<T>(label: string, result: { data: T[] | null; error: { message: string } | null }): T[] {
  return readOrThrow(label, result) ?? []
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateAddonRequest(request)
    if (!auth.ok) return auth.response

    const guildId = request.nextUrl.searchParams.get('guild_id')
    if (!guildId) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    // One scope per request: a need ranking or need BLP row that reaches this
    // route is skipped and warned about once (D-16).
    const needSkip = createNeedSkipScope('addon-guild-data')

    const supabase = createTypedServiceRoleClient()

    // Officer check plus sync-token guild scope (GH #300 D-02)
    const access = await authorizeAddonGuild(supabase, auth.principal, guildId)
    if (!access.ok) return access.response

    // Fetch guild info. maybeSingle: a missing guild is a 404, a failed read a 500.
    const guild = readOrThrow(
      'guilds',
      await supabase.from('guilds').select('id, name, active_expansion_id, subscription_tier').eq('id', guildId).maybeSingle(),
    )

    if (!guild) {
      return NextResponse.json({ error: 'Guild not found' }, { status: 404 })
    }

    // Fetch all data in parallel. A guild with no active expansion has no
    // expansion or tiers to read (expansion null, tiers []), and a guild with
    // no guild_settings row simply has no settings (maybeSingle, Pitfall 4).
    const activeExpansionId = guild.active_expansion_id
    const [
      settingsResult,
      expansionResult,
      raidTiersResult,
      membershipsResult,
      receivedCounts,
      guildTeamsResult,
    ] = await Promise.all([
      supabase.from('guild_settings').select('*').eq('guild_id', guildId).maybeSingle(),
      activeExpansionId
        ? supabase.from('expansions').select('id, name, current_phase, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, raid_start_date, timezone').eq('id', activeExpansionId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      activeExpansionId
        ? supabase.from('raid_tiers').select('id, name, phase').eq('expansion_id', activeExpansionId).order('phase')
        : Promise.resolve({ data: [], error: null }),
      supabase.from('character_guild_memberships').select(`
        character_id, role, membership_status, joined_at,
        characters (id, name, wow_classes (name, color_hex), spec:class_specs (id, name))
      `).eq('guild_id', guildId).eq('is_active', true),
      fetchReceivedCounts(supabase, guildId),
      supabase.from('raid_teams').select('id, raid_days_override, rolling_weeks_override').eq('guild_id', guildId),
    ])

    const settingsRow = readOrThrow('guild_settings', settingsResult)
    const settings = settingsRow ? withoutLootStyle(settingsRow) : null
    const expansion = readOrThrow('expansions', expansionResult)
    // The guild's date, as the website reads it: the active expansion's time
    // zone, not this server's UTC clock, where a US Monday evening is already
    // the Tuesday reset. It dates both the attendance window and the bonuses.
    const today = guildToday(expansion?.timezone)
    const raidTiers = readRowsOrThrow('raid_tiers', raidTiersResult)
    const memberships = readRowsOrThrow('character_guild_memberships', membershipsResult)
    const guildTeams = readRowsOrThrow('raid_teams', guildTeamsResult)
    // Owner decision 7: a failed received-count read is a 500 like every other
    // read, so members[].items never go out without the receive skip.
    if (receivedCounts === null) {
      throw new Error('Failed to read loot_history for the receive skip')
    }

    const raidTierIds = raidTiers.map(rt => rt.id)
    const attendanceStart = addonAttendanceStart({ guild, settings, guildTeams, today, raidStartDate: expansion?.raid_start_date })
    const attendanceEnd = getAttendanceWindowEnd(today, settings?.week_reset_day)

    // Fetch items, submissions, BLP, priorities and events in parallel.
    // Priorities are filtered by guild and raid tier, never by the full item
    // id list (URL length, Pitfall 3); an empty tier list reads nothing.
    //
    // Every table that can pass 1000 rows is paged (the server caps one
    // response at max_rows = 1000, so a single read would cut a large guild's
    // list with a 200). Each page orders by a unique column, or a column list
    // ending in one, so no row is skipped or repeated between pages.
    // raid_tiers, character_guild_memberships and raid_team_members stay single
    // reads: they are bounded by query shape or by one guild's registered
    // characters.
    const [lootItems, submissions, blpRows, priorityRows, raidEvents] = await Promise.all([
      // OD-01 (GH #290): loot_items has no `slot` column (it's `item_slot`,
      // matching export-string's route). Selecting `slot` made PostgREST
      // reject this whole query, so `items` was always []. The output key
      // stays `slot` — the companion's GuildData type reads that name.
      // Ordered by name (the items' display order), then id to break ties.
      raidTierIds.length === 0
        ? Promise.resolve([])
        : selectAllPagesOrThrow('loot_items', (start, end) =>
            supabase.from('loot_items').select('id, name, wowhead_id, boss_name, item_slot, item_type, classification, raid_tier_id')
              .in('raid_tier_id', raidTierIds)
              // D-14: the companion keys items by String(wowhead_id), so a need
              // row (null wowhead_id) would collide every need on 'null'.
              .eq('kind', 'item')
              .order('name', { ascending: true }).order('id', { ascending: true })
              .range(start, end)),
      // Oldest first, then id, so pages neither skip nor repeat a row and
      // buildMemberRankedItems, which merges every approved list in the
      // exported expansion (GH #355), breaks rank ties in a stable read order
      // (the read had no ORDER BY before).
      selectAllPagesOrThrow('loot_submissions', (start, end) =>
        supabase.from('loot_submissions').select(`
          id, character_id, expansion_id, phase, status,
          loot_submission_items (loot_item_id, rank, slot, removed_at, loot_items (wowhead_id, kind))
        `).eq('guild_id', guildId).eq('status', 'approved')
          .order('created_at', { ascending: true }).order('id', { ascending: true })
          .range(start, end)),
      // FIX-02: the table is blp_tracking (guild_id, character_id, loot_item_id, times_passed).
      selectAllPagesOrThrow('blp_tracking', (start, end) =>
        supabase.from('blp_tracking').select('character_id, loot_item_id, times_passed, loot_items (kind)')
          .eq('guild_id', guildId)
          .order('id', { ascending: true })
          .range(start, end)),
      raidTierIds.length === 0
        ? Promise.resolve([])
        : selectAllPagesOrThrow('guild_item_priorities', (start, end) =>
            supabase.from('guild_item_priorities')
              .select('item_id, role_priorities, class_priorities, character_priorities, priority_bonuses, loot_items (kind)')
              .eq('guild_id', guildId).in('raid_tier_id', raidTierIds)
              .order('id', { ascending: true })
              .range(start, end)),
      // Only the raids in the attendance window, without the in-progress reset
      // week, so the addon's score preview matches the web. `computeAttendance`
      // already enforces this on the web side; the addon consumes a
      // pre-summarized payload, so the filter has to happen here before we
      // count and emit records.
      selectAllPagesOrThrow('raid_events', (start, end) =>
        supabase.from('raid_events').select('id, raid_date, raid_team_id, is_bonus')
          .eq('guild_id', guildId).eq('is_skipped', false)
          .gte('raid_date', attendanceStart.earliest).lte('raid_date', attendanceEnd)
          .order('raid_date', { ascending: false }).order('id', { ascending: true })
          .range(start, end)),
    ])

    // 28 events by 40 raiders is already 1120 rows, past the server cap, so
    // this read is paged too, and split so the raid ids fit in the request URL.
    // No events in the window means nothing to read.
    const attendanceRecords = (await Promise.all(chunkIds(raidEvents.map(e => e.id)).map(ids =>
      selectAllPagesOrThrow('attendance_records', (start, end) =>
        supabase
          .from('attendance_records')
          .select(ADDON_ATTENDANCE_COLUMNS)
          .in('raid_event_id', ids)
          .order('id', { ascending: true })
          .range(start, end))))).flat()

    // Team membership per character — drives team-aware totalRaids
    const teamMembers = await selectAllPagesOrThrow('raid_team_members', (start, end) =>
      supabase
        .from('raid_team_members')
        .select('character_id, raid_team_id, raid_teams(raid_days_override, schedule_history, sort_order)')
        .eq('guild_id', guildId)
        .order('id', { ascending: true })
        .range(start, end))
    const guildRaidDays = pickScheduleSource(expansion, settings as RaidScheduleRow | null)
    const teams = teamsByCharacterId(teamMembers, guildRaidDays)
    const noTeam = raiderOnNoTeam(guildTeams, guildRaidDays)

    // Build raid name lookup
    const raidNameMap: Record<string, string> = {}
    for (const rt of raidTiers) {
      raidNameMap[rt.id] = rt.name
    }

    // Build items. Mirrored under the other faction's id (GH #290): the
    // companion and addon key items and member ranks by exact wowhead_id
    // (see withFactionVariants' doc comment), so a Horde-looted quest head
    // needs its own entry alongside the catalog's Alliance row.
    const items = withFactionVariants(lootItems.map(item => ({
      id: item.id,
      name: item.name,
      wowhead_id: item.wowhead_id,
      boss_name: item.boss_name,
      raid_name: (item.raid_tier_id ? raidNameMap[item.raid_tier_id] : undefined) || 'Unknown',
      classification: item.classification,
      slot: item.item_slot,
      item_type: item.item_type,
    })))

    // Build submission lookup: only the active expansion's lists (plus lists
    // with no expansion_id), merged per raider (GH #355), removed rows out,
    // best rank last, faction mirrors (see lib/addon/member-ranked-items.ts)
    // Rows without a character cannot belong to a member, so leaving them out
    // changes no output (members only look up real ids).
    const submissionsByChar = buildMemberRankedItems(
      inExportExpansion(
        submissions.filter((sub): sub is typeof sub & { character_id: string } => sub.character_id !== null),
        guild.active_expansion_id,
      ),
      receivedCounts,
      needSkip,
    )

    // Build members
    interface CharData { id: string; name: string; wow_classes: { name: string; color_hex: string } | { name: string; color_hex: string }[]; spec: { id: string; name: string; role: string } | { id: string; name: string; role: string }[] | null }
    const members = memberships.map(m => {
      const char = (Array.isArray(m.characters) ? m.characters[0] : m.characters) as CharData | undefined
      if (!char) return null
      const wowClass = Array.isArray(char.wow_classes) ? char.wow_classes[0] : char.wow_classes
      const spec = Array.isArray(char.spec) ? char.spec[0] : char.spec
      return {
        character_id: m.character_id,
        name: char.name,
        class_token: wowClass?.name?.toUpperCase().replace(/\s/g, '') || 'UNKNOWN',
        class_color: wowClass?.color_hex || '#ffffff',
        spec_name: spec?.name || null,
        spec_id: spec?.id || null,
        role: spec?.role || null,
        guild_role: m.role,
        membership_status: m.membership_status || 'full',
        items: submissionsByChar[m.character_id] || [],
      }
    }).filter(Boolean)

    // Build priorities
    // D-03: officer prio does not apply to a need row, so a need-row priority
    // never reaches the companion whatever route wrote it (T-04-07-03). Dropped
    // after the read, as GET /api/prio-list does, and counted like a need BLP row.
    const priorities: Record<string, unknown> = {}
    let needPrioritySkipped = 0
    for (const p of priorityRows) {
      if (isNeedRow(p.loot_items)) {
        needPrioritySkipped += 1
        continue
      }
      // Output key stays the loot item id (guild_item_priorities.item_id).
      priorities[p.item_id] = {
        role_priorities: p.role_priorities || {},
        class_priorities: p.class_priorities || {},
        character_priorities: p.character_priorities || {},
        priority_bonuses: p.priority_bonuses || { role: 5, class: 3, character: 2 },
      }
    }
    noteNeedSkipped(needSkip, needPrioritySkipped)

    // Build BLP
    // A need row's BLP never goes out (D-14), whatever expansion it belongs to.
    const blp: Record<string, Record<string, number>> = {}
    let needBlpSkipped = 0
    for (const b of blpRows) {
      if (isNeedRow(b.loot_items)) {
        needBlpSkipped += 1
        continue
      }
      if (!blp[b.character_id]) blp[b.character_id] = {}
      blp[b.character_id][b.loot_item_id] = b.times_passed
    }
    noteNeedSkipped(needSkip, needBlpSkipped)

    // Build attendance: per-character totalRaids resolved via the same
    // team-aware dedup as the web engine, so the addon's in-game score
    // preview matches the website.
    type AttendanceRow = (typeof attendanceRecords)[number] & { raid_event_id: string }
    const recordsByCharacter = new Map<string, AttendanceRow[]>()
    for (const rec of attendanceRecords) {
      // The read filters raid_event_id with .in(), so a null id cannot occur;
      // the guard only narrows the type.
      if (!rec.character_id || !rec.raid_event_id) continue
      const arr = recordsByCharacter.get(rec.character_id) ?? []
      arr.push({ ...rec, raid_event_id: rec.raid_event_id })
      recordsByCharacter.set(rec.character_id, arr)
    }
    const joinedAt = new Map(memberships.map(m => [m.character_id, m.joined_at]))
    const characterIds = new Set<string>([
      ...memberships.map(m => m.character_id),
      ...recordsByCharacter.keys(),
    ])
    const allEvents = raidEvents
    const attendance: Record<string, AddonAttendance> = {}
    const vacationWeeks = await readVacationWeeks(supabase, guildId, settings)
    const markedRaidIds = new Set(attendanceRecords.flatMap(rec => rec.raid_event_id ?? []))
    for (const cid of characterIds) {
      const joined = joinedAt.get(cid)
      attendance[cid] = summarizeAddonAttendance({
        events: allEvents,
        start: attendanceStart,
        markedRaidIds,
        records: recordsByCharacter.get(cid) ?? [],
        teams: teams.get(cid) ?? [noTeam],
        memberJoinedAt: joined ? guildToday(expansion?.timezone, new Date(joined)) : undefined,
        vacationWeeks: vacationWeeks.get(cid),
        settings,
      })
    }

    // Collapse per-raider modifier entries into a flat active map so the Lua
    // engine reads a simple { characterId: amount } map and stays date-free.
    const settingsForExport = settings
      ? {
          ...settings,
          single_raider_modifiers: resolveActiveRaiderModifiers(
            // Json column: narrowed at the mapping point, value unchanged.
            settings.single_raider_modifiers as Parameters<typeof resolveActiveRaiderModifiers>[0],
            today,
          ),
        }
      : {}

    // Addon 2.1: soft reserve runs (reserve access only) and recent awards.
    const reserveRuns = await buildAddonReserveRuns(supabase, guildId)
    const history = await buildAddonHistory(supabase, guildId)

    return NextResponse.json({
      guildId: guild.id,
      guildName: guild.name,
      expansionId: expansion?.id,
      phase: expansion?.current_phase,
      settings: settingsForExport,
      items,
      members,
      priorities,
      blp,
      attendance,
      ...(reserveRuns ? { reserveRuns } : {}),
      history,
    })
  } catch (error) {
    console.error('Error in GET /api/addon/guild-data:', error)
    trackApiError('unknown', 'GET /api/addon/guild-data', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
