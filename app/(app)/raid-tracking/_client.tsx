'use client'

import { createClient } from '@/utils/supabase/client'
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { HugeiconsIcon } from '@hugeicons/react'
import { PlusSignIcon } from '@hugeicons/core-free-icons'
import nextDynamic from 'next/dynamic'
import { Card } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/error-state'
import { LOOT_HISTORY_LOAD_ERROR } from './components/load-errors'
import { diffAttendance, diffLoot, lootToText, numberNewAwards, type SavedAttendance } from './components/import-diff'
import { sendAttendanceBulk, importSaveFailureMessage, type AttendanceSaveFailure } from './components/attendance-save'

const LootHistoryTab = nextDynamic(() => import('./components/LootHistoryTab'), {
  // The same placeholder the tab shows for its first read, so nothing swaps.
  loading: () => <LootHistorySkeleton />,
})
import { RaidTrackingPageSkeleton } from '@/components/ui/skeletons'
import { LootHistorySkeleton } from './components/LootHistorySkeleton'
import { Heading, Text } from '@/components/ui/typography'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { parseRosterNames, createRosterMatcher, countRosterMatches, nameSimilarity } from '@/domain/guild/roster-name-match'
import type { GuildExpansion } from '@/app/contexts/ExpansionContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useConfirm } from '@/components/ui/confirm-modal'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { trackClientEvent } from '@/utils/analytics/client'
import { parseDate, toDateString } from '@/utils/date'
import { useRaidTeam } from '@/app/hooks/useRaidTeam'
import { isDateScheduled } from '@/domain/raid-team/schedule-history'
import { teamIdsByCharacter } from '@/domain/raid-team/membership'
import { resolveRaidDays } from '@/domain/raid-team/settings'
import { TeamSelector } from '@/app/components/TeamSelector'
import { paginatedSelect, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { findByWowheadId, wowheadIdCandidates } from '@/domain/loot/faction-item-aliases'
import { wowheadIdForDisplay } from '@/domain/loot/item-identity'
import { findGuildLootItemsByWowheadIds } from '@/lib/loot/guild-scoped-lookup'
import type {
  Member,
  RaidLootEntry,
  LootItem,
  RaidEvent,
  AttendanceStatus,
  UnlinkedAttendee,
} from './components/types'
import { getCellState, type CellState } from './components/cell-state'
import { buildRaidRosters, compareRaidTeams, pickRaidsToShow, raidDayKey } from './components/raid-nights'
import { readAwardResult } from '@/domain/loot/award-copies'
import { countOf } from '@/lib/count-of'
import type { RecordLootInput, RecordLootOutcome } from './components/record-loot'
// Modals are lazy-loaded so their JS doesn't ship in the initial bundle.
// Combined with conditional render below, each chunk fetches on first open.
const SkipDayModal = nextDynamic(
  () => import('./components/SkipDayModal').then((m) => m.SkipDayModal),
  { ssr: false }
)
const BonusRaidModal = nextDynamic(
  () => import('./components/BonusRaidModal').then((m) => m.BonusRaidModal),
  { ssr: false }
)
const ReassignLootModal = nextDynamic(
  () => import('./components/ReassignLootModal').then((m) => m.ReassignLootModal),
  { ssr: false }
)
const LootItemSelectionModal = nextDynamic(
  () => import('./components/LootItemSelectionModal').then((m) => m.LootItemSelectionModal),
  { ssr: false }
)
const AttendeeResolutionModal = nextDynamic(
  () => import('./components/AttendeeResolutionModal').then((m) => m.AttendeeResolutionModal),
  { ssr: false }
)
const RecordLootModal = nextDynamic(
  () => import('./components/RecordLootModal').then((m) => m.RecordLootModal),
  { ssr: false }
)
const ImportModal = nextDynamic(
  () => import('./components/ImportModal').then((m) => m.ImportModal),
  { ssr: false }
)
import { RaidCard } from './components/RaidCard'
import { WeekGroup } from './components/WeekGroup'

interface GuildSettings {
  raid_days_per_week?: number | null
  first_raid_day?: number | null
  second_raid_day?: number | null
  third_raid_day?: number | null
  fourth_raid_day?: number | null
  fifth_raid_day?: number | null
  use_signups?: boolean | null
  raid_summary_channel_id?: string | null
  wcl_guild_url?: string | null
}

interface LinkedAttendanceUpdate {
  raid_event_id: string
  character_id: string
  user_id: string | null
  signed_up: boolean
  attended: boolean
  no_call_no_show: boolean
  was_late: boolean
  was_benched: boolean
  is_excused: boolean
}

interface UnlinkedAttendanceUpdate {
  raid_event_id: string
  character_name: string
  signed_up: boolean
  attended: boolean
  no_call_no_show: boolean
  was_late: boolean
  was_benched: boolean
  is_excused: boolean
}

const RAID_LOAD_ERROR = "Couldn't load raid days. Check your connection and try again."

export default function RaidTrackingPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [raidDates, setRaidDates] = useState<RaidEvent[]>([])
  const [attendance, setAttendance] = useState<Record<string, Record<string, AttendanceStatus>>>({})
  const [unlinkedAttendees, setUnlinkedAttendees] = useState<Record<string, UnlinkedAttendee[]>>({})
  const [raidLoot, setRaidLoot] = useState<Record<string, RaidLootEntry[]>>({})
  const [raidSummaryCounts, setRaidSummaryCounts] = useState<Record<string, { attended: number; signedUp: number; loot: number }>>({})
  const [expandedRaids, setExpandedRaids] = useState<Set<string>>(new Set())
  const [expandedWeeks, setExpandedWeeks] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // Raids whose attendance could not be read; their rows must not look unmarked.
  const [failedRaids, setFailedRaids] = useState<Set<string>>(new Set())
  const [guildSettings, setGuildSettings] = useState<GuildSettings | null>(null)
  const [showSkipModal, setShowSkipModal] = useState<{ raidId: string, date: string } | null>(null)
  const [skipReason, setSkipReason] = useState('')
  const [showImportModal, setShowImportModal] = useState<{ raidId: string, date: string, isEdit: boolean } | null>(null)
  const [showBonusModal, setShowBonusModal] = useState(false)
  const [bonusDate, setBonusDate] = useState('')
  const [bonusNotes, setBonusNotes] = useState('')
  const [creatingBonus, setCreatingBonus] = useState(false)

  // Unified import form state
  const [attendanceData, setAttendanceData] = useState('')
  const [lootData, setLootData] = useState('')
  const [signupsData, setSignupsData] = useState('')
  // Track initial values to detect changes
  const [initialAttendanceData, setInitialAttendanceData] = useState('')
  const [initialLootData, setInitialLootData] = useState('')
  const [initialSignupsData, setInitialSignupsData] = useState('')

  const [lootItems, setLootItems] = useState<LootItem[]>([])
  const [pendingLootImports, setPendingLootImports] = useState<{ date: string, itemId: number, characterName: string, matchedItem?: LootItem, matchedCharacter?: Member | null, needsItemSelection?: boolean }[]>([])
  const [showLootSelectionModal, setShowLootSelectionModal] = useState<{ index: number, itemId: number, characterName: string } | null>(null)
  const [lootSearchQuery, setLootSearchQuery] = useState('')
  const [characterAliases, setCharacterAliases] = useState<{ id: string; alias_name: string; character_id: string }[]>([])
  const [showAttendeeResolutionModal, setShowAttendeeResolutionModal] = useState<{ index: number; name: string } | null>(null)
  const [unmatchedAttendeeNames, setUnmatchedAttendeeNames] = useState<string[]>([])
  const [attendeeSearchQuery, setAttendeeSearchQuery] = useState('')
  const [rememberAlias, setRememberAlias] = useState(true)
  const [resolvedAttendees, setResolvedAttendees] = useState<Map<string, { member: Member; remember: boolean }>>(new Map())
  const [pendingImportData, setPendingImportData] = useState<{ attendanceNames: string[]; signupNames: string[] } | null>(null)
  const [importing, setImporting] = useState(false)
  const [postingDiscord, setPostingDiscord] = useState<string | null>(null)
  const [linkingWcl, setLinkingWcl] = useState<string | null>(null)
  // The raid day whose unskip is saving, the skip being saved, and the award
  // being moved, so the control that started each one shows it is working.
  const [unskippingRaid, setUnskippingRaid] = useState<string | null>(null)
  const [skippingDay, setSkippingDay] = useState(false)
  const [reassigningLootId, setReassigningLootId] = useState<string | null>(null)
  // raidId currently being prepared for import (loadLootItems + optional loadRaidAttendance)
  const [openingImport, setOpeningImport] = useState<string | null>(null)
  // Record loot modal: the raid day a drop is being recorded for, and the
  // raidId whose loot tables are still loading before it opens.
  const [recordLootTarget, setRecordLootTarget] = useState<{ raidId: string; date: string } | null>(null)
  const [openingRecordLoot, setOpeningRecordLoot] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'tracking' | 'history'>('tracking')

  // Reassign loot modal state
  const [reassignModal, setReassignModal] = useState<{
    raidId: string
    lootEntries: RaidLootEntry[]
    currentMember: Member
  } | null>(null)

  // For legacy compatibility
  const [importData, setImportData] = useState('')
  const [importType, setImportType] = useState<'attendance' | 'loot' | 'signup'>('attendance')

  const supabase = createClient()
  const router = useRouter()
  const { activeGuild, hasPermission, loading: guildLoading, currentExpansion, user } = useGuildContext()
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()
  const {
    activeTeamId, activeTeam, teams, hasTeams, setTeam,
    loading: teamsLoading, loadFailed: teamsFailed, retry: retryTeams,
  } = useRaidTeam()

  // Snapshot of state read inside stable action handlers. Keeping these out of
  // useCallback deps lets the handlers stay reference-stable across renders,
  // which is what makes React.memo on RaidCard actually skip work when only
  // one raid's data changed.
  const latestRef = useRef({
    attendance,
    members,
    raidLoot,
    unlinkedAttendees,
    raidDates,
    activeGuild,
    currentExpansion,
    reassignModal,
    postingDiscord,
    linkingWcl,
    teams,
    activeTeamId,
  })
  useEffect(() => {
    latestRef.current = {
      attendance,
      members,
      raidLoot,
      unlinkedAttendees,
      raidDates,
      activeGuild,
      currentExpansion,
      reassignModal,
      postingDiscord,
      linkingWcl,
      teams,
      activeTeamId,
    }
  })

  useEffect(() => {
    document.title = activeTab === 'tracking' ? 'LootList+ • Raid Tracking' : 'LootList+ • Loot History'
  }, [activeTab])

  useEffect(() => {
    if (activeGuild?.id) trackClientEvent('admin_raid_tracking_viewed', { guild_id: activeGuild.id })
  }, [activeGuild?.id])

  // Populate form when opening edit modal - pre-fill attendance and loot from saved data
  useEffect(() => {
    if (showImportModal?.isEdit) {
      const raidId = showImportModal.raidId
      const raidDate = showImportModal.date

      // Pre-fill attendance from saved attendance records
      const raidAttendance = attendance[raidId]
      if (raidAttendance) {
        const attendedNames: string[] = []
        Object.entries(raidAttendance).forEach(([characterId, status]) => {
          if (status.attended) {
            const member = members.find(m => m.character_id === characterId)
            if (member) attendedNames.push(member.character_name)
          }
        })
        // Also include unlinked attendees
        const unlinked = unlinkedAttendees[raidId] || []
        unlinked.forEach(u => {
          if (u.status?.attended && u.character_name) attendedNames.push(u.character_name)
        })
        const attendanceStr = attendedNames.join('\n')
        setAttendanceData(attendanceStr)
        setInitialAttendanceData(attendanceStr)
      } else {
        setAttendanceData('')
        setInitialAttendanceData('')
      }

      // Pre-fill signups from saved attendance records (signed_up flag)
      if (raidAttendance) {
        const signedUpNames: string[] = []
        Object.entries(raidAttendance).forEach(([characterId, status]) => {
          if (status.signed_up) {
            const member = members.find(m => m.character_id === characterId)
            if (member) signedUpNames.push(member.character_name)
          }
        })
        const unlinked = unlinkedAttendees[raidId] || []
        unlinked.forEach(u => {
          if (u.status?.signed_up && u.character_name) signedUpNames.push(u.character_name)
        })
        const signupsStr = signedUpNames.join('\n')
        setSignupsData(signupsStr)
        setInitialSignupsData(signupsStr)
      } else {
        setSignupsData('')
        setInitialSignupsData('')
      }

      // Pre-fill loot so users can see existing data
      const lootEntries = raidLoot[raidId] || []
      const lootStr = lootToText(lootEntries, raidDate)
      setLootData(lootStr)
      setInitialLootData(lootStr)
    }
  }, [showImportModal, raidLoot, attendance, unlinkedAttendees, members])

  useEffect(() => {
    if (guildLoading) return
    // A team or guild switch mid-load must not let the older answer land last.
    let stale = false
    const isStale = () => stale

    const loadData = async () => {
      if (!hasPermission('manage_attendance')) {
        router.push('/overview')
        return
      }

      if (!activeGuild || !currentExpansion) {
        setLoading(false)
        return
      }

      setLoading(true)
      setLoadFailed(false)
      // Without the teams this would merge every team's raid days. It runs
      // again once they are known.
      if (teamsLoading || teamsFailed) return
      try {
        // Fire auto-link in the background so it overlaps with the cold-load
        // reads. We still await it before generateRaidDates because that path
        // reads attendance records that the auto-link API may rewrite.
        const autoLinkPromise = fetch('/api/attendance/auto-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: activeGuild.id })
        }).catch(() => null)

        // All four cold-load reads are independent — run in parallel.
        // One team's raiders, or in the All teams view who is on which team.
        type TeamMemberRow = { character_id: string; raid_team_id: string }
        const teamMembersQuery = hasTeams
          ? selectAllPagesOrThrow<TeamMemberRow>('raid team members', (start, end) =>
              supabase
                .from('raid_team_members')
                .select('character_id, raid_team_id')
                .eq(activeTeamId ? 'raid_team_id' : 'guild_id', activeTeamId ?? activeGuild.id)
                .order('id', { ascending: true })
                .range(start, end))
          : Promise.resolve([] as TeamMemberRow[])

        const [settingsResponse, membersResponse, aliasResult, teamMembers] =
          await Promise.all([
            fetch(`/api/guild-settings?guild_id=${activeGuild.id}&t=${Date.now()}`, {
              cache: 'no-store',
            }),
            fetch(`/api/guild-members?guild_id=${activeGuild.id}`),
            supabase
              .from('character_aliases')
              .select('id, alias_name, character_id')
              .eq('guild_id', activeGuild.id),
            teamMembersQuery,
          ])

        if (isStale()) return
        // Missing settings or members would show the wrong days or raiders.
        // A failed team read has thrown already.
        if (!settingsResponse.ok || !membersResponse.ok) {
          throw new Error('raid tracking read failed')
        }

        // Settings
        let settings: GuildSettings | null = null
        if (settingsResponse.ok) {
          const data = await settingsResponse.json()
          settings = data.settings
          setGuildSettings(settings)
        }

        // Members (build raider list from guild memberships — all active members).
        const membersResult = membersResponse.ok ? await membersResponse.json() : null
        if (membersResult?.members && membersResult.members.length > 0) {
          const teamsByCharacter = teamIdsByCharacter(teamMembers)
          const formattedMembers: Member[] = []
          for (const member of membersResult.members) {
            for (const char of member.characters || []) {
              formattedMembers.push({
                character_id: char.id,
                user_id: member.user_id,
                character_name: char.name || 'Unknown',
                class_name: char.class?.name || 'Unknown',
                class_color: char.class?.color_hex || '#888888',
                role: member.role || 'Member',
                team_ids: teamsByCharacter.get(char.id) ?? [],
              })
            }
          }

          let filteredMembers = formattedMembers
          if (activeTeamId) {
            filteredMembers = formattedMembers.filter((m) => m.team_ids?.includes(activeTeamId))
          }

          filteredMembers.sort((a: Member, b: Member) => a.character_name.localeCompare(b.character_name))
          setMembers(filteredMembers)
        }

        // Character aliases
        if (aliasResult.data) {
          setCharacterAliases(aliasResult.data)
        }

        // Wait for auto-link to complete before reading attendance.
        await autoLinkPromise

        // Generate and load raid dates
        if (settings) {
          await generateRaidDates(activeGuild.id, settings, currentExpansion, isStale)
        }
      } catch (error) {
        console.error('Error loading raid tracking data:', error)
        if (!isStale()) setLoadFailed(true)
      } finally {
        if (!isStale()) setLoading(false)
      }
    }

    loadData().catch(console.error)
    return () => { stale = true }
  }, [guildLoading, activeGuild, hasPermission, currentExpansion, activeTeamId, teamsLoading, teamsFailed, reloadKey])

  const generateRaidDates = async (guildId: string, settings: GuildSettings | null, expansion: GuildExpansion | null, isStale: () => boolean) => {
    // Use expansion raid schedule if available, fall back to guild settings for backwards compatibility
    const raidScheduleSource = expansion?.raid_days_per_week != null ? expansion : settings
    const { raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day } = raidScheduleSource!

    const baseRaidDays = [first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day]
      .filter(day => day !== null && day !== undefined)
      .slice(0, raid_days_per_week as number)
    // A team's own raid days, when it overrides the guild's
    const raidDaysFor = (team: typeof activeTeam) => team?.raid_days_override
      ? resolveRaidDays({
          raid_days_per_week: raid_days_per_week || 2,
          first_raid_day: first_raid_day ?? null,
          second_raid_day: second_raid_day ?? null,
          third_raid_day: third_raid_day ?? null,
          fourth_raid_day: fourth_raid_day ?? null,
          fifth_raid_day: fifth_raid_day ?? null,
        }, team.raid_days_override)
      : baseRaidDays
    const raidDays = raidDaysFor(activeTeam)

    // Generate dates: from expansion raid_start_date to today only
    const dates: string[] = []
    const today = new Date()
    today.setHours(0, 0, 0, 0) // Normalize to start of day

    // Use expansion raid_start_date, fall back to guild creation date
    const startDate = expansion?.raid_start_date
      ? parseDate(expansion.raid_start_date)
      : activeGuild?.created_at
        ? new Date(activeGuild.created_at)
        : new Date(today.getTime() - (7 * 24 * 60 * 60 * 1000))

    const currentDate = new Date(startDate)
    currentDate.setHours(0, 0, 0, 0) // Normalize to start of day
    while (currentDate <= today) {
      const dateStr = toDateString(currentDate)
      if (isDateScheduled(dateStr, currentDate.getDay(), raidDays, activeTeam?.schedule_history ?? null)) {
        dates.push(dateStr)
      }
      currentDate.setDate(currentDate.getDate() + 1)
    }

    // Ensure raid events exist for all scheduled dates (server-side, bypasses RLS)
    // This single API call checks existing events, looks up the tier, creates missing
    // events, and returns all events in the date range.
    let allEvents: (RaidEvent & { raid_team_id?: string | null })[] = []
    if (dates.length > 0) {
      const res = await fetch('/api/raid-events/ensure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: guildId,
          dates,
          expansion_id: expansion?.expansion_id,
          raid_team_id: activeTeamId || undefined,
        })
      })
      if (!res.ok) {
        console.error('Failed to ensure raid events:', await res.json().catch(() => ({})))
        throw new Error('raid events read failed')
      }
      allEvents = (await res.json()).events || []
    }

    // Filter events by team when a team is selected
    if (activeTeamId) {
      allEvents = (allEvents || []).filter((e) => e.raid_team_id === activeTeamId)
    }

    // Check which events have attendance records (needed for filtering + dedup)
    const allEventIds = (allEvents || []).map((e: RaidEvent) => e.id)
    let eventsWithAttendance = new Set<string>()
    if (allEventIds.length > 0) {
      // Paginate to bypass the 1000-row PostgREST cap; otherwise events with
      // attendance silently disappear from the dedup/visibility check.
      const attendanceCheck = await paginatedSelect<{ raid_event_id: string }>((from, to) =>
        supabase
          .from('attendance_records')
          .select('raid_event_id')
          .in('raid_event_id', allEventIds)
          .order('id', { ascending: true })
          .range(from, to)
      )
      eventsWithAttendance = new Set(attendanceCheck.map((r) => r.raid_event_id))
    }

    // Filter events: show scheduled raid days only.
    // When a team is selected: strictly filter to team's raid days.
    // When "All teams": also include off-schedule events that have attendance data,
    // and hold each team's event to that team's own raid days, not the guild's.
    // Bonus events (officer-created off-schedule raids) are always kept.
    const filteredEvents = (allEvents || []).filter((event: RaidEvent) => {
      if (event.is_bonus) return true
      if (!activeTeamId && eventsWithAttendance.has(event.id)) return true
      const team = activeTeam ?? teams.find(t => t.id === event.raid_team_id) ?? null
      const dayOfWeek = parseDate(event.raid_date).getDay()
      return isDateScheduled(event.raid_date, dayOfWeek, raidDaysFor(team), team?.schedule_history ?? null)
    })

    // One card per raid day: per date, or per date and team in a guild with
    // teams, since two teams can raid on the same night.
    const teamIds = teams.map(t => t.id)
    const deduplicatedEvents = pickRaidsToShow(filteredEvents, eventsWithAttendance, teamIds)
      .sort((a, b) => b.raid_date.localeCompare(a.raid_date) || compareRaidTeams(a, b, teamIds))

    if (isStale()) return
    // Also when there are none: the previous team's raids must not stay on screen.
    setRaidDates(deduplicatedEvents)

    if (deduplicatedEvents.length > 0) {

      // Batch-fetch summary counts for all raid headers (attended/signed-up/loot).
      // Paginate both reads — they easily exceed the 1000-row PostgREST cap on
      // active guilds (~30 events with ~30 records each already breaks 1000).
      const dedupEventIds = deduplicatedEvents.map((e: RaidEvent) => e.id)
      try {
        const [summaryRecords, lootCounts] = await Promise.all([
          paginatedSelect<{ raid_event_id: string; attended: boolean; signed_up: boolean }>(
            (from, to) =>
              supabase
                .from('attendance_records')
                .select('raid_event_id, attended, signed_up')
                .in('raid_event_id', dedupEventIds)
                .order('id', { ascending: true })
                .range(from, to)
          ),
          paginatedSelect<{ raid_event_id: string }>((from, to) =>
            supabase
              .from('loot_history')
              .select('raid_event_id')
              .in('raid_event_id', dedupEventIds)
              .order('id', { ascending: true })
              .range(from, to)
          ),
        ])

        const counts: Record<string, { attended: number; signedUp: number; loot: number }> = {}
        for (const id of dedupEventIds) {
          counts[id] = { attended: 0, signedUp: 0, loot: 0 }
        }
        for (const r of summaryRecords) {
          if (!counts[r.raid_event_id]) counts[r.raid_event_id] = { attended: 0, signedUp: 0, loot: 0 }
          if (r.attended) counts[r.raid_event_id].attended++
          if (r.signed_up) counts[r.raid_event_id].signedUp++
        }
        for (const r of lootCounts) {
          if (counts[r.raid_event_id]) counts[r.raid_event_id].loot++
        }
        if (isStale()) return
        setRaidSummaryCounts(counts)
      } catch {
        // Not critical - headers will show 0 until expanded
      }

      if (isStale()) return

      // Auto-expand the two most recent weeks (covers "this week + last week")
      const effectiveFirstRaidDay = raidScheduleSource?.first_raid_day ?? 0
      const topWeekStarts: string[] = []
      for (const event of deduplicatedEvents) {
        const ws = getWeekStart(event.raid_date, effectiveFirstRaidDay)
        if (!topWeekStarts.includes(ws)) {
          topWeekStarts.push(ws)
          if (topWeekStarts.length === 2) break
        }
      }
      const mostRecentWeekStart = topWeekStarts[0]
      setExpandedWeeks(new Set(topWeekStarts))

      // Auto-expand the first raid day in the most recent week (earliest date in that week)
      const raidsInMostRecentWeek = deduplicatedEvents.filter((r: RaidEvent) =>
        getWeekStart(r.raid_date, effectiveFirstRaidDay) === mostRecentWeekStart
      )
      // Sort by date ascending to get the earliest raid in the week
      raidsInMostRecentWeek.sort((a: RaidEvent, b: RaidEvent) => a.raid_date.localeCompare(b.raid_date))
      const firstRaidInWeek = raidsInMostRecentWeek[0]

      // On a raid day, open today's raid: it is the one the officer came to
      // fill in. Opening the week's first raid instead left tonight's card
      // collapsed under an already finished one.
      const todayStr = toDateString(new Date())
      const todaysRaid = deduplicatedEvents.find(
        (r: RaidEvent) => r.raid_date === todayStr && !r.is_skipped
      )
      const raidToOpen = todaysRaid ?? firstRaidInWeek

      setExpandedRaids(new Set([raidToOpen.id]))
      await loadRaidAttendance(raidToOpen.id)
    }
  }

  const getWeekStart = (dateString: string, firstRaidDay: number) => {
    const date = parseDate(dateString)
    const currentDay = date.getDay()

    // Calculate how many days to subtract to get to the first raid day of this week
    const daysToSubtract = (currentDay - firstRaidDay + 7) % 7

    const weekStart = new Date(date)
    weekStart.setDate(weekStart.getDate() - daysToSubtract)
    return toDateString(weekStart)
  }

  /** Reads one raid's attendance and loot. False when either read failed. */
  const loadRaidAttendance = useCallback(async (raidId: string): Promise<boolean> => {
    setFailedRaids(prev => {
      if (!prev.has(raidId)) return prev
      const next = new Set(prev)
      next.delete(raidId)
      return next
    })

    // Load attendance records
    const { data: records, error: recordsError } = await supabase
      .from('attendance_records')
      .select('character_id, character_name, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused')
      .eq('raid_event_id', raidId)

    // An empty roster here would invite "Mark all attended" over saved marks.
    if (recordsError) {
      console.error('Error loading attendance:', recordsError)
      setFailedRaids(prev => new Set(prev).add(raidId))
      return false
    }

    const attendanceMap: Record<string, AttendanceStatus> = {}
    const unlinked: UnlinkedAttendee[] = []

    // Build set of character_ids that have linked records in THIS raid
    const linkedCharIdsInRaid = new Set(
      records?.filter((r: { character_id: string | null }) => r.character_id).map((r: { character_id: string | null }) => r.character_id)
    )

    const currentMembers = latestRef.current.members

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    records?.forEach((r: any) => {
      if (r.character_id) {
        // Linked attendee
        attendanceMap[r.character_id] = {
          signed_up: r.signed_up,
          attended: r.attended,
          no_call_no_show: r.no_call_no_show,
          was_late: r.was_late,
          was_benched: r.was_benched,
          is_excused: r.is_excused
        }
      } else if (r.character_name) {
        // Unlinked attendee - only skip if a linked record for this member already exists
        // in this raid (prevents duplicates when both linked and unlinked records exist)
        const matchedMember = currentMembers.find(
          m => m.character_name.toLowerCase() === r.character_name.toLowerCase()
        )
        if (!matchedMember || !linkedCharIdsInRaid.has(matchedMember.character_id)) {
          unlinked.push({
            character_name: r.character_name,
            status: {
              signed_up: r.signed_up,
              attended: r.attended,
              no_call_no_show: r.no_call_no_show,
              was_late: r.was_late,
              was_benched: r.was_benched,
              is_excused: r.is_excused
            }
          })
        }
      }
    })

    setAttendance(prev => ({ ...prev, [raidId]: attendanceMap }))
    setUnlinkedAttendees(prev => ({ ...prev, [raidId]: unlinked }))

    // Load loot history for this raid event
    try {
      // First query: get loot records with item info (no character join to avoid null FK issues)
      const { data: lootRecords, error: lootError } = await supabase
        .from('loot_history')
        .select(`
          id,
          awarded_date,
          character_name,
          character_id,
          loot_item_id,
          award_copy,
          loot_items (
            name,
            wowhead_id,
            kind
          )
        `)
        .eq('raid_event_id', raidId)
        .order('awarded_date', { ascending: false })

      if (lootError) throw lootError

      if (lootRecords) {
        // Get character IDs that are not null
        const characterIds = lootRecords
          .map((r: { character_id: string | null }) => r.character_id)
          .filter((id: string | null): id is string => id !== null)

        // Fetch character info separately if there are linked characters
        const characterMap: Record<string, { name: string, color_hex: string }> = {}
        if (characterIds.length > 0) {
          const { data: characters } = await supabase
            .from('characters')
            .select('id, name, wow_classes(color_hex)')
            .in('id', characterIds)

          if (characters) {
            characters.forEach((char: { id: string; name: string; wow_classes?: { color_hex?: string | null } | null }) => {
              characterMap[char.id] = {
                name: char.name,
                color_hex: char.wow_classes?.color_hex || '#888888'
              }
            })
          }
        }

        const lootEntries: RaidLootEntry[] = lootRecords.map((r: { id: string; character_id: string | null; character_name: string | null; awarded_date: string; loot_item_id: string | null; award_copy: number | null; loot_items?: { name?: string | null; wowhead_id?: number | null; kind?: string | null } | null }) => {
          const charInfo = r.character_id ? characterMap[r.character_id] : null
          return {
            id: r.id,
            character_id: r.character_id,
            // Use linked character name, or fall back to unlinked character_name
            character_name: charInfo?.name || r.character_name || 'Unknown',
            character_class_color: charInfo?.color_hex || '#888888',
            item_name: r.loot_items?.name || 'Unknown Item',
            // D-13: null for a need award so ItemLink renders a NeedLabel, never item=0
            item_wowhead_id: wowheadIdForDisplay(r.loot_items),
            awarded_date: r.awarded_date,
            loot_item_id: r.loot_item_id,
            award_copy: r.award_copy
          }
        })
        setRaidLoot(prev => ({ ...prev, [raidId]: lootEntries }))
      }
      return true
    } catch (e) {
      console.error('Loot history loading exception:', e)
      showNotification('error', 'Couldn\'t load loot history for this raid. Try again.')
      return false
    }
  }, [supabase, showNotification])

  /**
   * Reads the other teams' raids on one date again. In the All teams view the
   * server files each raider under their own team, so one import or drop can
   * fill, or create, another team's raid that night.
   */
  const refreshOtherTeams = useCallback(async (raidId: string, date: string) => {
    const { activeGuild: guild, activeTeamId: teamId, teams: guildTeams } = latestRef.current
    if (!guild || teamId || guildTeams.length === 0) return

    const { data, error } = await supabase
      .from('raid_events')
      .select('*')
      .eq('guild_id', guild.id)
      .eq('raid_date', date)
      .not('raid_team_id', 'is', null)
      .neq('id', raidId)
    if (error) {
      // The save itself worked; the other raids are right on the next load.
      console.error('Error refreshing other teams\' raids:', error)
      return
    }
    // Switched to one team, or to another guild, while this was loading.
    if (latestRef.current.activeTeamId || latestRef.current.activeGuild?.id !== guild.id) return

    const others = (data ?? []) as RaidEvent[]
    const teamIds = guildTeams.map(t => t.id)
    setRaidDates(prev => {
      const days = new Set(prev.map(r => raidDayKey(r, true)))
      const added = others.filter(r => !days.has(raidDayKey(r, true)))
      if (added.length === 0) return prev
      return [...prev, ...added].sort((a, b) =>
        b.raid_date.localeCompare(a.raid_date) || compareRaidTeams(a, b, teamIds)
      )
    })
    await Promise.all(others.map(r => loadRaidAttendance(r.id)))
  }, [supabase, loadRaidAttendance])

  const toggleRaidExpanded = useCallback(async (raidId: string) => {
    setExpandedRaids(prev => {
      const next = new Set(prev)
      if (next.has(raidId)) {
        next.delete(raidId)
      } else {
        next.add(raidId)
      }
      return next
    })

    if (!latestRef.current.attendance[raidId]) {
      await loadRaidAttendance(raidId)
    }
  }, [loadRaidAttendance])

  // Saves for one raider run in order, so quick clicks end on the last one.
  const saveQueueRef = useRef(new Map<string, Promise<unknown>>())
  const saveAttendance = useCallback(async (raidId: string, records: Array<Record<string, unknown> & { character_id: string }>, message: string) => {
    const keys = records.map(record => `${raidId}:${record.character_id}`)
    const queue = saveQueueRef.current
    const run = Promise.all(keys.map(key => queue.get(key))).then(() => sendAttendanceBulk('POST', {
      guild_id: latestRef.current.activeGuild?.id,
      action: 'upsert',
      records,
      onConflict: 'raid_event_id,character_id'
    }))
    keys.forEach(key => queue.set(key, run))
    const failure = await run
    if (failure) {
      showNotification('error', failure.error || message)
      await loadRaidAttendance(raidId)
    }
  }, [showNotification, loadRaidAttendance])

  const setAttendanceStatus = useCallback(async (raidId: string, characterId: string, userId: string, state: CellState) => {
    const { attendance: latestAttendance } = latestRef.current
    // Not read yet: saving now would overwrite a mark we have not seen.
    if (!latestAttendance[raidId]) return
    const current = latestAttendance[raidId]?.[characterId]
    const preserveSignedUp = current?.signed_up || false

    let newStatus: AttendanceStatus
    switch (state) {
      case 'attended':
        newStatus = { signed_up: preserveSignedUp, attended: true, no_call_no_show: false, was_late: false, was_benched: false, is_excused: false }
        break
      case 'late':
        newStatus = { signed_up: preserveSignedUp, attended: true, no_call_no_show: false, was_late: true, was_benched: false, is_excused: false }
        break
      case 'standby':
        newStatus = { signed_up: preserveSignedUp, attended: false, no_call_no_show: false, was_late: false, was_benched: true, is_excused: false }
        break
      case 'no-show':
        newStatus = { signed_up: preserveSignedUp, attended: false, no_call_no_show: true, was_late: false, was_benched: false, is_excused: false }
        break
      case 'excused':
        newStatus = { signed_up: preserveSignedUp, attended: false, no_call_no_show: false, was_late: false, was_benched: false, is_excused: true }
        break
      case 'empty':
      default:
        newStatus = { signed_up: preserveSignedUp, attended: false, no_call_no_show: false, was_late: false, was_benched: false, is_excused: false }
        break
    }

    setAttendance(prev => ({
      ...prev,
      [raidId]: {
        ...(prev[raidId] || {}),
        [characterId]: newStatus
      }
    }))

    await saveAttendance(
      raidId,
      [{ raid_event_id: raidId, character_id: characterId, user_id: userId, ...newStatus }],
      'Couldn\'t save attendance. Try again.'
    )
  }, [saveAttendance])

  const cycleStatus = useCallback((raidId: string, characterId: string, userId: string) => {
    const current = latestRef.current.attendance[raidId]?.[characterId]
    const currentState = getCellState(current)
    const cycle: CellState[] = ['empty', 'attended', 'late', 'standby', 'no-show', 'excused']
    const currentIdx = cycle.indexOf(currentState)
    const nextState = cycle[(currentIdx + 1) % cycle.length]
    setAttendanceStatus(raidId, characterId, userId, nextState)
  }, [setAttendanceStatus])

  const markAllAttended = useCallback(async (raidId: string, raidMembers: Member[]) => {
    const current = latestRef.current.attendance[raidId]
    if (!current) return
    const records = raidMembers
      .filter(member => getCellState(current[member.character_id]) === 'empty')
      .map(member => ({
        raid_event_id: raidId,
        character_id: member.character_id,
        user_id: member.user_id,
        signed_up: current[member.character_id]?.signed_up || false,
        attended: true,
        no_call_no_show: false,
        was_late: false,
        was_benched: false,
        is_excused: false,
      }))
    if (records.length === 0) return

    setAttendance(prev => ({
      ...prev,
      [raidId]: {
        ...(prev[raidId] || {}),
        ...Object.fromEntries(records.map(({ character_id, raid_event_id: _raid, user_id: _user, ...status }) => [character_id, status])),
      }
    }))
    await saveAttendance(raidId, records, 'Couldn\'t save attendance. Try again.')
  }, [saveAttendance])

  const toggleSignup = useCallback(async (raidId: string, characterId: string, userId: string) => {
    const { attendance: latestAttendance } = latestRef.current
    // Not read yet: saving now would overwrite a mark we have not seen.
    if (!latestAttendance[raidId]) return
    const current = latestAttendance[raidId]?.[characterId]
    const newStatus: AttendanceStatus = {
      signed_up: !current?.signed_up,
      attended: current?.attended || false,
      no_call_no_show: current?.no_call_no_show || false,
      was_late: current?.was_late || false,
      was_benched: current?.was_benched || false,
      is_excused: current?.is_excused || false,
    }

    setAttendance(prev => ({
      ...prev,
      [raidId]: { ...(prev[raidId] || {}), [characterId]: newStatus }
    }))

    await saveAttendance(
      raidId,
      [{ raid_event_id: raidId, character_id: characterId, user_id: userId, ...newStatus }],
      'Couldn\'t save signup status. Try again.'
    )
  }, [saveAttendance])

  const removeFromAttendance = useCallback((raidId: string, characterId: string) => {
    confirm({
      title: 'Remove from raid',
      description: 'Remove this character from attendance tracking for this raid?',
      confirmLabel: 'Remove',
      variant: 'danger',
      onConfirm: async () => {
        const res = await fetch('/api/attendance/bulk', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: latestRef.current.activeGuild?.id, raid_event_id: raidId, character_id: characterId })
        })

        if (!res.ok) {
          console.error('Failed to remove from raid')
          showNotification('error', 'Couldn\'t remove from raid. Try again.')
          return
        }

        setAttendance(prev => {
          const newState = { ...prev }
          if (newState[raidId]) {
            const raidAttendance = { ...newState[raidId] }
            delete raidAttendance[characterId]
            newState[raidId] = raidAttendance
          }
          return newState
        })

        showNotification('success', 'Removed from raid')
      }
    })
  }, [confirm, showNotification])

  const reassignLoot = useCallback(async (lootId: string, newCharacterId: string, newCharacterName: string) => {
    const { reassignModal: target, activeGuild: latestGuild } = latestRef.current
    if (!target) return

    setReassigningLootId(lootId)
    try {
      const res = await fetch('/api/loot-history/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: latestGuild?.id,
          id: lootId,
          updates: {
            character_id: newCharacterId,
            character_name: newCharacterName,
            notes: `Reassigned from ${target.currentMember.character_name}`
          }
        })
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        console.error('Failed to reassign loot:', errBody)
        showNotification('error', errBody.error || 'Couldn\'t reassign loot. Try again.')
        return
      }

      await loadRaidAttendance(target.raidId)
      setReassignModal(null)
      showNotification('success', `Loot reassigned to ${newCharacterName}`)
    } finally {
      setReassigningLootId(null)
    }
  }, [showNotification, loadRaidAttendance])

  const toggleSkipDay = useCallback(async (raidId: string, currentSkipped: boolean) => {
    if (!currentSkipped) {
      const raid = latestRef.current.raidDates.find(r => r.id === raidId)
      if (raid) {
        setShowSkipModal({ raidId, date: raid.raid_date })
      }
    } else {
      setUnskippingRaid(raidId)
      try {
        const { data: updated, error } = await supabase
          .from('raid_events')
          .update({ is_skipped: false, skip_reason: null })
          .eq('id', raidId)
          .select('id')

        // RLS-blocked updates return no error but zero rows — treat both as failure.
        if (error || !updated?.length) {
          console.error('Failed to unskip raid:', error)
          showNotification('error', 'Couldn\'t restore the raid day. Try again.')
          return
        }

        setRaidDates(prev => prev.map(r =>
          r.id === raidId ? { ...r, is_skipped: false, skip_reason: null } : r
        ))
      } finally {
        setUnskippingRaid(null)
      }
    }
  }, [supabase, showNotification])

  const confirmSkipDay = async () => {
    if (!showSkipModal) return

    setSkippingDay(true)
    try {
      const { data: updated, error } = await supabase
        .from('raid_events')
        .update({ is_skipped: true, skip_reason: skipReason || 'Holiday/Cancelled' })
        .eq('id', showSkipModal.raidId)
        .select('id')

      // RLS-blocked updates return no error but zero rows — treat both as failure.
      if (error || !updated?.length) {
        console.error('Failed to skip raid:', error)
        showNotification('error', 'Couldn\'t skip the raid day. Try again.')
        return
      }

      setRaidDates(prev => prev.map(r =>
        r.id === showSkipModal.raidId ? { ...r, is_skipped: true, skip_reason: skipReason || 'Holiday/Cancelled' } : r
      ))

      setShowSkipModal(null)
      setSkipReason('')
    } finally {
      setSkippingDay(false)
    }
  }

  const openBonusModal = () => {
    setBonusDate(toDateString(new Date()))
    setBonusNotes('')
    setShowBonusModal(true)
  }

  const submitBonusRaidDay = async () => {
    if (!activeGuild || !currentExpansion || !bonusDate || creatingBonus) return
    setCreatingBonus(true)
    try {
      const res = await fetch('/api/raid-events/bonus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          expansion_id: currentExpansion.expansion_id,
          raid_date: bonusDate,
          raid_team_id: activeTeamId || null,
          notes: bonusNotes.trim() || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        showNotification('error', body.error || "Couldn't add bonus raid day. Try again.")
        return
      }
      const newEvent = body.event as RaidEvent
      setRaidDates(prev => {
        if (prev.some(r => r.id === newEvent.id)) return prev
        const teamIds = teams.map(t => t.id)
        return [newEvent, ...prev].sort((a, b) =>
          b.raid_date.localeCompare(a.raid_date) || compareRaidTeams(a, b, teamIds)
        )
      })
      // Auto-expand the week containing the new event so officers can see it
      const firstRaidDayForExpand = currentExpansion?.first_raid_day ?? guildSettings?.first_raid_day ?? 0
      const weekStart = getWeekStart(newEvent.raid_date, firstRaidDayForExpand)
      setExpandedWeeks(prev => new Set(prev).add(weekStart))
      showNotification('success', 'Bonus raid day added')
      setShowBonusModal(false)
    } catch (err) {
      showNotification('error', err instanceof Error ? err.message : "Couldn't add bonus raid day. Try again.")
    } finally {
      setCreatingBonus(false)
    }
  }

  const handlePostToDiscord = useCallback(async (raidId: string) => {
    const { activeGuild: latestGuild, postingDiscord: currentPosting } = latestRef.current
    if (!latestGuild || currentPosting) return
    setPostingDiscord(raidId)
    try {
      const response = await fetch('/api/discord/post-raid-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: latestGuild.id, raid_event_id: raidId }),
      })
      const data = await response.json()
      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t post to Discord. Try again.')
        return
      }
      showNotification('success', 'Raid summary posted to Discord. Your raiders can see it.')
    } catch {
      showNotification('error', 'Couldn\'t post to Discord. Check your connection.')
    } finally {
      setPostingDiscord(null)
    }
  }, [showNotification])

  const handleLinkWcl = useCallback(async (raidId: string) => {
    const { activeGuild: latestGuild, linkingWcl: currentLinking } = latestRef.current
    if (!latestGuild || currentLinking) return
    setLinkingWcl(raidId)
    try {
      const response = await fetch('/api/wcl/link-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: latestGuild.id, raid_event_id: raidId }),
      })
      const data = await response.json()
      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t link WCL report. Try again.')
        return
      }
      if (!data.linked) {
        showNotification('info', data.message || 'No matching report found for this date.')
        return
      }
      setRaidDates(prev => prev.map(r =>
        r.id === raidId ? { ...r, wcl_report_code: data.report_code } : r
      ))
      showNotification('success', 'Warcraft Logs report linked.')
    } catch {
      showNotification('error', 'Couldn\'t link WCL report. Check your connection.')
    } finally {
      setLinkingWcl(null)
    }
  }, [showNotification])

  const handleImportClick = useCallback(async (raid: RaidEvent, hasImportedData: boolean) => {
    setOpeningImport(raid.id)
    try {
      await loadLootItems()

      if (hasImportedData) {
        // Editing starts from what is saved; without it the boxes would look empty.
        const { attendance: loaded, raidLoot: loadedLoot } = latestRef.current
        if ((!loaded[raid.id] || !loadedLoot[raid.id]) && !(await loadRaidAttendance(raid.id))) {
          showNotification('error', 'Couldn\'t load this raid\'s saved data. Try again.')
          return
        }
        setLootData('')
        setShowImportModal({ raidId: raid.id, date: raid.raid_date, isEdit: true })
      } else {
        setAttendanceData('')
        setLootData('')
        setSignupsData('')
        setInitialAttendanceData('')
        setInitialLootData('')
        setInitialSignupsData('')
        setShowImportModal({ raidId: raid.id, date: raid.raid_date, isEdit: false })
      }
    } finally {
      setOpeningImport(null)
    }
    // loadLootItems is intentionally not in deps — it's defined later in the file
    // and is stable via useCallback below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadRaidAttendance, showNotification])

  const handleRecordLootClick = useCallback(async (raid: RaidEvent) => {
    setOpeningRecordLoot(raid.id)
    try {
      await loadLootItems()
      // The raider picker lists who was in the raid first, so it needs this
      // raid's attendance even when the card is still collapsed.
      if (!latestRef.current.attendance[raid.id]) {
        await loadRaidAttendance(raid.id)
      }
      setRecordLootTarget({ raidId: raid.id, date: raid.raid_date })
    } finally {
      setOpeningRecordLoot(null)
    }
    // loadLootItems is intentionally not in deps, as in handleImportClick above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadRaidAttendance])

  // Records one drop from the Record loot modal. The result goes back to the
  // modal, which shows a duplicate or a failure next to the fields.
  const recordLoot = useCallback(async ({ raidId, date, item, member, awardCopy }: RecordLootInput): Promise<RecordLootOutcome> => {
    const guildId = latestRef.current.activeGuild?.id
    if (!guildId) return { kind: 'failed', message: 'No active guild. Reload the page and try again.' }

    try {
      const res = await fetch('/api/loot-history/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: guildId,
          items: [{
            loot_item_id: item.id,
            raid_event_id: raidId,
            awarded_date: date,
            character_id: member.character_id,
            character_name: member.character_name,
            notes: null,
            ...(awardCopy !== undefined ? { award_copy: awardCopy } : {}),
          }],
        }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        return { kind: 'failed', message: errBody.error || 'Couldn\'t record loot. Try again.' }
      }

      // The route answers 200 with a per-item result, so a duplicate or a
      // failed insert must be read from the body, not from res.ok.
      const result = readAwardResult(await res.json().catch(() => ({})))
      if (result.kind === 'failed') return result
      // A duplicate of an explicit copy means that copy is already stored (a
      // resend of the same press), so it counts as recorded below.
      if (result.kind === 'duplicate' && awardCopy === undefined) return result

      trackClientEvent('raid_tracking_loot_recorded', { guild_id: guildId })
      // Reload the raid so the drop shows next to the raider and in the
      // header count, and open the card so the officer sees it land.
      await loadRaidAttendance(raidId)
      setExpandedRaids(prev => (prev.has(raidId) ? prev : new Set(prev).add(raidId)))

      // The server files a drop under the winner's own team, so in the All
      // teams view it can land on a raid day other than this card's. Say
      // where, or the drop looks lost.
      const savedId = result.kind === 'awarded' ? result.raidEventId : undefined
      if (savedId && savedId !== raidId) {
        const { data: savedEvent } = await supabase
          .from('raid_events')
          .select('raid_team_id')
          .eq('id', savedId)
          .maybeSingle()
        await refreshOtherTeams(raidId, date)
        const team = latestRef.current.teams.find(t => t.id === savedEvent?.raid_team_id)
        return { kind: 'recorded', savedTo: team?.name ?? 'another team' }
      }
      return { kind: 'recorded' }
    } catch {
      return { kind: 'failed', message: 'Couldn\'t record loot. Check your connection and try again.' }
    }
  }, [loadRaidAttendance, refreshOtherTeams, supabase])

  const deleteLootEntry = useCallback((lootId: string, raidId: string) => {
    confirm({
      title: 'Remove loot entry',
      description: 'Are you sure you want to remove this loot entry? This will restore the item to the master sheet.',
      confirmLabel: 'Remove',
      variant: 'danger',
      onConfirm: async () => {
        const res = await fetch('/api/loot-history/bulk', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: latestRef.current.activeGuild?.id, ids: [lootId] })
        })

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          showNotification('error', errBody.error || 'Couldn\'t delete loot entry. Try again.')
          return
        }

        setRaidLoot(prev => ({
          ...prev,
          [raidId]: prev[raidId]?.filter(l => l.id !== lootId) || []
        }))
      }
    })
  }, [confirm, showNotification])

  const importSignups = async () => {
    if (!showImportModal || !activeGuild) return

    // Parse names - support both comma-separated and newline-separated formats
    const names = importData
      .trim()
      .split(/[\n,]+/)  // Split by newlines OR commas
      .map(name => name.trim())
      .filter(name => name.length > 0)

    const linkedUpdates: LinkedAttendanceUpdate[] = []
    const unlinkedUpdates: UnlinkedAttendanceUpdate[] = []
    let matchedCount = 0
    let unmatchedCount = 0
    const seenCharIds = new Set<string>()
    const seenNames = new Set<string>()

    names.forEach(name => {
      const member = members.find(m =>
        m.character_name.toLowerCase() === name.toLowerCase()
      )

      if (member) {
        if (seenCharIds.has(member.character_id)) return
        seenCharIds.add(member.character_id)
        matchedCount++
        linkedUpdates.push({
          raid_event_id: showImportModal.raidId,
          character_id: member.character_id,
          user_id: member.user_id,
          signed_up: importType === 'signup',
          attended: importType === 'attendance',
          no_call_no_show: false,
          was_late: false,
          was_benched: false,
          is_excused: false
        })
      } else {
        const nameLower = name.toLowerCase()
        if (seenNames.has(nameLower)) return
        seenNames.add(nameLower)
        unmatchedCount++
        unlinkedUpdates.push({
          raid_event_id: showImportModal.raidId,
          character_name: name,
          signed_up: importType === 'signup',
          attended: importType === 'attendance',
          no_call_no_show: false,
          was_late: false,
          was_benched: false,
          is_excused: false
        })
      }
    })

    // Insert linked records (with character_id)
    if (linkedUpdates.length > 0) {
      await fetch('/api/attendance/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          action: 'upsert',
          records: linkedUpdates,
          onConflict: 'raid_event_id,character_id'
        })
      })
    }

    // Insert unlinked records (without character_id, will need different conflict handling)
    if (unlinkedUpdates.length > 0) {
      // First, delete any existing unlinked records with the same character_name for this raid
      await fetch('/api/attendance/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          raid_event_id: showImportModal.raidId,
          character_id_is_null: true,
          character_names: unlinkedUpdates.map((u) => u.character_name)
        })
      })

      // Then insert the new unlinked records
      await fetch('/api/attendance/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          action: 'insert',
          records: unlinkedUpdates
        })
      })
    }

    await loadRaidAttendance(showImportModal.raidId)
    setShowImportModal(null)
    setImportData('')
    setImportType('signup')

    const typeLabel = importType === 'signup' ? 'signups' : 'attendance'
    if (matchedCount > 0 || unmatchedCount > 0) {
      showNotification('success', `Import complete: ${matchedCount} matched ${typeLabel}, ${unmatchedCount} unmatched`)
    } else {
      showNotification('warning', 'No data to import')
    }
  }

  // Load all loot items for the current expansion
  // Returns the items array so callers can use it immediately (since setState is async)
  const loadLootItems = useCallback(async (): Promise<typeof lootItems> => {
    const { activeGuild: latestGuild, currentExpansion: latestExp } = latestRef.current
    if (!latestGuild || !latestExp) {
      return []
    }

    const { data: tiers } = await supabase
      .from('raid_tiers')
      .select('id')
      .eq('expansion_id', latestExp.expansion_id)

    if (!tiers || tiers.length === 0) return []

    const tierIds = tiers.map((t: { id: string }) => t.id)

    const { data: items } = await supabase
      .from('loot_items')
      .select('id, name, wowhead_id, boss_name, raid_tier_id')
      .in('raid_tier_id', tierIds)
      // D-14: name matching on a pasted loot line must never match a need row
      .eq('kind', 'item')
      .order('name')

    if (items) {
      setLootItems(items)
      return items
    }
    return []
  }, [supabase])

  // Name and alias matching shared with the bulk raider bonus modal (#329).
  const rosterMatcher = useMemo(
    () => createRosterMatcher(members, characterAliases, m => m.character_id, m => m.character_name),
    [members, characterAliases],
  )

  // Preview functions to show match counts
  // Parse MRT/attendance data (see parseRosterNames for the formats handled)
  const parseMRTNames = (data: string): string[] => parseRosterNames(data)

  // Resolve a character name to a member via direct match or alias
  const resolveCharacterName = (name: string): Member | null => {
    return rosterMatcher.resolve(name)?.member ?? null
  }

  const parseAttendancePreview = (data: string) => {
    if (!data.trim()) return { total: 0, matched: 0, aliasMatched: 0, unmatched: 0 }

    // Counts every pasted name (no dedupe), so total stays names.length
    return countRosterMatches(parseMRTNames(data), rosterMatcher)
  }

  const parseLootPreview = (data: string) => {
    if (!data.trim()) return { total: 0, linked: 0, unlinked: 0, failed: 0, items: [] as string[] }

    const lines = data
      .trim()
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)

    let linked = 0    // Item found, character is guild member
    let unlinked = 0  // Item found, character not in guild (will import as unlinked)
    let failed = 0    // Item not found in database
    const itemNames: string[] = []

    lines.forEach(line => {
      const parts = line.split(';')
      if (parts.length !== 3) {
        failed++
        return
      }

      const [, itemIdStr, characterName] = parts
      const itemIdMatch = itemIdStr.match(/\[(\d+)\]/)
      if (!itemIdMatch) {
        failed++
        return
      }

      const itemId = parseInt(itemIdMatch[1])
      const matchedItem = findByWowheadId(lootItems, itemId)
      const charName = characterName.trim()

      if (matchedItem) {
        // Check if character is a guild member (direct or alias)
        const matchedCharacter = resolveCharacterName(charName)

        if (matchedCharacter) {
          linked++
          itemNames.push(`${charName} → ${matchedItem.name}`)
        } else {
          unlinked++
          itemNames.push(`${charName} → ${matchedItem.name} (unlinked)`)
        }
      } else {
        failed++
        itemNames.push(`${charName} → Item #${itemId} (not found)`)
      }
    })

    return { total: lines.length, linked, unlinked, failed, items: itemNames }
  }

  const parseSignupsPreview = (data: string) => {
    return parseAttendancePreview(data)
  }

  // Handle closing the import modal with confirmation if there's unsaved data
  const handleCloseImportModal = () => {
    const hasUnsavedData =
      (attendanceData.trim() && attendanceData !== initialAttendanceData) ||
      (lootData.trim() && lootData !== initialLootData) ||
      (signupsData.trim() && signupsData !== initialSignupsData)

    if (hasUnsavedData) {
      confirm({
        title: 'Discard import data?',
        description: 'Closing now will lose everything you\'ve entered. Nothing has been saved yet.',
        confirmLabel: 'Discard and close',
        cancelLabel: 'Keep editing',
        variant: 'warning',
        onConfirm: () => {
          setShowImportModal(null)
          setAttendanceData('')
          setLootData('')
          setSignupsData('')
        }
      })
      return
    }

    setShowImportModal(null)
    setAttendanceData('')
    setLootData('')
    setSignupsData('')
  }

  // Clear all saved attendance and loot data for a raid
  const clearRaidData = () => {
    if (!showImportModal || !activeGuild) return
    const { raidId } = showImportModal
    const guildId = activeGuild.id

    confirm({
      title: 'Clear raid data',
      description: 'This removes all attendance and loot saved for this raid. You can\'t undo it.',
      confirmLabel: 'Clear data',
      variant: 'danger',
      onConfirm: async () => {
        setImporting(true)
        const attendanceFailure = await sendAttendanceBulk('DELETE', { guild_id: guildId, raid_event_id: raidId })
        const lootCleared = await fetch('/api/loot-history/bulk', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: guildId, raid_event_id: raidId })
        }).then(res => res.ok, () => false)

        if (attendanceFailure) showNotification('error', 'Couldn\'t clear attendance data. Try again.')
        if (!lootCleared) showNotification('error', 'Couldn\'t clear loot data. Try again.')

        // Show what is really saved now, whichever part went through. Its counts
        // come from these maps, and the open editor refills from them.
        await loadRaidAttendance(raidId)
        if (!attendanceFailure && lootCleared) {
          showNotification('success', 'Raid data cleared.')
        }
        setImporting(false)
      }
    })
  }

  // Resolve a name using direct match, alias, or manual resolution from the modal
  // Resolve with an explicit map to avoid stale React state
  const resolveNameForImport = (name: string, resolved?: Map<string, { member: Member; remember: boolean }>): Member | null => {
    const map = resolved ?? resolvedAttendees
    const entry = map.get(name.toLowerCase())
    if (entry) return entry.member
    return resolveCharacterName(name)
  }

  // Unified import function - detects unmatched names and shows resolution modal
  const importAllRaidData = async () => {
    if (!showImportModal || !activeGuild) return

    // Collect all names from attendance, signups, and loot
    const attendanceNames = attendanceData.trim() ? parseMRTNames(attendanceData) : []
    const signupNames = (guildSettings?.use_signups && signupsData.trim()) ? parseMRTNames(signupsData) : []

    // Also collect character names from loot data
    const lootCharNames: string[] = []
    if (lootData.trim()) {
      const lines = lootData.trim().split('\n').map(l => l.trim()).filter(l => l.length > 0)
      for (const line of lines) {
        const parts = line.split(';')
        if (parts.length === 3) lootCharNames.push(parts[2].trim())
      }
    }

    // Deduplicate all names and find truly unmatched ones
    const allNames = [...new Set([...attendanceNames, ...signupNames, ...lootCharNames])]
    const unmatched = allNames.filter(name => !resolveNameForImport(name))

    if (unmatched.length > 0) {
      // Store pending data and show resolution modal
      setPendingImportData({ attendanceNames, signupNames })
      setUnmatchedAttendeeNames(unmatched)
      setShowAttendeeResolutionModal({ index: 0, name: unmatched[0] })
      setAttendeeSearchQuery('')
      setRememberAlias(true)
      return
    }

    // No unmatched names, proceed directly
    await executeImport()
  }

  // Execute the actual import after all names are resolved
  // Accepts resolvedMap directly to avoid stale state from React batching
  const executeImport = async (resolvedMap?: Map<string, { member: Member; remember: boolean }>) => {
    if (!showImportModal || !activeGuild) return

    setImporting(true)

    const results = {
      attendance: { success: 0, failed: 0 },
      loot: { success: 0, failed: 0, errors: [] as string[] },
      signups: { success: 0, failed: 0 }
    }
    // Every attendance/signup save (and the reads a save depends on) is
    // checked; a failed one is collected here and reported once at the end
    // with a single error toast (261003-she D-06), instead of each call
    // silently discarding its response.
    const saveFailures: AttendanceSaveFailure[] = []

    // Import Loot. When editing, only the lines that changed are saved or removed.
    const itemsToUse = lootItems.length === 0 && lootData.trim() ? await loadLootItems() : lootItems
    const lootDiff = showImportModal.isEdit
      ? diffLoot(raidLoot[showImportModal.raidId] ?? [], lootData, {
          resolveCharacterId: name => resolveNameForImport(name, resolvedMap)?.character_id ?? null,
          items: itemsToUse,
        })
      : { addLines: lootData.split('\n').map(line => line.trim()).filter(Boolean), removeIds: [], kept: [] }
    const removeIds = lootData.trim() ? lootDiff.removeIds : []
    const saveLoot = lootDiff.addLines.length > 0
    let lootRemoved = 0
    // False when the old awards are still there, so the new lines must wait too:
    // saving a correction beside the line it replaces would record both.
    const removeOldLoot = async () => {
      if (removeIds.length === 0) return true
      const removed = await fetch('/api/loot-history/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id, ids: removeIds })
      }).then(res => res.ok, () => false)
      if (removed) lootRemoved = removeIds.length
      else showNotification('error', 'Couldn\'t update loot, so nothing about loot was changed. Try again.')
      return removed
    }
    // Resolves false when nothing about loot was changed and the import should stop.
    const importLoot = async (): Promise<boolean> => {
      if (!saveLoot) return removeOldLoot()

      if (itemsToUse.length === 0) {
        showNotification('error', 'Couldn\'t import loot. Items database not available.')
        return false
      }

      const lines = lootDiff.addLines

      // Parse all lines first, collecting valid items for bulk insert
      const bulkItems: { loot_item_id: string; raid_tier_id: string; raid_event_id: string; awarded_date: string; character_id?: string; character_name?: string; notes?: string; award_copy?: number }[] = []
      const itemNameMap: Map<number, string> = new Map() // index -> charName for error mapping

      for (const line of lines) {
        const parts = line.split(';')
        if (parts.length !== 3) {
          results.loot.failed++
          results.loot.errors.push(`Invalid format: ${line}`)
          continue
        }

        const [, itemIdStr, characterName] = parts
        const itemIdMatch = itemIdStr.match(/\[(\d+)\]/)
        if (!itemIdMatch) {
          results.loot.failed++
          results.loot.errors.push(`Invalid item ID: ${itemIdStr}`)
          continue
        }

        const itemId = parseInt(itemIdMatch[1])
        const matchedItem = findByWowheadId(itemsToUse, itemId)
        const matchedCharacter = resolveNameForImport(characterName.trim(), resolvedMap)

        if (!matchedItem) {
          results.loot.failed++
          // Guild-scoped fallback (GH #277 D-03, SCOPE-01): search the
          // guild's OWN raid tiers across all its expansions (not just the
          // current one) so this "exists elsewhere" message is accurate
          // without ever leaking another guild's row, and matches the
          // Horde id's faction alias too. A query failure here must NOT be
          // swallowed into "not in database" — that would hide a real
          // error behind an ordinary-looking result, so it is surfaced
          // through the same import-errors list instead.
          try {
            const directLookup = await findGuildLootItemsByWowheadIds(
              supabase,
              activeGuild.id,
              wowheadIdCandidates(itemId)
            )

            if (directLookup.length > 0) {
              results.loot.errors.push(`Item #${itemId} (${directLookup[0].name}) exists but not in current expansion`)
            } else {
              results.loot.errors.push(`Item #${itemId} not in database - may need to add to loot tables`)
            }
          } catch (lookupError) {
            console.error('Failed to look up item for guild scope:', lookupError)
            results.loot.errors.push(`Item #${itemId}: couldn't verify against your guild's data - try again`)
          }
          continue
        }

        const charName = characterName.trim()
        const itemData: typeof bulkItems[number] = {
          loot_item_id: matchedItem.id,
          raid_tier_id: matchedItem.raid_tier_id,
          raid_event_id: showImportModal.raidId,
          awarded_date: showImportModal.date,
          character_name: charName,
          notes: 'Imported from Gargul',
        }
        if (matchedCharacter) {
          itemData.character_id = matchedCharacter.character_id
        }
        itemNameMap.set(bulkItems.length, charName)
        bulkItems.push(itemData)
      }

      // A line that can't be read may be the correction of an award that is about
      // to be removed, so the saved awards stay until every line can be read.
      if (removeIds.length > 0 && results.loot.failed > 0) {
        showNotification('error', 'Some loot lines couldn\'t be read, so nothing about loot was changed. Fix them and import again.')
        return false
      }
      if (!await removeOldLoot()) return false

      if (showImportModal.isEdit) {
        numberNewAwards(lootDiff.kept, bulkItems).forEach((copy, index) => { bulkItems[index].award_copy = copy })
      }

      // Bulk insert via API (bypasses RLS, verifies officer server-side)
      if (bulkItems.length > 0) {
        try {
          const res = await fetch('/api/loot-history/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ guild_id: activeGuild.id, items: bulkItems })
          })

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}))
            results.loot.errors.push(errBody.error || 'Loot import failed. Check permissions.')
            results.loot.failed += bulkItems.length
          } else {
            const { results: bulkResults } = await res.json()
            for (const r of bulkResults) {
              if (r.success) {
                results.loot.success++
              } else {
                results.loot.failed++
                const charName = itemNameMap.get(r.index) || 'Unknown'
                if (r.error === 'duplicate') {
                  results.loot.errors.push(`${charName} already has that item`)
                } else {
                  results.loot.errors.push(`${charName}: ${r.error}`)
                }
              }
            }
          }
        } catch {
          results.loot.errors.push('Network error during loot import')
          results.loot.failed += bulkItems.length
        }
      }
      return true
    }

    // An edit settles its loot before anything else, so a line that can't be
    // read stops it with the editor still open and nothing changed.
    if (showImportModal.isEdit && !await importLoot()) {
      setImporting(false)
      return
    }

    // Import Attendance — only if attendance data was actually provided AND
    // the user changed it from the pre-fill. In edit mode the text field is
    // pre-populated with only "attended" names, which excludes no-show /
    // benched / excused members. If we ran the import with unchanged
    // pre-fill data, those non-attended statuses would be deleted (the
    // import treats the paste as the authoritative list and removes
    // everyone else). Skipping unchanged data fixes the "loot-only edit
    // resets attendance" bug.
    const attendanceChanged = !showImportModal.isEdit || attendanceData !== initialAttendanceData
    if (attendanceData.trim() && attendanceChanged) {
      const names = parseMRTNames(attendanceData)

      const linkedUpdates: LinkedAttendanceUpdate[] = []
      const unlinkedUpdates: UnlinkedAttendanceUpdate[] = []
      const linkedCharacterIds: string[] = []
      const seenCharacterIds = new Set<string>()
      const seenUnlinkedNames = new Set<string>()

      names.forEach(name => {
        const member = resolveNameForImport(name, resolvedMap)

        if (member) {
          // Deduplicate by character_id to prevent "ON CONFLICT DO UPDATE cannot affect a row a second time"
          // This can happen when both a character name and its alias appear in the attendance list
          if (seenCharacterIds.has(member.character_id)) return
          seenCharacterIds.add(member.character_id)
          linkedCharacterIds.push(member.character_id)
          linkedUpdates.push({
            raid_event_id: showImportModal.raidId,
            character_id: member.character_id,
            user_id: member.user_id,
            signed_up: guildSettings?.use_signups || false,
            attended: true,
            no_call_no_show: false,
            was_late: false,
            was_benched: false,
            is_excused: false
          })
          results.attendance.success++
        } else {
          const nameLower = name.toLowerCase()
          if (seenUnlinkedNames.has(nameLower)) return
          seenUnlinkedNames.add(nameLower)
          unlinkedUpdates.push({
            raid_event_id: showImportModal.raidId,
            character_name: name,
            signed_up: guildSettings?.use_signups || false,
            attended: true,
            no_call_no_show: false,
            was_late: false,
            was_benched: false,
            is_excused: false
          })
          results.attendance.failed++
        }
      })

      // When editing, remove attendees no longer listed and leave the others as they are
      const shownNames = parseMRTNames(initialAttendanceData)
      let unchangedCharacterIds = new Set<string>()
      let savedReadFailed = false
      if (showImportModal.isEdit) {
        const { data: currentRecords, error: currentRecordsError } = await supabase
          .from('attendance_records')
          .select('id, character_id, character_name, attended')
          .eq('raid_event_id', showImportModal.raidId)

        if (currentRecordsError) {
          savedReadFailed = true
          saveFailures.push({ status: null, error: null })
        } else {
          const diff = diffAttendance(
            (currentRecords ?? []) as SavedAttendance[],
            linkedCharacterIds,
            names,
            shownNames,
            id => members.find(m => m.character_id === id)?.character_name,
          )
          unchangedCharacterIds = diff.unchangedCharacterIds
          if (diff.removeIds.length > 0) {
            const failure = await sendAttendanceBulk('DELETE', { guild_id: activeGuild.id, ids: diff.removeIds })
            if (failure) saveFailures.push(failure)
          }
        }
      }

      // Without the saved marks an upsert could turn "late" into "attended".
      const recordsToSave = savedReadFailed ? [] : linkedUpdates.filter(u => !unchangedCharacterIds.has(u.character_id))
      if (recordsToSave.length > 0) {
        const failure = await sendAttendanceBulk('POST', {
          guild_id: activeGuild.id,
          action: 'upsert',
          records: recordsToSave,
          onConflict: 'raid_event_id,character_id'
        })
        if (failure) saveFailures.push(failure)
      }

      // For unlinked attendees, selectively delete stale records and upsert current ones.
      // Only delete unlinked records whose names are NOT in the new import data,
      // rather than nuking all unlinked records (which caused data loss when names
      // were filtered from the pre-fill due to matching a newly-linked member).
      const newUnlinkedNames = new Set(unlinkedUpdates.map(u => u.character_name?.toLowerCase()))
      type UnlinkedRecord = { id: string; character_name: string | null; attended: boolean }
      const { data: existingUnlinked, error: existingUnlinkedError } = await supabase
        .from('attendance_records')
        .select('id, character_name, attended')
        .eq('raid_event_id', showImportModal.raidId)
        .is('character_id', null)

      if (existingUnlinkedError) {
        saveFailures.push({ status: null, error: null })
      } else {
        // An edit may only take out names its text showed.
        const removable = showImportModal.isEdit ? new Set(shownNames.map(name => name.toLowerCase())) : null
        const staleIds = (existingUnlinked as UnlinkedRecord[] || [])
          .filter(r => r.attended && r.character_name && !newUnlinkedNames.has(r.character_name.toLowerCase())
            && (!removable || removable.has(r.character_name.toLowerCase())))
          .map(r => r.id)

        if (staleIds.length > 0) {
          const failure = await sendAttendanceBulk('DELETE', { guild_id: activeGuild.id, ids: staleIds })
          if (failure) saveFailures.push(failure)
        }

        if (unlinkedUpdates.length > 0) {
          // Delete existing unlinked records that will be re-inserted (to avoid duplicates)
          const refreshIds = (existingUnlinked as UnlinkedRecord[] || [])
            .filter(r => r.character_name && newUnlinkedNames.has(r.character_name.toLowerCase()))
            .map(r => r.id)

          if (refreshIds.length > 0) {
            const failure = await sendAttendanceBulk('DELETE', { guild_id: activeGuild.id, ids: refreshIds })
            if (failure) saveFailures.push(failure)
          }

          const failure = await sendAttendanceBulk('POST', {
            guild_id: activeGuild.id,
            action: 'insert',
            records: unlinkedUpdates
          })
          if (failure) saveFailures.push(failure)
        }
      }
    }

    // Import Signups (if enabled and data provided, and changed from pre-fill)
    const signupsChanged = !showImportModal.isEdit || signupsData !== initialSignupsData
    if (guildSettings?.use_signups && signupsData.trim() && signupsChanged) {
      const names = parseMRTNames(signupsData)
      const signupCharacterIds: string[] = []
      const unlinkedSignupNames: string[] = []

      for (const name of names) {
        const member = resolveNameForImport(name, resolvedMap)

        if (member) {
          signupCharacterIds.push(member.character_id)
          results.signups.success++
        } else {
          unlinkedSignupNames.push(name)
          results.signups.failed++
        }
      }

      // For unlinked signup names, update existing unlinked records (from attendance)
      // or insert new ones (signup-only names not in attendance data)
      for (const name of unlinkedSignupNames) {
        const { data: existing, error: existingError } = await supabase
          .from('attendance_records')
          .select('id')
          .eq('raid_event_id', showImportModal.raidId)
          .eq('character_name', name)
          .is('character_id', null)
          .limit(1)

        if (existingError) {
          saveFailures.push({ status: null, error: null })
          continue
        }

        if (existing && existing.length > 0) {
          const failure = await sendAttendanceBulk('PATCH', {
            guild_id: activeGuild.id,
            updates: { signed_up: true },
            filters: { id: existing[0].id }
          })
          if (failure) saveFailures.push(failure)
        } else {
          const failure = await sendAttendanceBulk('POST', {
            guild_id: activeGuild.id,
            action: 'insert',
            records: [{
              raid_event_id: showImportModal.raidId,
              character_name: name,
              signed_up: true,
              attended: false,
              no_call_no_show: false,
              was_late: false,
              was_benched: false
            }]
          })
          if (failure) saveFailures.push(failure)
        }
      }

      if (signupCharacterIds.length > 0) {
        const failure = await sendAttendanceBulk('PATCH', {
          guild_id: activeGuild.id,
          updates: { signed_up: true },
          filters: { raid_event_id: showImportModal.raidId, character_ids: signupCharacterIds }
        })
        if (failure) saveFailures.push(failure)
      }
    }

    if (!showImportModal.isEdit && !await importLoot()) {
      const saveFailureMessage = importSaveFailureMessage(saveFailures)
      if (saveFailureMessage) {
        showNotification('error', saveFailureMessage)
      }
      setImporting(false)
      setShowImportModal(null)
      return
    }

    // Save any aliases that were marked "remember"
    const mapToSave = resolvedMap ?? resolvedAttendees
    const aliasesToSave = Array.from(mapToSave.entries())
      .filter(([, v]) => v.remember)
      .map(([aliasName, v]) => ({ alias_name: aliasName, character_id: v.member.character_id }))

    if (aliasesToSave.length > 0 && activeGuild) {
      try {
        const res = await fetch('/api/character-aliases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: activeGuild.id, aliases: aliasesToSave })
        })
        if (res.ok) {
          const { aliases: savedAliases } = await res.json()
          if (savedAliases) {
            setCharacterAliases(prev => {
              const existing = new Map(prev.map(a => [a.alias_name, a]))
              for (const sa of savedAliases) {
                existing.set(sa.alias_name, sa)
              }
              return Array.from(existing.values())
            })
          }
        }
      } catch (e) {
        console.error('Failed to save aliases:', e)
      }
    }

    // Reload attendance data and update summary counts for this raid
    const importedRaidId = showImportModal.raidId
    await loadRaidAttendance(importedRaidId)
    await refreshOtherTeams(importedRaidId, showImportModal.date)

    // Refresh summary count for this raid so collapsed headers show correct numbers
    try {
      const [{ data: summaryRecords }, { data: lootRecords }] = await Promise.all([
        supabase
          .from('attendance_records')
          .select('raid_event_id, attended, signed_up')
          .eq('raid_event_id', importedRaidId),
        supabase
          .from('loot_history')
          .select('raid_event_id')
          .eq('raid_event_id', importedRaidId)
      ])
      const attended = summaryRecords?.filter((r: { attended: boolean }) => r.attended).length || 0
      const signedUp = summaryRecords?.filter((r: { signed_up: boolean }) => r.signed_up).length || 0
      const loot = lootRecords?.length || 0
      setRaidSummaryCounts(prev => ({ ...prev, [importedRaidId]: { attended, signedUp, loot } }))
    } catch {
      // Non-critical
    }

    setImporting(false)
    setShowImportModal(null)
    setAttendanceData('')
    setLootData('')
    setSignupsData('')

    // Clean up resolution state
    setResolvedAttendees(new Map())
    setPendingImportData(null)
    setUnmatchedAttendeeNames([])

    // Show results
    const parts: string[] = []

    if (attendanceData.trim()) {
      parts.push(`Attendance: ${results.attendance.success} matched${results.attendance.failed > 0 ? `, ${results.attendance.failed} unmatched` : ''}`)
    }

    if (saveLoot || lootRemoved > 0) {
      parts.push(`Loot: ${results.loot.success} recorded${lootRemoved > 0 ? `, ${lootRemoved} removed` : ''}${results.loot.failed > 0 ? `, ${results.loot.failed} failed` : ''}`)
    }

    if (guildSettings?.use_signups && signupsData.trim()) {
      parts.push(`Signups: ${results.signups.success} matched${results.signups.failed > 0 ? `, ${results.signups.failed} unmatched` : ''}`)
    }

    const saveFailureMessage = importSaveFailureMessage(saveFailures)
    const hasErrors = results.attendance.failed > 0 || results.loot.failed > 0 || results.signups.failed > 0 || saveFailureMessage !== null
    showNotification(hasErrors ? 'warning' : 'success', `Import complete. ${parts.join(' | ')}`)
    if (saveFailureMessage) {
      showNotification('error', saveFailureMessage)
    }
  }

  // Parse Gargul loot export format: DATE;[ITEM_ID];CHARACTER_NAME
  const parseLootImportData = () => {
    if (!showImportModal) return []

    const lines = lootData
      .trim()
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)

    const raidDate = showImportModal.date // e.g., "2024-12-15"

    const parsed: typeof pendingLootImports = []

    lines.forEach((line, index) => {
      // Format: DATE;[ITEM_ID];CHARACTER_NAME
      // Example: 12/15/2024;[16859];Lukasdnmd
      const parts = line.split(';')
      if (parts.length !== 3) {
        console.warn(`Line ${index + 1}: Invalid format - expected DATE;[ITEM_ID];CHARACTER_NAME`)
        return
      }

      const [dateStr, itemIdStr, characterName] = parts

      // Parse item ID from brackets [16859] -> 16859
      const itemIdMatch = itemIdStr.match(/\[(\d+)\]/)
      if (!itemIdMatch) {
        console.warn(`Line ${index + 1}: Could not parse item ID from "${itemIdStr}"`)
        return
      }
      const itemId = parseInt(itemIdMatch[1])

      // Validate date matches raid day (optional warning)
      // Convert MM/DD/YYYY to YYYY-MM-DD for comparison
      const dateParts = dateStr.split('/')
      if (dateParts.length === 3) {
        const importDate = `${dateParts[2]}-${dateParts[0].padStart(2, '0')}-${dateParts[1].padStart(2, '0')}`
        if (importDate !== raidDate) {
          console.warn(`Line ${index + 1}: Date mismatch - import date ${importDate} vs raid date ${raidDate}`)
        }
      }

      // Try to match item by wowhead_id
      const matchedItem = findByWowheadId(lootItems, itemId)

      // Try to match character by name (direct + alias + resolved)
      const matchedCharacter = resolveNameForImport(characterName.trim())

      parsed.push({
        date: dateStr,
        itemId,
        characterName: characterName.trim(),
        matchedItem,
        matchedCharacter,
        needsItemSelection: !matchedItem
      })
    })

    return parsed
  }

  // Import loot to loot_history
  const importLoot = async () => {
    if (!showImportModal || !activeGuild) return

    setImporting(true)

    // Parse the data first
    const parsedData = parseLootImportData()

    // Check for unmatched items
    const unmatchedItems = parsedData.filter(p => p.needsItemSelection)
    if (unmatchedItems.length > 0) {
      setPendingLootImports(parsedData)
      setImporting(false)
      // Show selection modal for first unmatched item
      const firstUnmatched = unmatchedItems[0]
      const index = parsedData.findIndex(p => p === firstUnmatched)
      setShowLootSelectionModal({ index, itemId: firstUnmatched.itemId, characterName: firstUnmatched.characterName })
      return
    }

    // All items matched, proceed with import
    await processLootImport(parsedData)
  }

  // Process the actual loot import
  const processLootImport = async (parsedData: typeof pendingLootImports) => {
    if (!showImportModal || !activeGuild) return

    setImporting(true)

    // Clear existing loot for this raid event before re-importing
    // This prevents duplicates when re-importing updated loot data
    if (showImportModal.isEdit) {
      await fetch('/api/loot-history/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id, raid_event_id: showImportModal.raidId })
      })
    }

    let successCount = 0
    let errorCount = 0
    const errors: string[] = []

    // Collect valid items for bulk insert
    const bulkItems: { loot_item_id: string; raid_tier_id: string; raid_event_id: string; awarded_date: string; character_id?: string; character_name?: string; notes?: string }[] = []
    const entryMap: Map<number, typeof parsedData[number]> = new Map()

    for (const entry of parsedData) {
      if (!entry.matchedItem) {
        errorCount++
        errors.push(`${entry.characterName}: Item ID ${entry.itemId} not found`)
        continue
      }

      const characterId = entry.matchedCharacter?.character_id
      if (!characterId) {
        errorCount++
        errors.push(`${entry.characterName}: Character not found in guild`)
        continue
      }

      entryMap.set(bulkItems.length, entry)
      bulkItems.push({
        loot_item_id: entry.matchedItem.id,
        raid_tier_id: entry.matchedItem.raid_tier_id,
        raid_event_id: showImportModal.raidId,
        awarded_date: showImportModal.date,
        character_id: characterId,
        notes: `Imported from Gargul - Item ID: ${entry.itemId}`,
      })
    }

    if (bulkItems.length > 0) {
      try {
        const res = await fetch('/api/loot-history/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: activeGuild.id, items: bulkItems })
        })

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          errors.push(errBody.error || 'Loot import failed. Check permissions.')
          errorCount += bulkItems.length
        } else {
          const { results: bulkResults } = await res.json()
          for (const r of bulkResults) {
            const entry = entryMap.get(r.index)
            if (r.success) {
              successCount++
              // BLP is now updated server-side in /api/loot-history/bulk
            } else {
              errorCount++
              const name = entry?.characterName || 'Unknown'
              if (r.error === 'duplicate') {
                errors.push(`${name}: Already received ${entry?.matchedItem?.name || 'that item'}`)
              } else {
                errors.push(`${name}: ${r.error}`)
              }
            }
          }
        }
      } catch {
        errors.push('Network error during loot import')
        errorCount += bulkItems.length
      }
    }

    setImporting(false)
    setPendingLootImports([])
    setShowImportModal(null)
    setImportData('')
    setImportType('attendance')

    if (successCount > 0) {
      trackClientEvent('loot_item_imported', {
        guild_id: activeGuild.id,
        item_count: successCount,
      })
    }

    // Show results
    showNotification(
      errorCount > 0 ? 'warning' : 'success',
      `Loot import complete. ${countOf(successCount, 'item')} recorded${errorCount > 0 ? `, ${countOf(errorCount, 'error')}` : ''}`
    )
  }

  // Handle item selection for unmatched items
  const handleLootItemSelection = (selectedItem: typeof lootItems[0]) => {
    if (!showLootSelectionModal) return

    const updatedPending = [...pendingLootImports]
    updatedPending[showLootSelectionModal.index] = {
      ...updatedPending[showLootSelectionModal.index],
      matchedItem: selectedItem,
      needsItemSelection: false
    }
    setPendingLootImports(updatedPending)

    // Check if there are more unmatched items
    const nextUnmatched = updatedPending.findIndex((p, i) => i > showLootSelectionModal.index && p.needsItemSelection)
    if (nextUnmatched !== -1) {
      const next = updatedPending[nextUnmatched]
      setShowLootSelectionModal({ index: nextUnmatched, itemId: next.itemId, characterName: next.characterName })
      setLootSearchQuery('')
    } else {
      // All items matched, proceed with import
      setShowLootSelectionModal(null)
      setLootSearchQuery('')
      processLootImport(updatedPending)
    }
  }

  // Skip unmatched item
  const skipLootItemSelection = () => {
    if (!showLootSelectionModal) return

    const updatedPending = pendingLootImports.filter((_, i) => i !== showLootSelectionModal.index)
    setPendingLootImports(updatedPending)

    // Check if there are more unmatched items
    const nextUnmatched = updatedPending.findIndex(p => p.needsItemSelection)
    if (nextUnmatched !== -1) {
      const next = updatedPending[nextUnmatched]
      setShowLootSelectionModal({ index: nextUnmatched, itemId: next.itemId, characterName: next.characterName })
      setLootSearchQuery('')
    } else if (updatedPending.length > 0) {
      // All remaining items matched, proceed with import
      setShowLootSelectionModal(null)
      setLootSearchQuery('')
      processLootImport(updatedPending)
    } else {
      // No items left
      setShowLootSelectionModal(null)
      setLootSearchQuery('')
      setPendingLootImports([])
    }
  }

  // Attendee resolution modal handlers
  const handleAttendeeResolution = (member: Member) => {
    const currentName = showAttendeeResolutionModal?.name
    if (!currentName) return

    // Build new map synchronously so we can pass it to executeImport
    const newResolved = new Map(resolvedAttendees)
    newResolved.set(currentName.toLowerCase(), { member, remember: rememberAlias })
    setResolvedAttendees(newResolved)

    // Advance to next unmatched name
    const currentIndex = showAttendeeResolutionModal.index
    const nextIndex = currentIndex + 1
    if (nextIndex < unmatchedAttendeeNames.length) {
      setShowAttendeeResolutionModal({ index: nextIndex, name: unmatchedAttendeeNames[nextIndex] })
      setAttendeeSearchQuery('')
      setRememberAlias(true)
    } else {
      // All resolved - pass the map directly to avoid stale state
      setShowAttendeeResolutionModal(null)
      setAttendeeSearchQuery('')
      executeImport(newResolved)
    }
  }

  const skipAttendeeResolution = () => {
    if (!showAttendeeResolutionModal) return

    const currentIndex = showAttendeeResolutionModal.index
    const nextIndex = currentIndex + 1
    if (nextIndex < unmatchedAttendeeNames.length) {
      setShowAttendeeResolutionModal({ index: nextIndex, name: unmatchedAttendeeNames[nextIndex] })
      setAttendeeSearchQuery('')
      setRememberAlias(true)
    } else {
      setShowAttendeeResolutionModal(null)
      setAttendeeSearchQuery('')
      executeImport(resolvedAttendees)
    }
  }

  const skipAllAttendeeResolution = () => {
    setShowAttendeeResolutionModal(null)
    setAttendeeSearchQuery('')
    executeImport(resolvedAttendees)
  }

  const cancelAttendeeResolution = () => {
    setShowAttendeeResolutionModal(null)
    setAttendeeSearchQuery('')
    setResolvedAttendees(new Map())
    setPendingImportData(null)
    setUnmatchedAttendeeNames([])
  }

  const getAttendanceCount = useCallback((raidId: string) => {
    // Use full attendance data if loaded, otherwise fall back to summary counts
    if (attendance[raidId]) {
      const linkedCount = Object.values(attendance[raidId]).filter(a => a.attended).length
      const unlinkedCount = (unlinkedAttendees[raidId] || []).filter(u => u.status.attended).length
      return linkedCount + unlinkedCount
    }
    return raidSummaryCounts[raidId]?.attended || 0
  }, [attendance, unlinkedAttendees, raidSummaryCounts])

  const getSignupCount = useCallback((raidId: string) => {
    if (attendance[raidId]) {
      const linkedCount = Object.values(attendance[raidId]).filter(a => a.signed_up).length
      const unlinkedCount = (unlinkedAttendees[raidId] || []).filter(u => u.status.signed_up).length
      return linkedCount + unlinkedCount
    }
    return raidSummaryCounts[raidId]?.signedUp || 0
  }, [attendance, unlinkedAttendees, raidSummaryCounts])

  const getLootCount = useCallback((raidId: string) => {
    if (raidLoot[raidId]) return raidLoot[raidId].length
    return raidSummaryCounts[raidId]?.loot || 0
  }, [raidLoot, raidSummaryCounts])

  // Group raids by week (prefer expansion schedule, fall back to guild settings)
  const firstRaidDay = currentExpansion?.first_raid_day ?? guildSettings?.first_raid_day ?? 0

  const toggleWeekExpanded = useCallback((weekStart: string) => {
    setExpandedWeeks(prev => {
      const newSet = new Set(prev)
      if (newSet.has(weekStart)) {
        newSet.delete(weekStart)
      } else {
        newSet.add(weekStart)
      }
      return newSet
    })
  }, [])

  const todayWeekStart = useMemo(
    () => getWeekStart(toDateString(new Date()), firstRaidDay),
    [firstRaidDay]
  )

  const getWeekLabel = useCallback((weekStartDate: string) => {
    const start = parseDate(weekStartDate)
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    const sameMonth =
      start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
    const startStr = start.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
    const endStr = sameMonth
      ? String(end.getDate())
      : end.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
    const currentYear = new Date().getFullYear()
    const showYear =
      start.getFullYear() !== currentYear || end.getFullYear() !== currentYear
    return showYear ? `${startStr} – ${endStr}, ${end.getFullYear()}` : `${startStr} – ${endStr}`
  }, [])

  const getWeekRelativeTag = useCallback(
    (weekStartDate: string): 'this' | 'last' | null => {
      if (weekStartDate === todayWeekStart) return 'this'
      const prev = parseDate(todayWeekStart)
      prev.setDate(prev.getDate() - 7)
      if (toDateString(prev) === weekStartDate) return 'last'
      return null
    },
    [todayWeekStart]
  )

  // Memoize expensive raid grouping computation
  const { raidsByWeek, weekKeys } = useMemo(() => {
    const seenDays = new Set<string>()
    const grouped = raidDates.reduce((acc, raid) => {
      const weekStart = getWeekStart(raid.raid_date, firstRaidDay)
      if (!acc[weekStart]) {
        acc[weekStart] = []
      }
      // One card per raid day. Two teams on the same date are two raid days.
      const day = raidDayKey(raid, hasTeams)
      if (!seenDays.has(day)) {
        seenDays.add(day)
        acc[weekStart].push(raid)
      }
      return acc
    }, {} as Record<string, RaidEvent[]>)

    // Sort raids within each week by date ascending (earliest first). The sort
    // is stable, so raids on one date keep their team order.
    Object.keys(grouped).forEach(weekStart => {
      grouped[weekStart].sort((a, b) => a.raid_date.localeCompare(b.raid_date))
    })

    const keys = Object.keys(grouped).sort((a, b) => b.localeCompare(a)) // Most recent first
    return { raidsByWeek: grouped, weekKeys: keys }
  }, [raidDates, firstRaidDay, hasTeams])

  // The All teams view can show two raids on one date, so each card says whose
  // it is and lists that team. Kept free of attendance, so marking one raider
  // does not hand every card a new roster.
  const showsAllTeams = hasTeams && !activeTeamId
  const raidRosters = useMemo(
    () => (showsAllTeams ? buildRaidRosters(raidDates, members) : null),
    [showsAllTeams, raidDates, members]
  )
  const raidTeamLabel = (raidId: string | undefined): string | undefined => {
    if (!showsAllTeams || !raidId) return undefined
    const teamId = raidDates.find(r => r.id === raidId)?.raid_team_id
    return teams.find(t => t.id === teamId)?.name ?? 'All teams'
  }

  // Compute upcoming raid dates (next week only) for the preview section
  const upcomingRaidDates = useMemo(() => {
    const raidScheduleSource = currentExpansion?.raid_days_per_week != null ? currentExpansion : guildSettings
    if (!raidScheduleSource) return []

    const { raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day } = raidScheduleSource
    const configuredRaidDays = [first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day]
      .filter(day => day !== null && day !== undefined)
      .slice(0, raid_days_per_week as number)

    if (configuredRaidDays.length === 0) return []

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)

    // Find next 7 days of raid dates starting from tomorrow
    const upcoming: string[] = []
    const cursor = new Date(tomorrow)
    const limit = new Date(tomorrow)
    limit.setDate(limit.getDate() + 7)

    while (cursor < limit) {
      if (configuredRaidDays.includes(cursor.getDay())) {
        upcoming.push(toDateString(cursor))
      }
      cursor.setDate(cursor.getDate() + 1)
    }

    // Filter out any dates that already exist in raidDates (already tracked)
    const existingDates = new Set(raidDates.map(r => r.raid_date))
    return upcoming.filter(d => !existingDates.has(d))
  }, [currentExpansion, guildSettings, raidDates])

  // Memoize import preview computations (run on every keystroke in the import modal)
  const attendancePreview = useMemo(() => {
    return attendanceData.trim() ? parseAttendancePreview(attendanceData) : null
  }, [attendanceData, members, characterAliases])

  const lootPreview = useMemo(() => {
    return lootData.trim() ? parseLootPreview(lootData) : null
  }, [lootData, lootItems, members, characterAliases])

  const signupsPreview = useMemo(() => {
    return signupsData.trim() ? parseSignupsPreview(signupsData) : null
  }, [signupsData, members, characterAliases])

  // Memoize loot item filtering for the selection modal (avoids re-filtering 1000+ items on every keystroke)
  const filteredLootItems = useMemo(() => {
    if (lootSearchQuery.length === 0) return lootItems
    const q = lootSearchQuery.toLowerCase()
    return lootItems.filter(item =>
      item.name.toLowerCase().includes(q) ||
      item.boss_name.toLowerCase().includes(q)
    )
  }, [lootItems, lootSearchQuery])

  // Memoize member filtering/sorting for the attendee resolution modal
  const filteredResolutionMembers = useMemo(() => {
    const searchTarget = showAttendeeResolutionModal?.name || ''
    const filtered = attendeeSearchQuery.length === 0
      ? members
      : members.filter(m =>
          m.character_name.toLowerCase().includes(attendeeSearchQuery.toLowerCase()) ||
          m.class_name.toLowerCase().includes(attendeeSearchQuery.toLowerCase())
        )
    if (attendeeSearchQuery.length > 0) return filtered.slice(0, 40)
    return [...filtered]
      .sort((a, b) => nameSimilarity(b.character_name, searchTarget) - nameSimilarity(a.character_name, searchTarget))
      .slice(0, 40)
  }, [members, attendeeSearchQuery, showAttendeeResolutionModal?.name])

  if (loading && !teamsFailed) {
    return <RaidTrackingPageSkeleton />
  }

  const today = toDateString(new Date())

  // Recording a drop writes loot history, which the server gates on
  // manage_loot, a separate permission from the attendance one this page needs.
  const canRecordLoot = hasPermission('manage_loot')

  // Check if raid start date is in the future
  const raidStartDateInFuture = currentExpansion?.raid_start_date && currentExpansion.raid_start_date > today

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 font-poppins">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <Heading level={1} emblem="dragon-trophy">Raid Tracking</Heading>
          <p className="text-muted-foreground mt-1 text-base">
            {activeTab === 'tracking' ? 'Track attendance and record loot for each raid day' : 'View loot distribution history'}
            {currentExpansion && (
              <span className="text-accent ml-2">• {currentExpansion.expansion_name}</span>
            )}
          </p>
        </div>

        {/* Team filter + Tabs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        {hasTeams && (
          <TeamSelector
            teams={teams}
            activeTeamId={activeTeamId}
            onTeamChange={setTeam}
            className="w-40"
          />
        )}
        {activeTab === 'tracking' && !raidStartDateInFuture && (
          <Button
            variant="outline"
            // Saved now, the raid day would belong to no team.
            disabled={teamsFailed}
            onClick={openBonusModal}
            className="self-start"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={16} />
            <span className="hidden sm:inline">Add bonus raid day</span>
            <span className="sm:hidden">Bonus day</span>
          </Button>
        )}
        <SegmentedControl
          options={[
            { value: 'tracking', label: 'Tracking' },
            { value: 'history', label: 'Loot history' }
          ]}
          value={activeTab}
          onChange={setActiveTab}
          className="self-start"
        />
        </div>
      </div>

      {/* Warning: no team selected in a team-enabled guild. Since commit
          3606607 the ensure route refuses to create unassigned events in a
          guild that has teams, so the All-teams view is read-only for event
          creation (GH-267). */}
      {hasTeams && !activeTeamId && activeTab === 'tracking' && (
        <Alert variant="warning">
          <AlertDescription className="text-foreground">
            No team selected. Raid events are only created for a selected team, so this view shows
            existing events but will not add new raid days. Select a team above to track this week.
          </AlertDescription>
        </Alert>
      )}

      {teamsFailed && (
        <ErrorState
          message={activeTab === 'tracking' ? RAID_LOAD_ERROR : LOOT_HISTORY_LOAD_ERROR}
          onRetry={retryTeams}
          variant="card"
          size="lg"
        />
      )}

      {/* Tracking Tab Content */}
      {activeTab === 'tracking' && !teamsFailed && (
        <>
      {/* Legend */}
      {!raidStartDateInFuture && (
        <div className="flex items-center gap-3 sm:gap-4 text-12 sm:text-13 flex-wrap">
          <span className="text-muted-foreground">Status:</span>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded bg-background-elevated border border-border border-l-2 border-l-success"></div>
            <span className="text-muted-foreground">Attended</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded bg-background-elevated border border-border border-l-2 border-l-warning"></div>
            <span className="text-muted-foreground">Late</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded bg-background-elevated border border-border border-l-2 border-l-standby"></div>
            <span className="text-muted-foreground">Standby</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded bg-background-elevated border border-border border-l-2 border-l-destructive"></div>
            <span className="text-muted-foreground">No show</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded bg-background-elevated border border-border border-l-2 border-l-muted-foreground"></div>
            <span className="text-muted-foreground">Excused</span>
          </div>
          {guildSettings?.use_signups && (
            <>
              <span className="text-border">|</span>
              <div className="flex items-center gap-1">
                <Checkbox checked disabled className="h-4 w-4 opacity-60" />
                <span className="text-muted-foreground">Signed Up</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Future Raid Start Message */}
      {raidStartDateInFuture && currentExpansion && (
        <Card className="p-8 text-center">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 mx-auto bg-accent/20 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-24 font-bold text-foreground">{currentExpansion.expansion_name} raids haven&apos;t started yet</h3>
            <p className="text-muted-foreground text-14">
              Your first raid week for <span className="text-accent">{currentExpansion.expansion_name}</span> is scheduled to begin on{' '}
              <span className="text-foreground font-medium">
                {parseDate(currentExpansion.raid_start_date || '2026-01-01').toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric'
                })}
              </span>
            </p>
            <p className="text-foreground-muted text-13">
              Once raids begin, you&apos;ll track attendance, signups and raid days here.
            </p>
          </div>
        </Card>
      )}

      {loadFailed && !raidStartDateInFuture && (
        <ErrorState message={RAID_LOAD_ERROR} onRetry={() => setReloadKey(n => n + 1)} variant="card" size="lg" />
      )}

      {/* Raid Days Grouped by Week */}
      {!raidStartDateInFuture && !loadFailed && (
        <div className="space-y-6">

        {/* Upcoming Week Preview */}
        {upcomingRaidDates.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <svg className="w-6 h-6 text-muted-foreground flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <h2 className="text-24 font-bold text-muted-foreground">Coming up</h2>
              <div className="flex-1 h-[1px] bg-foreground/10"></div>
            </div>

            <div className="space-y-2">
              {upcomingRaidDates.map(dateStr => {
                const date = parseDate(dateStr)
                const formatted = date.toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })
                return (
                  <Card key={dateStr} className="bg-background-elevated/50 border-dashed px-5 py-4">
                    <p className="text-14 text-muted-foreground">
                      <span className="font-medium text-foreground">{formatted}</span>
                      {' '}· available for tracking on the day
                    </p>
                  </Card>
                )
              })}
            </div>
          </div>
        )}

        {weekKeys.map((weekStart) => {
          const raids = raidsByWeek[weekStart]
          const isWeekExpanded = expandedWeeks.has(weekStart)
          const nonSkippedRaids = raids.filter((r) => !r.is_skipped)
          const weekAttended = nonSkippedRaids.reduce(
            (sum, r) => sum + getAttendanceCount(r.id),
            0
          )
          const weekLoot = nonSkippedRaids.reduce(
            (sum, r) => sum + getLootCount(r.id),
            0
          )

          return (
            <WeekGroup
              key={weekStart}
              weekStart={weekStart}
              label={getWeekLabel(weekStart)}
              relativeTag={getWeekRelativeTag(weekStart)}
              isExpanded={isWeekExpanded}
              raidCount={nonSkippedRaids.length}
              attendedCount={weekAttended}
              lootCount={weekLoot}
              onToggle={toggleWeekExpanded}
            >
              {raids.map((raid) => {
                const isExpanded = expandedRaids.has(raid.id)
                const attendedCount = getAttendanceCount(raid.id)
                const signupCount = getSignupCount(raid.id)
                const lootCount = getLootCount(raid.id)
                const hasImportedData = attendedCount > 0 || lootCount > 0

                return (
                  <RaidCard
                    key={raid.id}
                    raid={raid}
                    isExpanded={isExpanded}
                    isPast={raid.raid_date < today}
                    today={today}
                    hasImportedData={hasImportedData}
                    attendedCount={attendedCount}
                    signupCount={signupCount}
                    lootCount={lootCount}
                    members={members}
                    roster={raidRosters?.[raid.id]}
                    teamLabel={raidTeamLabel(raid.id)}
                    attendanceMap={attendance[raid.id]}
                    attendanceFailed={failedRaids.has(raid.id)}
                    onRetryAttendance={loadRaidAttendance}
                    loot={raidLoot[raid.id]}
                    unlinkedAttendees={unlinkedAttendees[raid.id]}
                    useSignups={!!guildSettings?.use_signups}
                    canPostDiscord={!!guildSettings?.raid_summary_channel_id}
                    canLinkWcl={!!guildSettings?.wcl_guild_url && !raid.wcl_report_code}
                    canRecordLoot={canRecordLoot}
                    isPostingDiscord={postingDiscord === raid.id}
                    isLinkingWcl={linkingWcl === raid.id}
                    isOpeningImport={openingImport === raid.id}
                    isOpeningRecordLoot={openingRecordLoot === raid.id}
                    isUnskipping={unskippingRaid === raid.id}
                    onToggleExpanded={toggleRaidExpanded}
                    onImport={handleImportClick}
                    onRecordLoot={handleRecordLootClick}
                    onPostToDiscord={handlePostToDiscord}
                    onLinkWcl={handleLinkWcl}
                    onSkipDay={toggleSkipDay}
                    onCycleStatus={cycleStatus}
                    onSetAttendanceStatus={setAttendanceStatus}
                    onToggleSignup={toggleSignup}
                    onRemoveFromAttendance={removeFromAttendance}
                    onMarkAllAttended={markAllAttended}
                    onOpenReassign={setReassignModal}
                    onDeleteLootEntry={deleteLootEntry}
                  />
                )
              })}
            </WeekGroup>
          )
        })}
        </div>
      )}
        </>
      )}

      {/* Loot History Tab Content */}
      {activeTab === 'history' && !teamsFailed && (
        <LootHistoryTab activeTeamId={activeTeamId} />
      )}

      {showBonusModal && (
        <BonusRaidModal
          open={showBonusModal}
          date={bonusDate}
          notes={bonusNotes}
          maxDate={today}
          creating={creatingBonus}
          activeTeamId={activeTeamId}
          hasTeams={hasTeams}
          onDateChange={setBonusDate}
          onNotesChange={setBonusNotes}
          onCancel={() => setShowBonusModal(false)}
          onSubmit={submitBonusRaidDay}
        />
      )}

      {showSkipModal && (
        <SkipDayModal
          open={!!showSkipModal}
          date={showSkipModal.date}
          teamLabel={raidTeamLabel(showSkipModal.raidId)}
          reason={skipReason}
          onReasonChange={setSkipReason}
          skipping={skippingDay}
          onCancel={() => setShowSkipModal(null)}
          onConfirm={confirmSkipDay}
        />
      )}

      {showImportModal && (
        <ImportModal
          target={showImportModal}
          teamLabel={raidTeamLabel(showImportModal.raidId)}
          attendanceData={attendanceData}
          lootData={lootData}
          signupsData={signupsData}
          initialAttendanceData={initialAttendanceData}
          initialLootData={initialLootData}
          initialSignupsData={initialSignupsData}
          attendancePreview={attendancePreview}
          lootPreview={lootPreview}
          signupsPreview={signupsPreview}
          importing={importing}
          useSignups={!!guildSettings?.use_signups}
          onAttendanceChange={setAttendanceData}
          onLootChange={setLootData}
          onSignupsChange={setSignupsData}
          onClose={handleCloseImportModal}
          onClearFields={() => {
            setAttendanceData('')
            setLootData('')
            setSignupsData('')
          }}
          onClearSavedData={clearRaidData}
          onImport={importAllRaidData}
        />
      )}

      {recordLootTarget && (
        <RecordLootModal
          target={recordLootTarget}
          teamLabel={raidTeamLabel(recordLootTarget.raidId)}
          lootItems={lootItems}
          members={members}
          attendanceMap={attendance[recordLootTarget.raidId]}
          onClose={() => setRecordLootTarget(null)}
          onRecord={recordLoot}
        />
      )}

      {showLootSelectionModal && (
        <LootItemSelectionModal
          target={showLootSelectionModal}
          searchQuery={lootSearchQuery}
          filteredItems={filteredLootItems}
          onSearchQueryChange={setLootSearchQuery}
          onSelect={handleLootItemSelection}
          onSkip={skipLootItemSelection}
        />
      )}

      {showAttendeeResolutionModal && (
        <AttendeeResolutionModal
          target={showAttendeeResolutionModal}
          totalUnmatched={unmatchedAttendeeNames.length}
          searchQuery={attendeeSearchQuery}
          filteredMembers={filteredResolutionMembers}
          rememberAlias={rememberAlias}
          onSearchQueryChange={setAttendeeSearchQuery}
          onResolve={handleAttendeeResolution}
          onSkip={skipAttendeeResolution}
          onSkipAll={skipAllAttendeeResolution}
          onCancel={cancelAttendeeResolution}
          onRememberAliasChange={setRememberAlias}
        />
      )}

      {reassignModal && (
        <ReassignLootModal
          target={reassignModal}
          members={members}
          onClose={() => setReassignModal(null)}
          onReassign={reassignLoot}
          reassigningLootId={reassigningLootId}
        />
      )}

      {ConfirmDialog}
    </div>
  )
}
