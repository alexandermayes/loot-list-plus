'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { createClient } from '@/utils/supabase/client'
import { assertRead } from '@/utils/supabase/assert-read'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { computeScore, computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, guildToday, resolveAttendanceWindow, splitRaidsForTeam, type ItemPriority, type AttendanceResult } from '@/domain/scoring'
import { calculateDonationsBatch } from '@/lib/donations/batch'
import { getSpecRoles } from '@/domain/loot/spec-role-mapping'
import { formatRankingsForGargul } from '@/domain/loot/gargul-dft'
import { applyGlobalReceiveSkip, pickReceivedEntries } from '@/domain/loot/apply-receive-skip'
import { itemIdentityKey, keepRankedNeedRows } from '@/domain/loot/item-identity'
import { fetchTierNeedRows } from '@/lib/loot/tier-need-rows'
import { buildTeamVisibility } from '@/domain/loot/apply-team-filter'
import { loadMasterSheetSummary } from '@/lib/loot/master-sheet-summary'
import { newestRaid, type AwardRaid } from '@/lib/loot/newest-raid'
import { getBossOrder, normalizeBossName } from '@/utils/bossOrder'
import { getBossImage } from '@/utils/bossImages'
import { getRaidIcon, getRaidShorthand } from '@/utils/raidIcons'
import { resolvePhaseGroups, getPhaseGroupShortLabel, type PhaseGroup } from '@/domain/expansion/phase-groups'
import { resolveRankingsHold, type RankingsHoldConfig } from '@/domain/loot/rankings-hold'
import { formatMoment, toDateString } from '@/utils/date'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { ExpansionGuard } from '@/app/components/ExpansionGuard'
import { TierTabsSkeleton, MasterSheetContentSkeleton, MasterSheetBossNavSkeleton, MasterSheetPageSkeleton, LoadingRegion } from '@/components/ui/skeletons'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { NoRaidsEmptyState } from '@/app/components/NoRaidsEmptyState'
import { getGuildGame } from '@/domain/expansion/game'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowUpRight01Icon, InformationCircleIcon } from '@hugeicons/core-free-icons'
import { HorizontalScroll } from '@/components/ui/horizontal-scroll'
import { Heading } from '@/components/ui/typography'
import type { LootListAggregateItem } from '@/app/components/LootListSummaryView'
import { Card } from '@/components/ui/card'

const ScoreBreakdownModal = dynamic(() => import('@/app/components/ScoreBreakdownModal'), { loading: () => null })
const ScoreComparisonModal = dynamic(() => import('@/app/components/ScoreComparisonModal'), { loading: () => null })
const LootListSummaryView = dynamic(() => import('@/app/components/LootListSummaryView'), { loading: () => null })
import { refreshWowheadTooltips } from '@/lib/wowhead'
import { trackClientEvent, usePagePerf } from '@/utils/analytics/client'
import { InfoTooltip } from '@/components/ui/info-tooltip'
import { VirtualizedMasterSheet, type MasterSheetHandle } from './VirtualizedMasterSheet'
import { awardRaidNight } from './award-raid'
const ItemCandidateModal = dynamic(() => import('./ItemCandidateModal').then(mod => ({ default: mod.ItemCandidateModal })), { loading: () => null })
import { RaidModeView } from './RaidModeView'
import type { PlayerRanking, LootItem as BossLootItem } from './BossSection'
import { useRaidTeam } from '@/app/hooks/useRaidTeam'
import { countBusiestTeamRaidDays, countTeamRaidDays, resolveRaidDays, resolveTeamSchedule } from '@/domain/raid-team/settings'
import { teamIdsByCharacter } from '@/domain/raid-team/membership'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import type { TeamSchedule } from '@/domain/raid-team/types'
import { readMarkedRaidIds } from '@/lib/attendance/marked-raids'
import { readVacationWeeks } from '@/lib/attendance/vacation-weeks'
import { TeamSelector } from '@/app/components/TeamSelector'
import { TrialMark } from '@/app/components/TrialMark'
import { countOf } from '@/lib/count-of'

const SHEET_LOAD_ERROR = "Couldn't load master sheet data. Check your connection and try again."

// WR-02: most ids one BLP GET may carry, so its URL stays short. Matches
// IN_FILTER_CHUNK_SIZE in the visibility route; a Forever phase can rank up to
// 435 needs, and its raids hold over 300 drops.
const BLP_ID_CHUNK = 100

/**
 * BLP per row id, in as many requests as the ids need. Throws when one fails:
 * scoring on without it could put the wrong raider on top.
 */
async function fetchBlp(guildId: string, ids: readonly string[]): Promise<Record<string, number>> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += BLP_ID_CHUNK) chunks.push(ids.slice(i, i + BLP_ID_CHUNK))
  const results = await Promise.all(
    chunks.map(async chunk => {
      const res = await fetch(`/api/blp?guild_id=${guildId}&item_ids=${chunk.join(',')}`)
      if (!res.ok) throw new Error(`Failed to read BLP: HTTP ${res.status}`)
      return res.json()
    }),
  )
  return Object.assign({}, ...results.map(result => result.data || {}))
}

/** Item priorities for one tier, by item id. Throws when the read fails, as fetchBlp does. */
async function fetchPriorities(guildId: string, tierId: string): Promise<Record<string, ItemPriority>> {
  const res = await fetch(`/api/prio-list?guild_id=${guildId}&raid_tier_id=${tierId}`)
  if (!res.ok) throw new Error(`Failed to read item priorities: HTTP ${res.status}`)
  const { priorities } = await res.json()
  const byItem: Record<string, ItemPriority> = {}
  for (const prio of priorities || []) byItem[prio.item_id] = prio
  return byItem
}

interface LootItem {
  id: string
  name: string
  boss_name: string
  item_slot: string
  /** Null for a need row (D-13): it has no Wowhead item yet. */
  wowhead_id: number | null
  /** 'need' for a Discovery need row; absent or 'item' for a catalog item. */
  kind?: string | null
  raid_tier_id?: string
  is_loot_council?: boolean
}

// PlayerRanking type imported from ./components/BossSection

interface ItemRankings {
  item: LootItem
  rankings: PlayerRanking[]
  /** Ranked entries left out of `rankings` because that raider already received the item. */
  receivedCount?: number
}

interface MemberInfo {
  character_name: string
  role: string
  class?: { id?: string; name: string; color_hex: string }
}

interface GuildSettings {
  guild_id?: string
  rolling_attendance_weeks?: number
  raid_days_per_week?: number
  first_raid_day?: number | null
  second_raid_day?: number | null
  third_raid_day?: number | null
  fourth_raid_day?: number | null
  fifth_raid_day?: number | null
  decimal_places?: number
  blp_enabled?: boolean
  new_member_mode?: 'raw' | 'fair' | 'minimum_gate'
  minimum_raid_days?: number
  // Fields used by ScoreBreakdownModal
  attendance_mode?: string
  attendance_max_score?: number
  attendance_breakpoints?: { threshold: number; percentage: number }[]
  rank_modifier_gm?: number
  rank_modifier_officer?: number
  rank_modifier_member?: number
  bad_luck_bonus_per_loss?: number
  bad_luck_bonus_max?: number
  priority_bonus_role?: number
  priority_bonus_class_spec?: number
  priority_bonus_character?: number
  trial_penalty_enabled?: boolean
  trial_penalty_value?: number
  // Allow additional fields from guild_settings table
  [key: string]: unknown
}

interface RaidTierExpansion {
  id: string
  name: string
}

interface RaidTierRow {
  id: string
  name: string
  phase: number | null
  is_active: boolean
  is_guild_active: boolean
  master_sheet_visible: boolean
  list_mode: string
  expansion: RaidTierExpansion | RaidTierExpansion[]
}

interface RaidTier {
  id: string
  name: string
  phase: number
  is_active: boolean
  is_guild_active: boolean
  master_sheet_visible: boolean
  list_mode: string
  expansion: RaidTierExpansion
}

interface CharacterClass {
  name: string
  color_hex: string
}

interface CharacterSpec {
  id: string
  name: string
}

interface CharacterGuildMembership {
  role: string
  membership_status: string
  is_active?: boolean
  guild_id?: string
}

interface CharacterWithRelations {
  id: string
  name: string | null
  user_id: string
  spec_id: string | null
  class: CharacterClass | CharacterClass[]
  spec: CharacterSpec | CharacterSpec[] | null
  character_guild_memberships: CharacterGuildMembership[]
}

interface MasterSheetContentProps {
  // Server-rendered heading from page.tsx. Acts as the LCP target until the
  // tier data loads and the dynamic phase/tier-shorthand heading takes over.
  serverHeading?: React.ReactNode
}

export default function MasterSheetContent({ serverHeading }: MasterSheetContentProps = {}) {
  const { activeGuild, activeCharacter, loading: guildLoading, hasPermission } = useGuildContext()
  const canManageLoot = hasPermission('manage_loot')
  // Granular permission for trusted non-officers to bypass the per-tier
  // master_sheet_visible = false gate (GH #45). Doesn't grant officer
  // actions — only viewing.
  const canViewMasterSheet = hasPermission('view_master_sheet')
  const { showNotification } = useNotification()
  const router = useRouter()
  const [allItemRankings, setAllItemRankings] = useState<ItemRankings[]>([])
  const [initialLoading, setInitialLoading] = useState(true)
  const [contentLoading, setContentLoading] = useState(true)
  const [contentReady, setContentReady] = useState(false)
  // Failed is not empty: each load keeps its own failure, and its reload key runs it again.
  const [setupFailed, setSetupFailed] = useState(false)
  const [setupReload, setSetupReload] = useState(0)
  const [sheetFailed, setSheetFailed] = useState(false)
  const [sheetReload, setSheetReload] = useState(0)
  const [guildId, setGuildId] = useState<string | null>(null)
  const [member, setMember] = useState<MemberInfo | null>(null)
  const [guildSettings, setGuildSettings] = useState<GuildSettings | null>(null)
  // The active expansion's time zone, which dates the scores (see guildToday).
  const [raidTimeZone, setRaidTimeZone] = useState<string | null>(null)
  // The date the scores on screen were worked out on, so a breakdown explains the same day.
  const [scoredOn, setScoredOn] = useState<string | undefined>()
  const [raidTiers, setRaidTiers] = useState<RaidTier[]>([])
  const [phases, setPhases] = useState<number[]>([])
  const [resolvedGroups, setResolvedGroups] = useState<PhaseGroup[]>([])
  const [selectedPhase, setSelectedPhase] = useState<number | null>(null)
  const [ranksOn, setRanksOn] = useState<boolean>(false)
  // Phases whose rankings stay hidden from raiders until the deadline (GH #626)
  const [holdConfig, setHoldConfig] = useState<RankingsHoldConfig | null>(null)
  // Phases this character has an approved submission for. The gate is
  // per-phase, not per-expansion (GH #202) — an approved P1 list must not
  // unlock the P3 rankings.
  const [approvedPhases, setApprovedPhases] = useState<Set<number>>(new Set())
  const [itemPriorities, setItemPriorities] = useState<Record<string, ItemPriority>>({})
  const [collapsedBosses, setCollapsedBosses] = useState<Set<string>>(new Set())
  const [collapsedRaidTiers, setCollapsedRaidTiers] = useState<Set<string>>(new Set())
  const [awardRaid, setAwardRaid] = useState<AwardRaid | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false)
  const [showScoreComparison, setShowScoreComparison] = useState(false)
  const [comparisonData, setComparisonData] = useState<{
    itemName: string
    userRanking: PlayerRanking | null
    winnerRanking: PlayerRanking | null
  }>({ itemName: '', userRanking: null, winnerRanking: null })
  // Officer aggregate view state
  const [viewMode, setViewMode] = useState<'rankings' | 'aggregate' | 'raid'>('rankings')
  const [aggregateItems, setAggregateItems] = useState<LootListAggregateItem[]>([])
  const [aggregateLoading, setAggregateLoading] = useState(false)
  const [aggregateFailed, setAggregateFailed] = useState(false)
  const [aggregateReload, setAggregateReload] = useState(0)
  const [aggregateBossFilter, setAggregateBossFilter] = useState<string | null>(null)
  // Loot history: character_id-wowhead_id -> count of times received
  const [lootReceivedCounts, setLootReceivedCounts] = useState<Map<string, number>>(new Map())

  const supabase = createClient()
  const searchParams = useSearchParams()
  const scrollPendingRef = useRef<string | null>(null)
  const sheetRef = useRef<MasterSheetHandle>(null)
  // Recording or undoing an award reads the sheet again behind the open dialog,
  // without swapping the page for its loading skeleton.
  const [awardRefresh, setAwardRefresh] = useState(0)
  const handledAwardRefresh = useRef(0)
  const sheetLoadPending = useRef(false)
  const {
    activeTeamId, activeTeam, teams, hasTeams, setTeam,
    loading: teamsLoading, loadFailed: teamsFailed, retry: retryTeams,
  } = useRaidTeam()

  // Set page title
  useEffect(() => {
    document.title = 'LootList+ • Loot Rankings'
    trackClientEvent('master_sheet_viewed')
  }, [])
  usePagePerf('master_sheet', !contentReady)

  // Fade in content after loading to avoid wowhead tooltip flash
  useEffect(() => {
    if (!initialLoading && !contentLoading) {
      const timer = setTimeout(() => setContentReady(true), 150)
      return () => clearTimeout(timer)
    } else {
      setContentReady(false)
    }
  }, [initialLoading, contentLoading])

  // Define raid tier progression order (Classic + TBC + WotLK)
  const getRaidTierOrder = (tierName: string): number => {
    const order: Record<string, number> = {
      // Classic
      'Molten Core': 1, 'MC': 1,
      'Onyxia\'s Lair': 2, 'Onyxia': 2,
      'Blackwing Lair': 3, 'BWL': 3,
      'Zul\'Gurub': 4, 'ZG': 4,
      'Ruins of Ahn\'Qiraj': 5, 'AQ20': 5,
      'Temple of Ahn\'Qiraj': 6, 'AQ40': 6,
      'Naxxramas': 7, 'Naxx': 7,
      // TBC
      'Karazhan': 10, 'Kara': 10,
      'Gruul\'s Lair': 11, 'Gruul': 11,
      'Magtheridon\'s Lair': 12, 'Magtheridon': 12, 'Mag': 12,
      'Serpentshrine Cavern': 20, 'SSC': 20,
      'Tempest Keep: The Eye': 21, 'Tempest Keep': 21, 'The Eye': 21, 'TK': 21,
      'Hyjal Summit': 30, 'Mount Hyjal': 30, 'Hyjal': 30,
      'Black Temple': 31, 'BT': 31,
      'Zul\'Aman': 32, 'ZA': 32,
      'Sunwell Plateau': 33, 'Sunwell': 33, 'SWP': 33,
      // WotLK
      'Vault of Archavon': 40, 'VoA': 40,
      'Obsidian Sanctum': 41, 'OS': 41,
      'Eye of Eternity': 42, 'EoE': 42,
      'Naxxramas (10)': 43, 'Naxxramas (25)': 44,
      'Ulduar': 50,
      'Trial of the Crusader': 60, 'ToC': 60,
      'Trial of the Grand Crusader': 61, 'ToGC': 61,
      'Onyxia\'s Lair (10)': 62, 'Onyxia\'s Lair (25)': 63,
      'Icecrown Citadel': 70, 'ICC': 70,
      'Ruby Sanctum': 80, 'RS': 80
    }
    return order[tierName] || 999 // Unknown tiers go to the end
  }

  /** Who is on which team, for the whole guild. */
  const readTeamRoster = () =>
    selectAllPagesOrThrow<{ character_id: string; raid_team_id: string }>('raid team members', (start, end) =>
      supabase
        .from('raid_team_members')
        .select('character_id, raid_team_id')
        .eq('guild_id', guildId as string)
        .order('id', { ascending: true })
        .range(start, end)
    )

  // Attendance for every raider on the sheet. A raider on no team stays on the
  // sheet when a team is selected, and is scored on any team's raids either way,
  // so their number matches Overview, Attendance and the bot.
  const calculateAttendanceBatch = async (
    characters: Array<{ id: string; user_id: string }>,
    isStale: () => boolean = () => false,
  ): Promise<Record<string, AttendanceResult>> => {
    if (!guildId || !guildSettings || characters.length === 0) {
      return {}
    }

    const [teamMembers, { data: guildTeams, error: guildTeamsError }] = await Promise.all([
      selectAllPagesOrThrow<{ character_id: string; raid_team_id: string }>('raid team members', (start, end) =>
        supabase
          .from('raid_team_members')
          .select('character_id, raid_team_id')
          .eq('guild_id', guildId)
          .in('character_id', characters.map(c => c.id))
          .order('id', { ascending: true })
          .range(start, end)
      ),
      // `teams` is empty in a guild that left Premium, though it keeps its teams.
      supabase
        .from('raid_teams')
        .select('id, raid_days_override, schedule_history')
        .eq('guild_id', guildId)
        .order('sort_order', { ascending: true }),
    ])
    if (guildTeamsError) throw guildTeamsError
    const teamIdsByCharacterId = teamIdsByCharacter(teamMembers)

    // Counted across teams, a raider has the same score whichever team is selected.
    if (!activeTeam || guildSettings.combined_team_attendance) return scoreAttendance(characters, null, teamIdsByCharacterId, guildTeams ?? [], isStale)

    const onTeam = characters.filter(c => teamIdsByCharacterId.has(c.id))
    const onNoTeam = characters.filter(c => !teamIdsByCharacterId.has(c.id))
    const [teamScores, noTeamScores] = await Promise.all([
      scoreAttendance(onTeam, activeTeam, teamIdsByCharacterId, guildTeams ?? [], isStale),
      onNoTeam.length > 0 ? scoreAttendance(onNoTeam, null, teamIdsByCharacterId, guildTeams ?? [], isStale) : {},
    ])
    return { ...teamScores, ...noTeamScores }
  }

  // Bulk-fetches the raids and records for one team, or for the whole guild when
  // `team` is null, then uses computeAttendance() per character. In All teams each
  // raider is scored over their own team's weeks, and a raider on several teams has
  // their best team's score. A guild that counts attendance across teams is always
  // scored as a whole, over the guild's weeks.
  const scoreAttendance = async (
    characters: Array<{ id: string; user_id: string }>,
    team: typeof activeTeam,
    teamIdsByCharacterId: ReadonlyMap<string, readonly string[]>,
    guildTeams: readonly TeamSchedule[],
    isStale: () => boolean,
  ): Promise<Record<string, AttendanceResult>> => {
    if (!guildId || !guildSettings) return {}

    const characterIds = characters.map(c => c.id)
    const newMemberMode = (guildSettings.new_member_mode || 'raw') as 'raw' | 'fair' | 'minimum_gate'

    // Query 1: Fetch ALL memberships in one query (for join dates in fair/minimum_gate modes)
    const membershipsByCharacter = new Map<string, { joined_at: string | null }>()
    if (newMemberMode === 'fair' || newMemberMode === 'minimum_gate') {
      const { data: memberships, error } = await supabase
        .from('character_guild_memberships')
        .select('character_id, joined_at')
        .in('character_id', characterIds)
        .eq('guild_id', guildId)
      if (error) throw error

      if (memberships) {
        for (const m of memberships) {
          membershipsByCharacter.set(m.character_id, { joined_at: m.joined_at })
        }
      }
    }

    // Query 2: Fetch expansion raid day config ONCE, resolve with team overrides
    const raidDayResult = activeGuild?.active_expansion_id
      ? await supabase
          .from('expansions')
          .select('raid_start_date, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, timezone')
          .eq('id', activeGuild.active_expansion_id)
          .single()
      : null
    if (raidDayResult) assertRead(raidDayResult)
    const raidDaySource = raidDayResult?.data ?? null
    const raidStartDate: string | null = (raidDaySource as { raid_start_date?: string | null } | null)?.raid_start_date || null

    const baseSettings = {
      raid_days_per_week: (raidDaySource || guildSettings).raid_days_per_week || 2,
      first_raid_day: (raidDaySource || guildSettings).first_raid_day ?? null,
      second_raid_day: (raidDaySource || guildSettings).second_raid_day ?? null,
      third_raid_day: (raidDaySource || guildSettings).third_raid_day ?? null,
      fourth_raid_day: (raidDaySource || guildSettings).fourth_raid_day ?? null,
      fifth_raid_day: (raidDaySource || guildSettings).fifth_raid_day ?? null,
    }
    // Apply team raid day overrides when scoring a team
    const raidDays = resolveRaidDays(baseSettings, team?.raid_days_override)
    const raidDaysPerWeek = raidDays.length || baseSettings.raid_days_per_week
    // A team's week never counts more raids than its raid days. The guild's
    // weekly minimum is applied by the engine, with or without a team.
    const weeklyCap = team ? raidDaysPerWeek : undefined

    // Query 3: Fetch raid events — team+unassigned for denominator.
    //
    // Use the engine's window start (last completed reset week minus N weeks)
    // instead of the naive `today - N*7`. The naive version drops events
    // between the engine's actual windowStart and `today - N*7` — events
    // that the engine considers in-window but never received as input. The
    // result was attendance scores in the master sheet computing on a
    // subset of the raids the engine should have seen, producing bonuses
    // that didn't match the dashboard. GH #96.
    // The guild's date, as the bot and the addon read it, not this browser's.
    const timeZone = (raidDaySource as { timezone?: string | null } | null)?.timezone
    const todayStr = guildToday(timeZone)
    const awardNight = awardRaidNight(timeZone)
    const resetDay = (guildSettings as { week_reset_day?: number | null }).week_reset_day ?? null
    const combined = guildSettings.combined_team_attendance === true
    // One resolution for both the query bound and the engine config — see
    // resolveAttendanceWindow. Passing the guild's rolling_attendance_weeks to
    // the engine while bounding the query by a team override made the engine
    // score a wider window than we fetched (and read 0 of 0 at an override
    // of 0). `teams` is empty in a guild that left Premium, which goes by the
    // guild's weeks.
    const windowFor = (teamId: string | null) => resolveAttendanceWindow({
      guildRollingWeeks: guildSettings.rolling_attendance_weeks,
      teamRollingWeeksOverride: combined ? null : teams.find(t => t.id === teamId)?.rolling_weeks_override,
      asOfDate: todayStr,
      weekResetDay: resetDay,
    })
    // In All teams, the longest window of anyone on the sheet.
    const scoredTeamIds = team ? [team.id] : [null, ...new Set(characters.flatMap(c => teamIdsByCharacterId.get(c.id) ?? []))]
    const periodStartStr = scoredTeamIds.map(id => windowFor(id).fetchStart).sort()[0]

    let raidEventsQuery = supabase
      .from('raid_events')
      .select('id, raid_date, is_bonus, raid_team_id')
      .eq('guild_id', guildId)
      .eq('is_skipped', false)
      .gte('raid_date', periodStartStr)
      .lte('raid_date', awardNight > todayStr ? awardNight : todayStr)
    if (team) {
      raidEventsQuery = raidEventsQuery.or(`raid_team_id.eq.${team.id},raid_team_id.is.null`)
    }
    // A read that fails must stop here: scoring on without it would show every
    // raider with no attendance.
    const { data: recentRaids, error: raidsError } = await raidEventsQuery
    if (raidsError) throw raidsError

    // The raid an award is saved to: the newest up to tonight. With a team selected, that is the team's
    // raid, never the guild-wide pass for raiders on no team. A team with no
    // raids has none, and must not keep the one from the sheet shown before.
    if ((team === activeTeam || combined) && !isStale()) {
      // Counted across teams, the read holds other teams' raids too.
      const sheetRaids = activeTeam ? splitRaidsForTeam(recentRaids ?? [], activeTeam.id).own : recentRaids ?? []
      const newest = newestRaid(sheetRaids.filter((r: { raid_date: string }) => r.raid_date <= awardNight), activeTeam?.id ?? null)
      setAwardRaid(newest ? { id: newest.id, guessed: !activeTeam } : null)
    }

    if (!recentRaids || recentRaids.length === 0) {
      return Object.fromEntries(characterIds.map(id => [id, { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }]))
    }

    if (characters.length === 0) return {}

    const raidIds = recentRaids.map((r: { id: string }) => r.id)

    // Query 4: Fetch ALL attendance records for ALL characters in ONE query.
    // Paginated because characterIds × raidIds easily exceeds the 1000-row
    // PostgREST cap (e.g. 40 raiders × 28 raids in a 4-week window = 1,120).
    // Silent truncation here corrupts the scores shown on the master sheet.
    type RawAttendanceRecord = {
      character_id: string | null
      user_id: string | null
      raid_event_id: string
      signed_up: boolean
      attended: boolean
      no_call_no_show: boolean
      was_late: boolean
      was_benched: boolean
      is_excused: boolean
      points_override: number | null
    }
    // Split so the raid ids fit in the request URL.
    const allAttendanceRecords = (await Promise.all(chunkIds(raidIds).map(ids =>
      selectAllPagesOrThrow<RawAttendanceRecord>('attendance records', (start, end) =>
        supabase
          .from('attendance_records')
          .select('character_id, user_id, raid_event_id, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused, points_override')
          .in('character_id', characterIds)
          .in('raid_event_id', ids)
          .order('id', { ascending: true })
          .range(start, end)
      )))).flat()

    // Build lookup: character_id -> attendance records
    const attendanceByCharacter = new Map<string, Array<{
      raid_event_id: string
      signed_up: boolean
      attended: boolean
      no_call_no_show: boolean
    }>>()

    for (const record of allAttendanceRecords || []) {
      if (!record.character_id) continue
      if (!attendanceByCharacter.has(record.character_id)) {
        attendanceByCharacter.set(record.character_id, [])
      }
      attendanceByCharacter.get(record.character_id)!.push(record)
    }

    // Raids each team held before it changed its nights. They still count.
    const teamIds = new Set(characters.flatMap(c => teamIdsByCharacterId.get(c.id) ?? []))
    const oldNightsByTeam = guildTeams.filter(t => teamIds.has(t.id)).map(t => ({
      teamId: t.id,
      raidIds: findOldNightRaids(recentRaids, {
        id: t.id, raidDays: resolveRaidDays(baseSettings, t.raid_days_override), history: t.schedule_history,
      }),
    }))
    const markedRaidIds = await readMarkedRaidIds(supabase, [...new Set(oldNightsByTeam.flatMap(t => t.raidIds))])
    const oldNightRaidIds = new Map(oldNightsByTeam.map(t => [t.teamId, new Set(t.raidIds.filter(id => markedRaidIds.has(id)))]))

    // Fill-in credit: fetch all guild attendance for fill-in detection (team only)
    const fillInEventMap = new Map<string, { id: string; raid_date: string }>()
    const fillInRecordsByChar: Record<string, { raid_event_id: string; attended: boolean }[]> = {}
    if (team) {
      // Paginated — same truncation risk as Query 4 above (and on a guild with
      // long history, this set is even bigger because there's no event-id filter).
      const allGuildAtt = await selectAllPagesOrThrow<{
        raid_event_id: string
        character_id: string | null
        attended: boolean
      }>('fill-in attendance', (start, end) =>
        supabase
          .from('attendance_records')
          .select('raid_event_id, character_id, attended')
          .in('character_id', characterIds)
          .eq('attended', true)
          .order('id', { ascending: true })
          .range(start, end)
      )
      const teamEventIdSet = new Set(raidIds)
      const otherEventIds = new Set<string>()
      for (const rec of (allGuildAtt || [])) {
        if (rec.character_id && !teamEventIdSet.has(rec.raid_event_id)) {
          otherEventIds.add(rec.raid_event_id)
          if (!fillInRecordsByChar[rec.character_id]) fillInRecordsByChar[rec.character_id] = []
          fillInRecordsByChar[rec.character_id].push({ raid_event_id: rec.raid_event_id, attended: true })
        }
      }
      if (otherEventIds.size > 0) {
        const fillInResults = await Promise.all(chunkIds([...otherEventIds]).map(ids =>
          supabase
            .from('raid_events')
            .select('id, raid_date')
            .in('id', ids)
            .eq('is_skipped', false)
        ))
        for (const { data, error } of fillInResults) {
          if (error) throw error
          for (const e of data || []) fillInEventMap.set(e.id, e)
        }
      }
    }

    const vacationWeeks = await readVacationWeeks(supabase, guildId, guildSettings)

    // Compute attendance per character using the engine
    const results: Record<string, AttendanceResult> = {}

    for (const character of characters) {
      const membership = membershipsByCharacter.get(character.id)
      const characterRecords = attendanceByCharacter.get(character.id) || []

      const charFillInRecords = fillInRecordsByChar[character.id] || []
      const charFillInEvents = charFillInRecords
        .map(r => fillInEventMap.get(r.raid_event_id))
        .filter(Boolean) as { id: string; raid_date: string }[]

      const raiderTeamIds = teamIdsByCharacterId.get(character.id) ?? []
      const raiderTeamId = team && raiderTeamIds.includes(team.id) ? team.id : raiderTeamIds[0] ?? null
      const input = {
        records: characterRecords,
        raidEvents: recentRaids,
        config: { ...guildSettings, rolling_attendance_weeks: windowFor(team?.id ?? raiderTeamId).rollingWeeks },
        memberJoinedAt: membership?.joined_at ? toDateString(new Date(membership.joined_at)) : undefined,
        newMemberMode,
        asOfDate: todayStr,
        raidStartDate: raidStartDate || undefined,
        weekResetDay: (guildSettings as { week_reset_day?: number | null }).week_reset_day ?? undefined,
        vacationWeeks: vacationWeeks.get(character.id),
      }
      const raiderTeams = guildTeams.filter(t => raiderTeamIds.includes(t.id))
      if (combined ? raiderTeams.length > 0 : !team && raiderTeams.length > 1) {
        const score = combined ? computeCombinedAttendance : computeBestTeamAttendance
        results[character.id] = score(input, raiderTeams.map(t => ({
          ...resolveTeamSchedule(baseSettings, t), oldNightRaidIds: oldNightRaidIds.get(t.id), rollingWeeks: windowFor(t.id).rollingWeeks,
        })))
        continue
      }

      const raiderTeamDays = guildTeams.find(t => t.id === raiderTeamId)?.raid_days_override

      results[character.id] = computeAttendance({
        ...input,
        // In All teams, each raider is scored on their own team's raid days.
        raidDays: team ? raidDays : resolveRaidDays(baseSettings, raiderTeamDays),
        fillInEvents: charFillInEvents.length > 0 ? charFillInEvents : undefined,
        fillInRecords: charFillInRecords.length > 0 ? charFillInRecords : undefined,
        weeklyAttendanceCap: weeklyCap,
        raiderTeamId,
        teamRaidDays: raiderTeamId
          ? countTeamRaidDays(baseSettings, raiderTeamDays)
          : countBusiestTeamRaidDays(baseSettings, guildTeams),
        oldNightRaidIds: raiderTeamId ? oldNightRaidIds.get(raiderTeamId) : undefined,
      })
    }

    return results
  }

  // Load initial data
  useEffect(() => {
    let stale = false
    const loadData = async () => {
      // Wait for guild context to load
      if (guildLoading) {
        return
      }

      if (!activeGuild) {
        setInitialLoading(false)
        return
      }

      if (!activeCharacter) {
        setInitialLoading(false)
        return
      }

      try {
        setGuildId(activeGuild.id)
        setMember({
          character_name: activeCharacter.name,
          role: 'Member', // Can be updated if needed from character_guild_memberships
          class: activeCharacter.class
        })

        // Kick off the three independent initial-load queries in parallel.
        // Previously these ran sequentially along with the raid_tiers query
        // (4 round-trips, ~800ms). Now only raid_tiers waits — it needs the
        // expansion's current_phase to filter, so it runs in a second batch.
        const expansionId = activeGuild?.active_expansion_id
        const [settingsResult, expansionResult, approvedSubsResult] = await Promise.all([
          supabase
            .from('guild_settings')
            .select('*')
            .eq('guild_id', activeGuild.id)
            .single(),
          expansionId
            ? supabase
                .from('expansions')
                .select('current_phase, phase_groups, phase_deadlines, deadline_hidden_phases, timezone')
                .eq('id', expansionId)
                .single()
            : Promise.resolve({ data: null as null | { current_phase: number | null; phase_groups: unknown; phase_deadlines: unknown; deadline_hidden_phases: number[] | null; timezone: string | null } }),
          // Pre-fetch the approved phases so the gate doesn't block initial
          // render. Selects every approved phase rather than a bare existence
          // check: the gate is evaluated per selected phase (GH #202).
          // Officers bypass this entirely.
          !canManageLoot && activeCharacter?.id && expansionId
            ? supabase
                .from('loot_submissions')
                .select('phase')
                .eq('character_id', activeCharacter.id)
                .eq('guild_id', activeGuild.id)
                .eq('expansion_id', expansionId)
                .eq('status', 'approved')
            : Promise.resolve({ data: null as null | { phase: number | null }[] }),
        ])
        if (stale) return
        // Going on without one of these would hide phases, or tell a raider with
        // an approved list to submit one.
        for (const result of [settingsResult, expansionResult, approvedSubsResult]) assertRead(result)
        const settingsData = settingsResult.data
        const expansionData = expansionResult.data

        setRaidTimeZone(expansionData?.timezone ?? null)
        if (settingsData) {
          setGuildSettings(settingsData)
        }

        setHoldConfig({
          hiddenPhases: expansionData?.deadline_hidden_phases,
          phaseDeadlines: expansionData?.phase_deadlines,
          phaseGroups: expansionData?.phase_groups as number[][] | null | undefined,
        })

        // Load raid tiers for active expansion (single join query)
        // Officers can see all tiers (including disabled ones), members only see active tiers
        // Filter by current_phase to only show unlocked phases
        let loadedTierIds: string[] = []
        if (expansionId) {
          const currentPhase = expansionData?.current_phase ?? 1
          const phaseGroupsConfig = (expansionData?.phase_groups as number[][] | null) || null

          const tiersQuery = supabase
            .from('raid_tiers')
            .select(`
              id,
              name,
              phase,
              is_active,
              is_guild_active,
              master_sheet_visible,
              list_mode,
              expansion:expansions!inner (
                id,
                name
              )
            `)
            .eq('expansion.id', expansionId)
            .lte('phase', currentPhase)
            .eq('is_guild_active', true)

          const tiersResult = await tiersQuery
          if (stale) return
          assertRead(tiersResult)
          const tiersData = tiersResult.data

          if (tiersData && tiersData.length > 0) {
            // Transform data to ensure expansion is a single object (Supabase returns it as array)
            const transformedData: RaidTier[] = tiersData.map((tier: RaidTierRow) => ({
              ...tier,
              phase: tier.phase ?? 0,
              expansion: Array.isArray(tier.expansion) ? tier.expansion[0] : tier.expansion
            }))

            // Sort by Classic raid progression order
            const sortedTiers = transformedData.sort((a: RaidTier, b: RaidTier) => {
              return getRaidTierOrder(a.name) - getRaidTierOrder(b.name)
            })

            setRaidTiers(sortedTiers)
            loadedTierIds = sortedTiers.map(t => t.id)

            // Extract unique phases from tiers and resolve groups
            const uniquePhases = [...new Set<number>(sortedTiers.map((t: RaidTier) => t.phase).filter((p: number | null): p is number => p !== null))]
            uniquePhases.sort((a, b) => a - b)
            setPhases(uniquePhases)

            // Resolve phase groups for this expansion
            const groups = resolvePhaseGroups(phaseGroupsConfig, uniquePhases)
            setResolvedGroups(groups)
            const canonicalPhases = groups.map(g => g.canonicalPhase)

            // Only set default phase if we don't have one selected yet
            if (selectedPhase === null && canonicalPhases.length > 0) {
              // Check if there's a phase in the query params first
              const phaseFromUrl = parseInt(searchParams.get('phase') ?? '')
              const groupFromUrl = groups.find(g => g.phases.includes(phaseFromUrl))
              if (groupFromUrl) {
                setSelectedPhase(groupFromUrl.canonicalPhase)
              } else {
                // Otherwise use phase with an active tier or first canonical phase
                const activeTierPhase = sortedTiers.find((t: RaidTier) => t.is_active)?.phase
                const activeTierCanonical = activeTierPhase != null
                  ? groups.find(g => g.phases.includes(activeTierPhase))?.canonicalPhase
                  : undefined
                setSelectedPhase(activeTierCanonical ?? canonicalPhases[0])
              }
            }
          } else {
            // No raid tiers for this expansion (e.g. a new expansion such as
            // WoW Forever, or every current tier disabled) -- also fixes
            // stale tiers after an officer switches expansions in-session.
            setRaidTiers([])
          }
        }

        // Wire up the approved-phase set from the parallel batch. Officers
        // bypass the gate entirely (see hasApprovedSubmission below).
        const approvedSubs = (approvedSubsResult as { data: { phase: number | null }[] | null }).data
        setApprovedPhases(
          new Set(
            (approvedSubs || [])
              .map(s => s.phase)
              .filter((p): p is number => p != null),
          ),
        )
        setSetupFailed(false)
      } catch (error) {
        if (stale) return
        console.error('Error loading master sheet data:', error)
        // Nothing read for another guild may stay on screen under the error.
        setRaidTiers([])
        setPhases([])
        setSetupFailed(true)
      } finally {
        if (!stale) setInitialLoading(false)
      }
    }

    loadData().catch(console.error)
    return () => { stale = true }
  }, [guildLoading, activeGuild, activeCharacter, canManageLoot, setupReload])

  const retrySetup = () => {
    if (teamsFailed) retryTeams()
    setInitialLoading(true)
    setSetupReload(n => n + 1)
  }

  // Get tiers for the currently selected phase group (memoized to prevent infinite loops)
  const phaseTiers = useMemo(() => {
    const group = resolvedGroups.find(g => g.canonicalPhase === selectedPhase)
    if (!group) return raidTiers.filter(t => t.phase === selectedPhase)
    const phaseSet = new Set(group.phases)
    return raidTiers.filter(t => t.phase != null && phaseSet.has(t.phase))
  }, [raidTiers, selectedPhase, resolvedGroups])

  // Whether the raider has earned the right to see THIS phase's rankings.
  // Scoped to the selected phase group, so an approved list for an earlier
  // phase no longer unlocks a later one (GH #202). Merged phases share a
  // group, so an approved list for any phase in the group counts.
  const hasApprovedSubmission = useMemo(() => {
    if (canManageLoot) return true
    if (selectedPhase === null) return false
    const group = resolvedGroups.find(g => g.canonicalPhase === selectedPhase)
    const groupPhases = group ? group.phases : [selectedPhase]
    return groupPhases.some(p => approvedPhases.has(p))
  }, [canManageLoot, selectedPhase, resolvedGroups, approvedPhases])

  // Set while the officers hide this phase's rankings until its deadline.
  const rankingsHold = useMemo(() => {
    if (selectedPhase === null || !holdConfig) return null
    const hold = resolveRankingsHold(selectedPhase, holdConfig)
    return hold?.held ? hold : null
  }, [selectedPhase, holdConfig])
  const masterSheetVisible = ranksOn && !rankingsHold

  // Update master sheet visibility when selected phase changes
  // Ranks count as on if ANY tier in the phase has them on
  useEffect(() => {
    if (phaseTiers.length > 0) {
      const anyVisible = phaseTiers.some((t: RaidTier) => t.master_sheet_visible)
      setRanksOn(anyVisible)
    } else if (selectedPhase !== null && phases.length > 0 && !phases.includes(selectedPhase)) {
      // Selected phase doesn't exist, reset to first available phase
      setSelectedPhase(phases[0])
    }
  }, [selectedPhase, phaseTiers, phases])

  // Load all item rankings when phase is selected
  useEffect(() => {
    // A refresh after an award stays in the background, unless it replaces a
    // load the page is still waiting for.
    const inBackground = handledAwardRefresh.current !== awardRefresh && !sheetLoadPending.current
    handledAwardRefresh.current = awardRefresh
    sheetLoadPending.current = !inBackground
    // Changing phase or team starts a new load; a slower old one must not land on top.
    let stale = false
    const loadAllRankings = async () => {
      // Get active tier IDs for this phase
      const activeTierIds = phaseTiers
        .filter(t => t.is_guild_active !== false)
        .map(t => t.id)

      if (!inBackground) setSheetFailed(false)

      if (selectedPhase === null || !guildId || !guildSettings || activeTierIds.length === 0) {
        setAllItemRankings([])
        setContentLoading(false)
        return
      }

      // Only load rankings if master sheet is visible OR the user is an
      // officer OR the user has the view-hidden permission. Non-officers
      // without the permission still need an approved submission, to prevent
      // raiders from gaming the list by scoping out competitors before
      // submitting their own.
      if ((!masterSheetVisible || !hasApprovedSubmission) && !canManageLoot && !canViewMasterSheet) {
        setAllItemRankings([])
        setContentLoading(false)
        return
      }

      if (!inBackground) setContentLoading(true)
      // Without the teams this would rank every team's raiders together. It runs
      // again once they are known.
      if (teamsLoading) return
      if (teamsFailed) {
        setAllItemRankings([])
        setContentLoading(false)
        return
      }

      try {
        // Get all loot items for all active tiers in this phase. D-19: the
        // item read is item-only; need rows are read by tier below so a Discovery
        // tier's seeded needs never reach this query or a URL (Pitfall 7).
        const [{ data: itemsDataRaw, error: itemsError }, needRows] = await Promise.all([
          supabase
            .from('loot_items')
            .select('id, name, boss_name, item_slot, wowhead_id, raid_tier_id, is_loot_council, kind')
            .in('raid_tier_id', activeTierIds)
            .eq('kind', 'item')
            .eq('is_available', true)
            .order('boss_name')
            .order('name'),
          fetchTierNeedRows(supabase, activeTierIds),
        ])
        if (itemsError) throw itemsError
        if (stale) return
        // A Discovery tier holds its known drops too, for recording loot, but its
        // raiders rank needs, so a drop there shows only when a list ranks it
        // (one made before the raid switched), as needs do.
        const discoveryTierIds = new Set(phaseTiers.filter(t => t.list_mode === 'discovery').map(t => t.id))
        const allItems = (itemsDataRaw || []) as LootItem[]
        const isDiscoveryDrop = (item: LootItem) => discoveryTierIds.has(item.raid_tier_id ?? '')
        const itemsData = allItems.filter(item => !isDiscoveryDrop(item))
        const discoveryDrops = allItems.filter(isDiscoveryDrop)

        // D-02: nothing to show only when the phase has neither items nor needs.
        if (allItems.length === 0 && needRows.length === 0) {
          setAllItemRankings([])
          setContentLoading(false)
          return
        }

        const itemIds = itemsData.map((i: { id: string }) => i.id)
        // Need and Discovery drop ids go in the POST body for the visibility
        // read. The BLP GETs carry ids in the URL, so fetchBlp sends at most
        // BLP_ID_CHUNK per request (WR-02).
        const needIds = needRows.map(n => n.id)
        const discoveryDropIds = discoveryDrops.map(item => item.id)

        // PERFORMANCE: Parallelize independent queries that only need itemIds.
        // Query 1 (visibility) routes through a service-role API so RLS on
        // `loot_submission_items` / `loot_submissions` / `characters` never
        // drops an ACTIVE member's rows; that's caused master sheet raiders
        // to vanish multiple times. The API returns rankings + approved
        // submissions + characters + memberships in one trip, and, on
        // purpose, leaves out raiders who no longer have an active
        // membership in this guild (GH #314).
        const visibilityPromise = (async (): Promise<{
          rankings: { rank: number; slot: number; submission_id: string; loot_item_id: string }[]
          submissions: { id: string; status: string; character_id: string | null }[]
          characters: CharacterWithRelations[]
          memberships: (CharacterGuildMembership & { character_id: string })[]
          error?: string
        }> => {
          try {
            const res = await fetch('/api/master-sheet/visibility', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ guild_id: guildId, item_ids: [...itemIds, ...discoveryDropIds, ...needIds] }),
            })
            if (!res.ok) {
              const body = await res.json().catch(() => ({}))
              return { rankings: [], submissions: [], characters: [], memberships: [], error: body.error || `HTTP ${res.status}` }
            }
            const payload = await res.json()
            return {
              rankings: payload.rankings || [],
              submissions: payload.submissions || [],
              characters: payload.characters || [],
              memberships: payload.memberships || [],
            }
          } catch (err) {
            return { rankings: [], submissions: [], characters: [], memberships: [], error: err instanceof Error ? err.message : 'unknown' }
          }
        })()

        const [
          visibility,
          lootHistoryResult,
          blpResult,
          prioritiesResults
        ] = await Promise.all([
          visibilityPromise,

          // Load loot history to filter out characters who already received items.
          // Match by wowhead_id (not loot_item_id) so awards from other tiers with the same physical item are caught.
          // D-19: a need row matches by its own id, so the embed also reads id and kind
          // and the key comes from itemIdentityKey (item keys are unchanged).
          // Paginated + ordered to defeat Supabase's 1000-row cap — see utils/supabase/paginate.
          selectAllPagesOrThrow<{ character_id: string; loot_item: { id: string; wowhead_id: number | null; kind: string | null } | null }>('loot history', (start, end) =>
            supabase
              .from('loot_history')
              .select('character_id, loot_item:loot_items(id, wowhead_id, kind)')
              .eq('guild_id', guildId)
              .order('id', { ascending: true })
              .range(start, end)
          ).then(data => ({ data })),

          // BLP data (if enabled). Item ids only (Pitfall 7): BLP for the
          // ranked need rows and Discovery drops is requested separately below,
          // once we know which of them anyone ranked.
          guildSettings.blp_enabled ? fetchBlp(guildId, itemIds) : {},

          // Item priorities for all tiers in parallel
          Promise.all(activeTierIds.map(tierId => fetchPriorities(guildId, tierId))),
        ])

        if (stale) return
        const allRankingsData = visibility.rankings
        const { data: lootHistoryData } = lootHistoryResult
        const blpDataMap: Record<string, number> = { ...blpResult }

        // D-02 (held until Phase 4): a need row shows only when the visibility
        // route returned a ranking for it, so a tier with 145 seeded, unranked
        // needs looks exactly as it does today. The route already applied the
        // earned-phase filter to need ids (T-03-10-01).
        const rankedNeedIds = new Set<string>()
        const needIdSet = new Set(needIds)
        for (const r of allRankingsData) {
          if (needIdSet.has(r.loot_item_id)) rankedNeedIds.add(r.loot_item_id)
        }
        const shownNeeds = keepRankedNeedRows(needRows, rankedNeedIds)
        const shownNeedIds = shownNeeds.map(n => n.id)
        const rankedIds = new Set(allRankingsData.map(r => r.loot_item_id))
        const shownDrops = discoveryDrops.filter(item => rankedIds.has(item.id))
        if (guildSettings.blp_enabled) {
          // Pitfall 7: only the ranked need ids reach these GETs.
          const rankedBlp = await fetchBlp(guildId, [...shownDrops.map(item => item.id), ...shownNeedIds])
          if (stale) return
          Object.assign(blpDataMap, rankedBlp)
        }
        // Items first, then the ranked needs (they group under 'Needs' after
        // every boss because getBossOrder falls to 999, D-13).
        const shownRows: LootItem[] = [...itemsData, ...shownDrops, ...(shownNeeds as LootItem[])]

        // Merge priorities from all tiers
        const prioritiesMap: Record<string, ItemPriority> = Object.assign({}, ...prioritiesResults)
        setItemPriorities(prioritiesMap)

        // Count how many times each character received each item (by wowhead_id).
        // Using wowhead_id matches awards from other tiers and bosses of the same
        // physical item. A raider can list one item more than once (a token for
        // main spec and off-spec, a non-unique ring twice), so each award skips
        // one entry, the best-ranked one across every row of the item (see
        // pickReceivedEntries below), not every entry.
        // D-19: keyed by itemIdentityKey (wowhead id for items, 'need:<id>' for
        // needs); a null identity is skipped, as a null wowhead id always was.
        const identitySet = new Set<string>()
        for (const row of shownRows) {
          const identity = itemIdentityKey(row)
          if (identity != null) identitySet.add(identity)
        }
        const receivedItemCounts = new Map<string, number>()
        for (const h of (lootHistoryData || []) as { character_id: string; loot_item: { id: string; wowhead_id: number | null; kind: string | null } | null }[]) {
          const identity = itemIdentityKey(h.loot_item)
          if (identity == null || !identitySet.has(identity)) continue
          const key = `${h.character_id}-${identity}`
          receivedItemCounts.set(key, (receivedItemCounts.get(key) || 0) + 1)
        }
        setLootReceivedCounts(receivedItemCounts)

        // Rows with no raiders would read as "nobody ranked this".
        if (visibility.error) throw new Error(`Failed to read rankings: ${visibility.error}`)

        if (allRankingsData.length === 0) {
          setAllItemRankings(itemsData.map((item: LootItem) => ({ item, rankings: [] })))
          setContentLoading(false)
          return
        }

        let subsData = visibility.submissions
        let charactersData = visibility.characters
        const membershipsData = visibility.memberships

        // Team filter: when a team is selected, scope the master sheet to that
        // team's members. The RLS-bypassing visibility API above already left
        // out raiders without an active membership (GH #314); this narrows the
        // remaining active-member set further, without re-introducing the
        // silent-drop bug for anyone still on the team. Unassigned raiders (on
        // no team) are kept so new members who haven't been rostered yet don't
        // vanish; see buildTeamVisibility and issue #165.
        if (activeTeamId && charactersData.length > 0) {
          const teamMembers = await readTeamRoster()
          if (stale) return
          const isTeamVisible = buildTeamVisibility(teamMembers, activeTeamId)
          charactersData = charactersData.filter(c => isTeamVisible(c.id))
          subsData = subsData.filter(s => !!s.character_id && isTeamVisible(s.character_id))
        }

        if (subsData.length === 0 || charactersData.length === 0) {
          setAllItemRankings(itemsData.map((item: LootItem) => ({ item, rankings: [] })))
          setContentLoading(false)
          return
        }

        // Build membership lookup by character_id
        const membershipByCharId = new Map<string, CharacterGuildMembership>(
          (membershipsData || []).map((m: CharacterGuildMembership & { character_id: string }) => [m.character_id, m])
        )

        // Pre-calculate attendance for all characters in a single batched query
        // This replaces N individual queries with just 4 bulk queries total
        const attendanceCache = await calculateAttendanceBatch(
          (charactersData || []).map((c: CharacterWithRelations) => ({ id: c.id, user_id: c.user_id })),
          () => stale,
        )

        // Pre-calculate donation bonus for all characters in one query.
        // Short-circuits to all-zeros when donation_bonuses_enabled is false.
        const donationCache = await calculateDonationsBatch(
          supabase,
          guildId,
          guildSettings,
          (charactersData || []).map((c: CharacterWithRelations) => c.id),
        )
        if (stale) return

        // Determine minimum raids required for eligibility
        // Eligibility is now computed by computeAttendance() via attendanceCache

        // Build rankings for each item
        type SubmissionData = { id: string; status: string; character_id: string | null }
        type RankingData = { rank: number; slot: number; submission_id: string; loot_item_id: string }
        const itemRankingsMap: Record<string, ItemRankings> = {}

        // Create lookup maps for O(1) access (performance optimization - replaces O(n²) nested .find() calls)
        const subsById = new Map<string, SubmissionData>(subsData.map((s: SubmissionData) => [s.id, s]))
        const characterById = new Map<string, CharacterWithRelations>(charactersData?.map((c: CharacterWithRelations) => [c.id, c]) || [])

        // Entries skipped because the raider already received that item: one per
        // award, best rank first (slot 1 before slot 2 on a tie), chosen across
        // every row of the wowhead_id at once so the skip never depends on which
        // row is processed first (GH #293).
        const itemById = new Map<string, LootItem>(shownRows.map((i: LootItem) => [i.id, i]))
        const skipCandidates: { key: string; rank: number; slot: number; row: RankingData }[] = []
        for (const r of allRankingsData as RankingData[]) {
          const rowItem = itemById.get(r.loot_item_id)
          const sub = rowItem ? subsById.get(r.submission_id) : undefined
          const character = sub?.character_id ? characterById.get(sub.character_id) : undefined
          if (!rowItem || !character) continue
          // D-19: a need row skips by its own id, so winning one need removes
          // exactly that need's best entry and never another need's.
          const identity = itemIdentityKey(rowItem)
          if (identity == null) continue
          skipCandidates.push({ key: `${character.id}-${identity}`, rank: r.rank, slot: r.slot, row: r })
        }
        const skippedRows = new Set(
          [...pickReceivedEntries(skipCandidates, receivedItemCounts)].map(e => e.row)
        )

        // Once for the whole sheet: guildToday is slow enough to notice when run for every entry.
        const asOfDate = guildToday(raidTimeZone)

        for (const item of shownRows) {
          const itemRankingsData = allRankingsData
            .filter((r: RankingData) => r.loot_item_id === item.id)
            .sort((a: RankingData, b: RankingData) => b.rank - a.rank)
          const rankings: PlayerRanking[] = []

          for (const r of itemRankingsData) {
            const sub = subsById.get(r.submission_id)
            if (!sub) continue

            const character = sub.character_id ? characterById.get(sub.character_id) : undefined
            if (!character) continue

            // Skip an entry the raider has already received (see skippedRows)
            if (skippedRows.has(r)) continue

            const attendanceData = attendanceCache[character.id] || { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
            const guildMembership = membershipByCharId.get(character.id)
            const charClass = Array.isArray(character.class) ? character.class[0] : character.class
            const charSpec = Array.isArray(character.spec) ? character.spec[0] : character.spec
            const specName = charSpec?.name || null
            const className = charClass?.name || null
            let specRoles: string[] = []
            if (specName && className) {
              const fullSpecName = className === specName ? className : `${specName} ${className}`
              specRoles = getSpecRoles(fullSpecName)
            }

            const membershipStatus = guildMembership?.membership_status || 'full'
            const blpKey = `${character.id}-${item.id}`
            const scoreResult = computeScore({
              itemRank: r.rank,
              character: {
                characterId: character.id,
                specId: character.spec_id || null,
                specRoles,
                guildRank: guildMembership?.role || 'Member',
                membershipStatus,
              },
              attendance: attendanceData,
              config: guildSettings,
              itemPriority: prioritiesMap[item.id] || null,
              timesPassed: blpDataMap[blpKey] || 0,
              donationBonus: donationCache[character.id] ?? 0,
              asOfDate,
            })

            rankings.push({
              player_name: character.name || 'Unknown',
              class_name: charClass?.name || 'Unknown',
              class_color: charClass?.color_hex || '#888888',
              loot_score: scoreResult.total,
              rank: r.rank,
              slot: r.slot,
              attendance_score: scoreResult.components.attendanceScore,
              role_modifier: scoreResult.components.rankModifier,
              role_bonus: scoreResult.components.roleBonus,
              priority_bonus: scoreResult.components.priorityBonus,
              bad_luck_bonus: scoreResult.components.badLuckBonus,
              trial_penalty: scoreResult.components.trialPenalty,
              donation_bonus: scoreResult.components.donationBonus,
              raider_bonus: scoreResult.components.raiderBonus,
              is_trial: membershipStatus === 'trial',
              character_id: character.id,
              raids_attended: attendanceData.raidsAttended,
              is_eligible: attendanceData.isEligible,
            })
          }

          // Sort by loot score (highest first) - store all for export, slice during render
          rankings.sort((a, b) => b.loot_score - a.loot_score)
          itemRankingsMap[item.id] = {
            item,
            rankings,
            receivedCount: itemRankingsData.filter((r: RankingData) => skippedRows.has(r)).length,
          }
        }

        // Convert to array and sort by boss name
        const sortedItemRankings = shownRows.map((item: LootItem) => itemRankingsMap[item.id])
        setAllItemRankings(sortedItemRankings)
        setScoredOn(asOfDate)

      } catch (err) {
        if (stale) return
        console.error('Error loading rankings:', err)
        // Keep the rankings already on screen when only the refresh failed.
        if (inBackground) {
          showNotification('error', SHEET_LOAD_ERROR)
          return
        }
        setAllItemRankings([])
        setSheetFailed(true)
      }

      setContentLoading(false)
    }

    void loadAllRankings().finally(() => { if (!stale) sheetLoadPending.current = false })
    return () => { stale = true }
  }, [selectedPhase, phaseTiers, guildId, guildSettings, raidTimeZone, masterSheetVisible, hasApprovedSubmission, canManageLoot, canViewMasterSheet, activeTeamId, teamsLoading, teamsFailed, awardRefresh, sheetReload])

  // Refresh Wowhead tooltips after items are loaded
  // Uses centralized debounced refresh to prevent excessive API calls
  useEffect(() => {
    if (allItemRankings.length > 0) {
      refreshWowheadTooltips(true) // Immediate on initial load
    }
  }, [allItemRankings])

  // Load aggregate loot list data when officer switches to aggregate view
  useEffect(() => {
    let stale = false
    const loadAggregateData = async () => {
      // Get active tier IDs for this phase
      const activeTierIds = phaseTiers
        .filter(t => t.is_guild_active !== false)
        .map(t => t.id)

      if (viewMode !== 'aggregate' || selectedPhase === null || !guildId || !canManageLoot || activeTierIds.length === 0 || teamsLoading || teamsFailed) {
        return
      }

      setAggregateLoading(true)
      setAggregateFailed(false)

      try {
        const items = await loadMasterSheetSummary(supabase, { guildId, activeTierIds, activeTeamId })
        if (stale) return
        setAggregateItems(items)
      } catch (err) {
        if (stale) return
        console.error('Error loading aggregate data:', err)
        setAggregateItems([])
        setAggregateFailed(true)
      }

      setAggregateLoading(false)
    }

    loadAggregateData()
    return () => { stale = true }
  }, [viewMode, selectedPhase, phaseTiers, guildId, canManageLoot, activeTeamId, teamsLoading, teamsFailed, aggregateReload])

  // Handle phase switching from query params. Each link is followed once, so
  // choosing another phase afterwards is not undone.
  const followedLinkRef = useRef<string | null>(null)
  useEffect(() => {
    const link = searchParams.toString()
    if (followedLinkRef.current === link) return
    const phaseParam = searchParams.get('phase')
    const itemId = searchParams.get('item')

    // If we have a phase parameter, switch to it and store scroll target
    if (phaseParam && phases.length > 0) {
      // A link may name any phase of a merged group; the sheet opens the group.
      const linkedPhase = parseInt(phaseParam)
      const phaseNum = resolvedGroups.find(g => g.phases.includes(linkedPhase))?.canonicalPhase ?? linkedPhase
      const phaseExists = phases.includes(phaseNum)
      followedLinkRef.current = link
      if (phaseExists && phaseNum !== selectedPhase) {
        if (itemId) {
          scrollPendingRef.current = itemId
        }
        setSelectedPhase(phaseNum)
      } else if (phaseExists && phaseNum === selectedPhase && itemId) {
        // Already on correct phase, just need to scroll
        scrollPendingRef.current = itemId
      }
    } else if (itemId && !phaseParam) {
      // No phase specified, just scroll to item
      scrollPendingRef.current = itemId
      followedLinkRef.current = link
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, selectedPhase, phases.length, resolvedGroups])

  // Scroll to item when items are loaded
  useEffect(() => {
    const itemId = scrollPendingRef.current

    if (itemId && allItemRankings.length > 0) {
      // Check if the item exists in current rankings
      const itemExists = allItemRankings.some(ir => ir.item.id === itemId)

      if (itemExists) {
        // The sheet mounts a moment after the rankings arrive.
        const timer = setTimeout(() => {
          if (!sheetRef.current) return
          sheetRef.current.scrollToItem(itemId)
          scrollPendingRef.current = null
        }, 600)

        return () => clearTimeout(timer)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allItemRankings.length])

  // Group items by raid tier first, then by boss within each tier (memoized for performance)
  const groupedByRaidTier = useMemo(() => {
    const grouped: Record<string, { tier: typeof phaseTiers[0], items: ItemRankings[] }> = {}
    allItemRankings.forEach(ir => {
      const tierId = ir.item.raid_tier_id || 'unknown'
      if (!grouped[tierId]) {
        const tier = phaseTiers.find(t => t.id === tierId)
        grouped[tierId] = { tier: tier || { id: tierId, name: 'Unknown', phase: 0, is_active: false, is_guild_active: false, master_sheet_visible: false, list_mode: 'known', expansion: { id: '', name: '' } }, items: [] }
      }
      grouped[tierId].items.push(ir)
    })
    return grouped
  }, [allItemRankings, phaseTiers])

  // Group items by boss within each tier (memoized for performance)
  const groupedByBoss = useMemo(() => {
    const grouped: Record<string, ItemRankings[]> = {}
    allItemRankings.forEach(ir => {
      const boss = normalizeBossName(ir.item.boss_name)
      if (!grouped[boss]) {
        grouped[boss] = []
      }
      grouped[boss].push(ir)
    })
    return grouped
  }, [allItemRankings])

  // Sort raid tiers by progression order (memoized)
  const sortedRaidTiers = useMemo(() =>
    Object.values(groupedByRaidTier).sort((a, b) =>
      getRaidTierOrder(a.tier.name) - getRaidTierOrder(b.tier.name)
    ),
    [groupedByRaidTier]
  )

  // Compute max rankings count across all items for consistent column widths
  // Minimum of 5 columns to prevent layout shift when data loads (skeleton assumes 5)
  const maxRankingsCount = useMemo(() => {
    let max = 0
    for (const { items } of sortedRaidTiers) {
      for (const ir of items) {
        if (ir.rankings.length > max) max = ir.rankings.length
      }
    }
    return Math.max(max, 5)
  }, [sortedRaidTiers])

  // Check if any tier in the selected phase is disabled (for officer warning)
  const hasDisabledTiers = useMemo(() => phaseTiers.some(t => t.is_guild_active === false), [phaseTiers])
  // Get active tiers for display in header
  const activePhaseTiers = useMemo(() => phaseTiers.filter(t => t.is_guild_active !== false), [phaseTiers])

  const bossNames = useMemo(() => Object.keys(groupedByBoss).sort((a, b) => getBossOrder(a) - getBossOrder(b)), [groupedByBoss])

  const scrollToBoss = useCallback((bossName: string) => {
    sheetRef.current?.scrollToBoss(bossName)
  }, [])

  const toggleBossCollapse = useCallback((bossName: string) => {
    setCollapsedBosses(prev => {
      const newSet = new Set(prev)
      if (newSet.has(bossName)) {
        newSet.delete(bossName)
      } else {
        newSet.add(bossName)
      }
      return newSet
    })
  }, [])

  const toggleRaidTierCollapse = useCallback((tierId: string) => {
    setCollapsedRaidTiers(prev => {
      const newSet = new Set(prev)
      if (newSet.has(tierId)) {
        newSet.delete(tierId)
      } else {
        newSet.add(tierId)
      }
      return newSet
    })
  }, [])

  const collapseAll = useCallback(() => {
    setCollapsedBosses(new Set(bossNames))
    setCollapsedRaidTiers(new Set(sortedRaidTiers.map(rt => rt.tier.id)))
  }, [bossNames, sortedRaidTiers])

  const expandAll = useCallback(() => {
    setCollapsedBosses(new Set())
    setCollapsedRaidTiers(new Set())
  }, [])

  // Handle comparison modal (for virtualized list)
  const handleCompare = useCallback((itemName: string, userRanking: PlayerRanking, winnerRanking: PlayerRanking) => {
    setComparisonData({
      itemName,
      userRanking,
      winnerRanking,
    })
    setShowScoreComparison(true)
    trackClientEvent('score_comparison_viewed')
  }, [])

  // Handle item candidate modal (officer-only)
  const [candidateModalData, setCandidateModalData] = useState<{
    item: BossLootItem
    rankings: PlayerRanking[]
  } | null>(null)
  // Read the open item's rankings from the sheet, so a refresh after an award
  // also moves the dialog on to the next raider.
  const candidateRankings = useMemo(() => {
    if (!candidateModalData) return []
    return allItemRankings.find(ir => ir.item.id === candidateModalData.item.id)?.rankings ?? candidateModalData.rankings
  }, [allItemRankings, candidateModalData])
  const candidateReceivedCount = useMemo(
    () => allItemRankings.find(ir => ir.item.id === candidateModalData?.item.id)?.receivedCount ?? 0,
    [allItemRankings, candidateModalData],
  )
  const handleAwardComplete = useCallback(() => setAwardRefresh(n => n + 1), [])

  const handleItemClick = useCallback((item: BossLootItem, rankings: PlayerRanking[]) => {
    setCandidateModalData({ item, rankings })
    trackClientEvent('item_candidate_modal_viewed')
  }, [])

  // Build set of character IDs that already received the selected item
  const candidateReceivedIds = useMemo(() => {
    if (!candidateModalData) return new Set<string>()
    // D-19: the key is the item's identity (wowhead id for items, 'need:<id>' for needs)
    const identity = itemIdentityKey(candidateModalData.item)
    const ids = new Set<string>()
    if (identity == null) return ids
    // Keys are `${character_id}-${identity}` — match candidates by checking their specific key
    for (const r of candidateRankings) {
      const key = `${r.character_id}-${identity}`
      if (lootReceivedCounts.has(key)) {
        ids.add(r.character_id)
      }
    }
    return ids
  }, [candidateModalData, candidateRankings, lootReceivedCounts])

  // Build the Gargul DFT export string. See `formatRankingsForGargul` in
  // domain/loot/gargul-dft.ts — it groups rows that share a wowhead id (e.g.
  // Nether Vortex from SSC + TK) into a single Gargul block, but preserves
  // every ranking so a raider who deliberately ranked both copies (weapon +
  // belt) gets prio on both drops.
  const buildGargulExport = useCallback((rankings: ItemRankings[]): string => {
    return formatRankingsForGargul(rankings, guildSettings?.decimal_places ?? 2)
  }, [guildSettings?.decimal_places])

  // Fetch rankings for a single tier
  const fetchTierRankings = async (tierId: string): Promise<ItemRankings[]> => {
    if (!guildId || !guildSettings || !activeGuild) return []

    // Any failed read here throws, so the export says it failed instead of
    // copying a list with a raid or a bonus missing.

    // Get all loot items for this tier
    const itemsResult = await supabase
      .from('loot_items')
      .select('id, name, boss_name, item_slot, wowhead_id, is_loot_council')
      .eq('raid_tier_id', tierId)
      // D-14: the Gargul import is item-only (a need has no wowhead id to match on)
      .eq('kind', 'item')
      .eq('is_available', true)
      .order('boss_name')
      .order('name')
    assertRead(itemsResult)
    const itemsData = itemsResult.data

    if (!itemsData || itemsData.length === 0) return []

    type TierLootItem = { id: string; name: string; boss_name: string; item_slot: string; wowhead_id: number; is_loot_council?: boolean }
    const itemIds = itemsData.map((i: TierLootItem) => i.id)

    // Fetch ranking submissions AND independent data (priorities, loot history, BLP) in parallel
    // These only depend on itemIds/tierId, not on each other. Rankings/subs/
    // chars/memberships go through the service-role visibility API so RLS on
    // loot_submission_items / loot_submissions / characters never drops an
    // ACTIVE member's rows; raiders without an active membership are left
    // out on purpose (GH #314). See the matching block in loadAllRankings.
    type TierRankingData = { rank: number; slot: number; submission_id: string; loot_item_id: string }
    type TierSubmissionData = { id: string; status: string; character_id: string | null }

    const tierVisibilityPromise = (async (): Promise<{
      rankings: TierRankingData[]
      submissions: TierSubmissionData[]
      characters: CharacterWithRelations[]
      memberships: (CharacterGuildMembership & { character_id: string })[]
      error?: string
    }> => {
      try {
        const res = await fetch('/api/master-sheet/visibility', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: guildId, item_ids: itemIds }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          return { rankings: [], submissions: [], characters: [], memberships: [], error: body.error || `HTTP ${res.status}` }
        }
        const payload = await res.json()
        return {
          rankings: payload.rankings || [],
          submissions: payload.submissions || [],
          characters: payload.characters || [],
          memberships: payload.memberships || [],
        }
      } catch (err) {
        return { rankings: [], submissions: [], characters: [], memberships: [], error: err instanceof Error ? err.message : 'unknown' }
      }
    })()

    const [
      tierVisibility,
      prioritiesMap,
      tierBlpDataMap,
    ] = await Promise.all([
      tierVisibilityPromise,

      // Item priorities for this tier
      fetchPriorities(guildId, tierId),

      // Loot-history-based skip is applied globally by the caller after all
      // tier fetches complete — see `handleExportToGargul`. Doing it per tier
      // double-counted awards for wowheads that span tiers (e.g. Nether
      // Vortex in SSC + TK), removing the character from both blocks.

      // BLP data for all items in this tier, in as many requests as the ids need
      guildSettings.blp_enabled ? fetchBlp(guildId, itemIds) : ({} as Record<string, number>),
    ])

    if (tierVisibility.error) throw new Error(`Failed to read rankings: ${tierVisibility.error}`)

    const allRankingsData = tierVisibility.rankings
    if (allRankingsData.length === 0) {
      return itemsData.map((item: TierLootItem) => ({ item, rankings: [] }))
    }

    let subsData = tierVisibility.submissions
    let charactersData = tierVisibility.characters
    const tierMembershipsData = tierVisibility.memberships

    // Team filter: scope to the selected team's members, but keep unassigned
    // raiders (on no team) so new members who haven't been rostered yet still
    // export — see buildTeamVisibility and the matching block in loadAllRankings.
    if (activeTeamId && charactersData.length > 0) {
      const isTeamVisible = buildTeamVisibility(await readTeamRoster(), activeTeamId)
      charactersData = charactersData.filter(c => isTeamVisible(c.id))
      subsData = subsData.filter(s => !!s.character_id && isTeamVisible(s.character_id))
    }

    if (subsData.length === 0 || charactersData.length === 0) {
      return itemsData.map((item: TierLootItem) => ({ item, rankings: [] }))
    }

    // Build membership lookup by character_id
    const tierMembershipByCharId = new Map<string, CharacterGuildMembership>(
      (tierMembershipsData || []).map((m: CharacterGuildMembership & { character_id: string }) => [m.character_id, m])
    )

    // Pre-calculate attendance for all characters in a single batched query
    const attendanceCache = await calculateAttendanceBatch(
      charactersData.map((c: CharacterWithRelations) => ({ id: c.id, user_id: c.user_id }))
    )

    // Pre-calculate donation bonus for all characters in one query.
    const donationCache = await calculateDonationsBatch(
      supabase,
      guildId,
      guildSettings,
      charactersData.map((c: CharacterWithRelations) => c.id),
    )

    // Determine minimum raids required for eligibility
    const minimumRaidDays = guildSettings.minimum_raid_days || 2
    const isMinimumGateMode = guildSettings.new_member_mode === 'minimum_gate'

    // Build rankings for each item
    const results: ItemRankings[] = []

    // Create lookup maps for O(1) access (performance optimization)
    const tierSubsById = new Map<string, TierSubmissionData>(subsData.map((s: TierSubmissionData) => [s.id, s]))
    const tierCharacterById = new Map<string, CharacterWithRelations>(charactersData.map((c: CharacterWithRelations) => [c.id, c]))

    const asOfDate = guildToday(raidTimeZone)

    for (const item of itemsData) {
      // Sort by rank descending so the caller's global receive-skip drops the
      // highest-ranked entries first (their top picks leave the prio).
      const itemRankingsData = allRankingsData
        .filter((r: TierRankingData) => r.loot_item_id === item.id)
        .sort((a: TierRankingData, b: TierRankingData) => b.rank - a.rank)
      const rankings: PlayerRanking[] = []

      for (const r of itemRankingsData) {
        const sub = tierSubsById.get(r.submission_id)
        if (!sub) continue

        const character = sub.character_id ? tierCharacterById.get(sub.character_id) : undefined
        if (!character) continue

        const attendanceData = attendanceCache[character.id] || { score: 0, raidsAttended: 0, raidsInWindow: 0, isEligible: true }
        const guildMembership = tierMembershipByCharId.get(character.id)
        const charClass = Array.isArray(character.class) ? character.class[0] : character.class
        const charSpec = Array.isArray(character.spec) ? character.spec[0] : character.spec
        const specName = charSpec?.name || null
        const className = charClass?.name || null
        let specRoles: string[] = []
        if (specName && className) {
          const fullSpecName = className === specName ? className : `${specName} ${className}`
          specRoles = getSpecRoles(fullSpecName)
        }

        const membershipStatus = guildMembership?.membership_status || 'full'
        const tierBlpKey = `${character.id}-${item.id}`
        const scoreResult = computeScore({
          itemRank: r.rank,
          character: {
            characterId: character.id,
            specId: character.spec_id || null,
            specRoles,
            guildRank: guildMembership?.role || 'Member',
            membershipStatus,
          },
          attendance: attendanceData,
          config: guildSettings,
          itemPriority: prioritiesMap[item.id] || null,
          timesPassed: tierBlpDataMap[tierBlpKey] || 0,
          donationBonus: donationCache[character.id] ?? 0,
          asOfDate,
        })

        rankings.push({
          player_name: character.name || 'Unknown',
          class_name: charClass?.name || 'Unknown',
          class_color: charClass?.color_hex || '#888888',
          loot_score: scoreResult.total,
          rank: r.rank,
          slot: r.slot,
          attendance_score: scoreResult.components.attendanceScore,
          role_modifier: scoreResult.components.rankModifier,
          role_bonus: scoreResult.components.roleBonus,
          priority_bonus: scoreResult.components.priorityBonus,
          bad_luck_bonus: scoreResult.components.badLuckBonus,
          trial_penalty: scoreResult.components.trialPenalty,
          donation_bonus: scoreResult.components.donationBonus,
          raider_bonus: scoreResult.components.raiderBonus,
          is_trial: membershipStatus === 'trial',
          character_id: character.id,
          raids_attended: attendanceData.raidsAttended,
          is_eligible: attendanceData.isEligible,
        })
      }

      // Sort by loot score (highest first)
      rankings.sort((a, b) => b.loot_score - a.loot_score)
      results.push({ item, rankings })
    }

    return results
  }

  const handleExportToGargul = async () => {
    if (!guildId || !guildSettings || raidTiers.length === 0) {
      showNotification('error', 'Couldn\'t export data. Check your guild settings.')
      return
    }

    setIsExporting(true)

    try {
      // Fetch per-tier rankings in parallel with the guild-wide loot history.
      // The skip-already-awarded rule is applied globally below — see
      // `applyGlobalReceiveSkip`. Doing it inside `fetchTierRankings` used to
      // double-count awards for wowheads that span tiers (Nether Vortex in
      // SSC + TK), and one award would drop the raider from both blocks.
      const [tierResults, lootHistoryData] = await Promise.all([
        Promise.all(raidTiers.map(tier => fetchTierRankings(tier.id))),
        selectAllPagesOrThrow<{ character_id: string; loot_item: { id: string; wowhead_id: number | null; kind: string | null } | null }>('loot history', (start, end) =>
          supabase
            .from('loot_history')
            .select('character_id, loot_item:loot_items(id, wowhead_id, kind)')
            .eq('guild_id', guildId)
            .order('id', { ascending: true })
            .range(start, end)
        ),
      ])

      const receivedByCharAndWowhead = new Map<string, number>()
      for (const h of lootHistoryData) {
        // D-19: identical strings for items; a need award keys on 'need:<id>',
        // which no item-only export row carries, so it never skips an item.
        const identity = itemIdentityKey(h.loot_item)
        if (identity == null) continue
        const key = `${h.character_id}-${identity}`
        receivedByCharAndWowhead.set(key, (receivedByCharAndWowhead.get(key) || 0) + 1)
      }

      const allTiersRankings = applyGlobalReceiveSkip(tierResults.flat(), receivedByCharAndWowhead)

      const exportData = buildGargulExport(allTiersRankings)

      if (!exportData) {
        showNotification('warning', 'No ranked items found to export. Make sure submissions are approved.')
        return
      }

      try {
        await navigator.clipboard.writeText(exportData)
      } catch {
        // Clipboard API can fail if page loses focus during the async fetch.
        // Fall back to the legacy execCommand approach.
        const textarea = document.createElement('textarea')
        textarea.value = exportData
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      const itemCount = exportData.split(';').filter(s => s.includes('^')).length
      trackClientEvent('gargul_export_completed', { item_count: itemCount, tier_count: raidTiers.length })
      showNotification('success', `Copied ${countOf(itemCount, 'item')} from ${countOf(raidTiers.length, 'raid tier')} to clipboard`)
    } catch (err) {
      console.error('Export error:', err)
      showNotification('error', 'Couldn\'t export data. Try again.')
    } finally {
      setIsExporting(false)
    }
  }

  // True once content has loaded and the active expansion has zero raid
  // tiers (a new expansion such as WoW Forever, or every current tier
  // disabled). Drives the shared no-raids empty state below.
  const noRaidTiers = !contentLoading && raidTiers.length === 0

  return (
    <ExpansionGuard serverHeading={serverHeading} fallback={<MasterSheetPageSkeleton />}>
      <div className="font-poppins">
        {/* Header - Always visible */}
        <div className="p-4 sm:p-6 lg:p-8 pb-1.5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            {initialLoading && serverHeading ? (
              serverHeading
            ) : (
              <div>
                <Heading level={1} emblem="trophy">
                  Loot Rankings{!initialLoading && selectedPhase !== null && <span className="hidden sm:inline text-muted-foreground"> · P{selectedPhase}{activePhaseTiers.length > 0 ? ` ${activePhaseTiers.map(t => getRaidShorthand(t.name)).join(', ')}` : ''}</span>}
                </Heading>
                <p className="text-muted-foreground mt-1 text-base">
                  {viewMode === 'aggregate' && canManageLoot
                    ? 'Most wanted items across the guild'
                    : 'All ranked players for each item'}
                </p>
              </div>
            )}
            {/* On a phone the two buttons share one row, so the sheet starts higher. */}
            <div className="flex flex-wrap items-center gap-2">
              {hasTeams && (
                <TeamSelector
                  teams={teams}
                  activeTeamId={activeTeamId}
                  onTeamChange={setTeam}
                  className="w-full sm:w-40"
                />
              )}
              <Button
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => { setShowScoreBreakdown(true); trackClientEvent('score_breakdown_viewed') }}
              >
                <HugeiconsIcon icon={InformationCircleIcon} size={18} />
                <span className="hidden sm:inline">How scores work</span>
                <span className="sm:hidden">Scores</span>
              </Button>
              {canManageLoot && (
                <Button
                  onClick={handleExportToGargul}
                  disabled={contentLoading || teamsLoading || teamsFailed || raidTiers.length === 0 || isExporting}
                  loading={isExporting}
                  loadingText="Exporting…"
                  className="flex-1 sm:flex-none"
                >
                  <Image src="/icons/gargul.png" alt="Gargul" width={20} height={20} priority />
                  <span className="hidden sm:inline">Export to Gargul</span>
                  <span className="sm:hidden">Export</span>
                  <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Phase Tabs - Sticky */}
        {initialLoading ? (
          <div className="sticky top-14 sm:top-0 z-20 px-4 sm:px-6 lg:px-8 py-2.5 bg-background">
            <TierTabsSkeleton />
          </div>
        ) : phases.length > 0 && (
          <div className="sticky top-14 sm:top-0 z-20 px-4 sm:px-6 lg:px-8 py-2.5 bg-background">
            <div className="flex items-center gap-3">
              {/* Mobile: Dropdown selector */}
              <div className="sm:hidden flex-1">
                <Select
                  variant="rounded"
                  size="sm"
                  value={selectedPhase ?? ''}
                  aria-label="Phase"
                  onChange={(e) => setSelectedPhase(parseInt(e.target.value))}
                  className="w-full bg-background-elevated font-medium"
                >
                  {resolvedGroups.map((group) => {
                    const phaseSet = new Set(group.phases)
                    const tiersInGroup = raidTiers.filter(t => t.phase != null && phaseSet.has(t.phase))
                    const activeTiersInGroup = tiersInGroup.filter(t => t.is_guild_active !== false)
                    const allDisabled = tiersInGroup.every(t => t.is_guild_active === false)
                    const raidNames = activeTiersInGroup.map(t => getRaidShorthand(t.name)).join(', ')
                    return (
                      <option key={group.canonicalPhase} value={group.canonicalPhase}>
                        {getPhaseGroupShortLabel(group)} {raidNames}{allDisabled ? ' (Off)' : ''}
                      </option>
                    )
                  })}
                </Select>
              </div>
              {/* Desktop: Horizontal tabs */}
              <HorizontalScroll containerClassName="hidden sm:flex flex-1 min-w-0">
                <div className="flex gap-2 pr-3">
                  {resolvedGroups.map((group) => {
                    const phaseSet = new Set(group.phases)
                    const tiersInGroup = raidTiers.filter(t => t.phase != null && phaseSet.has(t.phase))
                    const activeTiersInGroup = tiersInGroup.filter(t => t.is_guild_active !== false)
                    const allDisabled = tiersInGroup.every(t => t.is_guild_active === false)
                    const isSelected = selectedPhase === group.canonicalPhase
                    const raidNames = activeTiersInGroup.map(t => getRaidShorthand(t.name)).join(', ')
                    // Get the first active tier for the icon, or first tier if none active
                    const iconTier = activeTiersInGroup[0] || tiersInGroup[0]
                    return (
                      <Button
                        key={group.canonicalPhase}
                        variant="ghost"
                        onClick={() => setSelectedPhase(group.canonicalPhase)}
                        aria-pressed={isSelected}
                        className={`px-5 py-2.5 rounded-[40px] whitespace-nowrap text-13 font-medium transition-all border ${
                          isSelected
                            ? allDisabled
                              ? 'bg-muted/50 border-border text-muted-foreground'
                              : 'bg-foreground/10 dark:bg-foreground/20 border-foreground/50 text-foreground hover:bg-foreground/15 dark:hover:bg-foreground/25'
                            : allDisabled
                              ? 'bg-background-elevated/50 border-border/50 text-muted-foreground hover:bg-muted/50 opacity-60'
                              : 'bg-background-elevated border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-11 font-bold ${
                            isSelected
                              ? allDisabled
                                ? 'bg-muted text-muted-foreground'
                                : 'bg-foreground text-background'
                              : allDisabled
                                ? 'bg-foreground/5 text-muted-foreground'
                                : 'bg-foreground/10 text-foreground-secondary'
                          }`}>{getPhaseGroupShortLabel(group)}</span>
                          {iconTier && (
                            <img
                              src={getRaidIcon(iconTier.name, getGuildGame(activeGuild))}
                              alt=""
                              width={20}
                              height={20}
                              className="w-5 h-5 rounded border border-border/50"
                            />
                          )}
                          <span>{raidNames}</span>
                          {allDisabled && <span className="text-11 uppercase tracking-wide">Off</span>}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </HorizontalScroll>
              {/* Officer View Toggle */}
              {canManageLoot && (
                <>
                  {/* Mobile: Dropdown */}
                  <div className="sm:hidden">
                    <Select
                      variant="rounded"
                      size="sm"
                      value={viewMode}
                      aria-label="View"
                      onChange={(e) => setViewMode(e.target.value as 'rankings' | 'aggregate' | 'raid')}
                      className="bg-background-elevated font-medium"
                    >
                      <option value="rankings">Rankings</option>
                      <option value="aggregate">Summary</option>
                      <option value="raid">Raid mode</option>
                    </Select>
                  </div>
                  {/* Desktop: Toggle buttons */}
                  <SegmentedControl
                    options={[
                      { value: 'rankings', label: 'Rankings' },
                      { value: 'aggregate', label: 'Summary' },
                      { value: 'raid', label: 'Raid mode' },
                    ]}
                    value={viewMode}
                    onChange={setViewMode}
                    className="hidden sm:inline-flex flex-shrink-0"
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Boss Quick Navigation - Sticky below tier tabs (rankings view only) */}
        {/* Skeleton placeholder during loading to prevent CLS */}
        {(initialLoading || contentLoading) && viewMode === 'rankings' && <MasterSheetBossNavSkeleton />}
        {!initialLoading && !contentLoading && bossNames.length > 0 && viewMode === 'rankings' && (
          <div className="sticky top-[112px] sm:top-[56px] z-20 px-4 sm:px-6 lg:px-8 py-2.5 bg-background">
            {/* Mobile: Dropdown + Expand/Collapse */}
            <div className="sm:hidden flex gap-2">
              <Select
                variant="rounded"
                size="sm"
                aria-label="Jump to boss"
                onChange={(e) => {
                  if (e.target.value) scrollToBoss(e.target.value)
                  e.target.value = '' // Reset to placeholder
                }}
                defaultValue=""
                className="flex-1 bg-background-elevated font-medium"
              >
                <option value="" disabled>Jump to boss...</option>
                {bossNames.map((boss) => (
                  <option key={boss} value={boss}>{boss}</option>
                ))}
              </Select>
              <Button
                variant="outline"
                size="sm"
                onClick={expandAll}
              >
                Expand
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={collapseAll}
              >
                Collapse
              </Button>
            </div>
            {/* Desktop: Horizontal chips + Expand/Collapse */}
            <div className="hidden sm:flex gap-3 items-center">
              {/* Boss chips container with horizontal scroll */}
              <HorizontalScroll containerClassName="flex-1 min-w-0">
                <div className="flex gap-2">
                  {bossNames.map((boss) => (
                    <Button
                      key={boss}
                      variant="outline"
                      size="sm"
                      onClick={() => scrollToBoss(boss)}
                    >
                      {getBossImage(boss) && (
                        <img
                          src={getBossImage(boss)!}
                          alt=""
                          width={16}
                          height={16}
                          className="w-4 h-4 rounded border border-border/50"
                        />
                      )}
                      {boss}
                    </Button>
                  ))}
                </div>
              </HorizontalScroll>
              {/* Expand/Collapse buttons */}
              <div className="flex-shrink-0 flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={expandAll}
                >
                  Expand all
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={collapseAll}
                >
                  Collapse all
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <div className="px-4 sm:px-6 lg:px-8 pt-1.5 pb-6 space-y-6">

        {/* Content Loading State */}
        {(initialLoading || teamsLoading || contentLoading || !contentReady) ? (
          <LoadingRegion label="Loading loot rankings">
            <MasterSheetContentSkeleton />
          </LoadingRegion>
        ) : (
        <div className="animate-fade-in">
        {/* Master Sheet Access Gates. A failed load comes first: a gate can't
            tell "no approved list" from "couldn't check". */}
        {setupFailed ? (
          <ErrorState message={SHEET_LOAD_ERROR} onRetry={retrySetup} variant="card" size="lg" />
        ) : !canManageLoot && !canViewMasterSheet && !hasApprovedSubmission ? (
          <Card className="p-12 text-center">
            <div className="max-w-md mx-auto">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-3xl">🔒</span>
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Submit your loot list first</h3>
              <p className="text-muted-foreground">
                You need an approved loot list before you can view the master sheet. Submit your list and wait for officer approval.
              </p>
            </div>
          </Card>
        ) : ranksOn && rankingsHold && !canManageLoot && !canViewMasterSheet ? (
          <Card className="p-12 text-center">
            <div className="max-w-md mx-auto">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-3xl">🔒</span>
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Rankings are hidden until the deadline</h3>
              <p className="text-muted-foreground">
                {rankingsHold.deadline
                  ? `Your officers hid the rankings while lists are open. You can see them here after ${formatMoment(rankingsHold.deadline)}.`
                  : "Your officers hid the rankings while lists are open. They haven't set a deadline yet."}
              </p>
            </div>
          </Card>
        ) : !masterSheetVisible && !canManageLoot && !canViewMasterSheet ? (
          <Card className="p-12 text-center">
            <div className="max-w-md mx-auto">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-3xl">🔒</span>
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Master sheet not available</h3>
              <p className="text-muted-foreground">
                The loot rankings for this raid tier are currently hidden. Officers will make them visible once the submission deadline has passed.
              </p>
            </div>
          </Card>
        ) : (
          <>
            {/* Hidden-sheet preview banner — shown to anyone bypassing the
                visibility gate (officers + roles granted view_master_sheet). */}
            {!masterSheetVisible && (canManageLoot || canViewMasterSheet) && (
              <div className="bg-info/10 border border-info/30 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <span className="text-xl">👁️</span>
                  <div>
                    <p className="text-foreground font-semibold">Hidden sheet preview</p>
                    <p className="text-muted-foreground text-sm">
                      {ranksOn && rankingsHold?.deadline
                        ? `The master sheet is hidden from raiders until ${formatMoment(rankingsHold.deadline)}.`
                        : 'The master sheet is currently hidden from raiders.'}{' '}
                      You can see these rankings because of your role.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Officer Viewing Disabled Tiers Badge */}
            {hasDisabledTiers && canManageLoot && (
              <div className="bg-amber-950/50 border border-amber-600/50 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <span className="text-xl">⚠️</span>
                  <div>
                    <p className="text-amber-200 font-semibold">Some raid tiers disabled</p>
                    <p className="text-amber-300 text-sm">
                      One or more raid tiers in this phase are disabled. Their items won&apos;t appear in member views.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Aggregate View (Officer Only) */}
            {noRaidTiers ? (
              <NoRaidsEmptyState game={getGuildGame(activeGuild)} />
            ) : teamsFailed ? (
              <ErrorState message={SHEET_LOAD_ERROR} onRetry={retryTeams} variant="card" size="lg" />
            ) : viewMode === 'aggregate' && canManageLoot ? (
              aggregateFailed ? (
                <ErrorState message={SHEET_LOAD_ERROR} onRetry={() => setAggregateReload(n => n + 1)} variant="card" size="lg" />
              ) : (
                <LootListSummaryView
                  items={aggregateItems}
                  loading={aggregateLoading}
                  bosses={[...new Set(aggregateItems.map(i => i.boss_name))].sort()}
                  selectedBoss={aggregateBossFilter}
                  onBossFilter={setAggregateBossFilter}
                />
              )
            ) : sheetFailed ? (
              // Rankings and Raid mode read the same sheet.
              <ErrorState message={SHEET_LOAD_ERROR} onRetry={() => setSheetReload(n => n + 1)} variant="card" size="lg" />
            ) : viewMode === 'raid' && canManageLoot ? (
              <RaidModeView
                sortedRaidTiers={sortedRaidTiers}
                onItemClick={handleItemClick}
                decimalPlaces={guildSettings?.decimal_places ?? 2}
              />
            ) : (
            <>
            {/* Loot Table */}
            {sortedRaidTiers.length === 0 ? (
              <EmptyState
                art="podium"
                title="No rankings yet"
                description={canManageLoot
                  ? "Rankings show up once raiders submit their Loot Lists and you approve them."
                  : "Rankings show up after you submit your Loot List and an Officer approves it."
                }
                variant="card"
                action={canManageLoot
                  ? hasPermission('manage_submissions') ? { label: 'View submissions', onClick: () => router.push('/loot-submissions'), variant: 'primary' as const } : undefined
                  : hasApprovedSubmission ? undefined : { label: 'Create my loot list', onClick: () => router.push('/loot-list'), variant: 'primary' as const }
                }
              />
            ) : (
              <VirtualizedMasterSheet
                ref={sheetRef}
                sortedRaidTiers={sortedRaidTiers}
                collapsedRaidTiers={collapsedRaidTiers}
                collapsedBosses={collapsedBosses}
                onToggleRaidTierCollapse={toggleRaidTierCollapse}
                onToggleBossCollapse={toggleBossCollapse}
                activeCharacterId={activeCharacter?.id}
                isOfficer={canManageLoot}
                guildSettings={guildSettings ?? undefined}
                asOfDate={scoredOn}
                onCompare={handleCompare}
                onItemClick={canManageLoot ? handleItemClick : undefined}
                maxRankingsCount={maxRankingsCount}
                game={getGuildGame(activeGuild)}
              />
            )}
            </>
            )}
          </>
        )}
        </div>
        )}

        {/* Legend (rankings view only, hidden during loading to prevent CLS) */}
        {viewMode === 'rankings' && contentReady && !initialLoading && !contentLoading && !setupFailed && !teamsFailed && !sheetFailed && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-foreground-muted text-12">
              Scores = item rank + attendance + role modifiers + priority bonuses + trial penalty. Ties go to roll. <span className="inline-flex items-center gap-1"><TrialMark /> = Trial member <InfoTooltip content="Trial members receive a score penalty configured by officers. The penalty is removed when promoted to full member." iconSize={12} /></span>{guildSettings?.new_member_mode === 'minimum_gate' && <> <span className="inline-flex items-center gap-1"><span className="text-destructive" aria-hidden="true">⊘</span> = Ineligible <InfoTooltip content={`Must attend ${guildSettings?.minimum_raid_days || 2}+ raids before becoming eligible for loot. Score still tracks in the background.`} iconSize={12} /></span></>}
            </p>
            {Object.keys(itemPriorities).length > 0 && (
              <p className="text-foreground-muted text-12">
                {Object.keys(itemPriorities).length} items with priority
              </p>
            )}
          </div>
        </Card>
        )}

        {/* Score Breakdown Modal */}
        <ScoreBreakdownModal
          open={showScoreBreakdown}
          onClose={() => setShowScoreBreakdown(false)}
          guildSettings={guildSettings}
        />

        {/* Score Comparison Modal */}
        <ScoreComparisonModal
          open={showScoreComparison}
          onClose={() => setShowScoreComparison(false)}
          itemName={comparisonData.itemName}
          userRanking={comparisonData.userRanking}
          winnerRanking={comparisonData.winnerRanking}
          decimalPlaces={guildSettings?.decimal_places ?? 2}
          config={guildSettings ?? undefined}
        />

        {/* Item Candidate Modal (officer-only) */}
        {canManageLoot && (
          <ItemCandidateModal
            open={!!candidateModalData}
            onClose={() => setCandidateModalData(null)}
            item={candidateModalData?.item ?? null}
            rankings={candidateRankings}
            priority={candidateModalData?.item ? (itemPriorities[candidateModalData.item.id] ?? null) : null}
            receivedCharacterIds={candidateReceivedIds}
            receivedCount={candidateReceivedCount}
            guildSettings={guildSettings ?? {}}
            asOfDate={scoredOn}
            guildId={guildId}
            isOfficer={canManageLoot}
            raidTierId={candidateModalData?.item?.raid_tier_id}
            awardRaid={awardRaid}
            onAwardComplete={handleAwardComplete}
          />
        )}
        </div>
      </div>
    </ExpansionGuard>
  )
}
