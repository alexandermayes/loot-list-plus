'use client'

import { createClient } from '@/utils/supabase/client'
import { trackClientEvent } from '@/utils/analytics/client'
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Calendar01Icon, ArrowDown01Icon, ArrowUp01Icon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'
import { AttendanceContentSkeleton } from '@/components/ui/skeletons'
import { ErrorState } from '@/components/ui/error-state'
import { Heading } from '@/components/ui/typography'
import { computeAttendance, computeBestTeamAttendance, computeCombinedAttendance, getRankModifier, getAttendanceWindowEnd, guildToday, isInVacationWeek, resolveAttendanceWindow, splitRaidsForTeam, type AttendanceWindow } from '@/domain/scoring'
import { useNotification } from '@/app/contexts/NotificationContext'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { getWclReportUrl } from '@/lib/warcraftlogs'
import { InfoTooltip } from '@/components/ui/info-tooltip'
import { parseDate, toDateString } from '@/utils/date'
import { isDateScheduled } from '@/domain/raid-team/schedule-history'
import { teamIdsByCharacter } from '@/domain/raid-team/membership'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import { countBusiestTeamRaidDays, countTeamRaidDays, resolveRaidDays, resolveRollingWeeks, resolveTeamSchedule, type RaidDaySettings } from '@/domain/raid-team/settings'
import { detectScheduleMismatch, type ScheduleMismatchEvent } from '@/domain/raid-team/schedule-mismatch'
import type { TeamSchedule } from '@/domain/raid-team/types'
import { useRaidTeam } from '@/app/hooks/useRaidTeam'
import { TeamSelector } from '@/app/components/TeamSelector'
import { assertRead } from '@/utils/supabase/assert-read'
import { chunkIds, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { describeYourRaids, getRaidState, RAID_STATES, raidsOwed, type RaidState, type YourRaid } from './your-raids'
import { YourRaids } from './YourRaids'
import { VacationWeeksCard } from './VacationWeeksCard'
import { readVacationWeeks } from '@/lib/attendance/vacation-weeks'
import { classTextColor } from '@/lib/class-text-color'

// Guild settings row shape used by the attendance views. Mirrors the guild
// settings shape used elsewhere (e.g. MasterSheetContent): the explicit fields
// are the ones read here, and the index signature carries the remaining
// guild_settings columns (and satisfies the scoring engine's config param).
interface GuildSettingsRow {
  first_raid_day?: number | null
  second_raid_day?: number | null
  third_raid_day?: number | null
  fourth_raid_day?: number | null
  fifth_raid_day?: number | null
  raid_days_per_week?: number
  weekly_attendance_minimum?: number | null
  combined_team_attendance?: boolean
  vacation_weeks_enabled?: boolean
  week_reset_day?: number | null
  new_member_mode?: 'raw' | 'fair' | 'minimum_gate'
  rolling_attendance_weeks?: number
  max_attendance_bonus?: number
  decimal_places?: number
  wcl_guild_url?: string | null
  // Allow additional fields from the guild_settings table
  [key: string]: unknown
}

// Day-of-week names for the schedule-mismatch banner (0=Sun..6=Sat).
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Join day names with no Oxford comma: "Friday", "Friday and Monday", "Friday, Monday and Sunday". */
function formatDayList(days: number[]): string {
  const names = days.map(d => DAY_NAMES[d] ?? `day ${d}`)
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

interface RaidEvent {
  id: string
  raid_date: string
  is_skipped: boolean
  notes: string | null
  wcl_report_code: string | null
  raid_team_id?: string | null
  is_bonus?: boolean
}

interface GuildRaider {
  id: string
  name: string
  role: string
  className: string
  classColor: string
  attendanceScore: number
  raidsInWindow: number
  countedEventIds: string[]
  coveredEventIds: string[]
  /** Raids with another team that count here, and are not in the grid. */
  fillIns: Pick<RaidEvent, 'id' | 'raid_date' | 'raid_team_id'>[]
  /** The team the score is from, for a raider on several teams in All teams. */
  bestTeamId: string | null
  /** Whether the score is from the raids of several teams together. */
  acrossTeams: boolean
  attendance: Map<string, AttendanceStatus>
  /** The raids they are expected at, which is fewer than the grid shows in a guild with teams. */
  owedEventIds: ReadonlySet<string>
  /** The weeks they take off, as the first day of each. */
  vacationWeeks: readonly string[] | undefined
  /** How many weeks their score counts: their team's own number, or the guild's. */
  weeks: number
  /** The first raid day of those weeks. */
  countsFrom: string
}

interface AttendanceStatus {
  signed_up: boolean
  attended: boolean
  no_call_no_show: boolean
  was_late?: boolean
  was_benched?: boolean
  is_excused?: boolean
  points_override?: number | null
}

interface WeekGroup {
  weekStart: string
  label: string
  isMostRecent: boolean
  isUpcoming: boolean
  /** True when none of its raids are in the weeks that count. */
  isOutsideWindow: boolean
  raids: (RaidEvent & { isOutsideWindow: boolean })[]
}

const cellStyle: Record<RaidState, string> = {
  attended: 'bg-success/30 text-success',
  late: 'bg-warning/30 text-warning',
  benched: 'bg-accent/30 text-accent',
  'signed-up': 'bg-accent/30 text-accent',
  'no-show': 'bg-destructive/30 text-destructive',
  excused: 'bg-muted text-muted-foreground',
  vacation: 'bg-accent/30 text-accent',
  empty: 'bg-muted text-foreground-muted',
}

// Cells that are not about this raider's own record get their own glyph, so a
// future raid or another team's raid never reads as a missing record.
const UPCOMING = { glyph: '·', label: 'Upcoming' }
const OTHER_TEAM = { glyph: '○', label: "Other team's raid" }

const ATTENDANCE_LOAD_ERROR = "Couldn't load attendance data. Check your connection and try again."

interface AttendanceContentProps {
  // Server-rendered heading from page.tsx — LCP target until the client
  // takes over with the same markup.
  serverHeading?: React.ReactNode
}

export default function AttendanceContent({ serverHeading }: AttendanceContentProps = {}) {
  // Personal attendance state
  const [reloadKey, setReloadKey] = useState(0)
  /** Set to read everything again behind the page, without its skeleton in between. */
  const reloadBehindPage = useRef(false)
  const [yourRaids, setYourRaids] = useState<YourRaid[]>([])
  const [bestTeamId, setBestTeamId] = useState<string | null>(null)
  const [acrossTeams, setAcrossTeams] = useState(false)
  // False when the chosen team isn't the active character's team.
  const [onSelectedTeam, setOnSelectedTeam] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { user, isOfficer, hasPermission } = useGuildContext()
  const router = useRouter()
  const [activeCharacter, setActiveCharacter] = useState<{
    id: string
    name: string
    class: { name: string; color_hex: string } | { name: string; color_hex: string }[] | null
  } | null>(null)
  const [guildId, setGuildId] = useState<string | null>(null)
  const [attendanceScore, setAttendanceScore] = useState(0)
  const [trackedRaidCount, setTrackedRaidCount] = useState<number | null>(null)
  const [roleModifier, setRoleModifier] = useState(0)
  const [memberRole, setMemberRole] = useState('')
  const [guildSettings, setGuildSettings] = useState<GuildSettingsRow | null>(null)
  const [expansionStartDate, setExpansionStartDate] = useState<string | null>(null)
  const [expansionRaidSchedule, setExpansionRaidSchedule] = useState<{
    raid_days_per_week: number
    first_raid_day: number | null
    second_raid_day: number | null
    third_raid_day: number | null
    fourth_raid_day: number | null
    fifth_raid_day: number | null
    timezone: string
  } | null>(null)

  // Guild attendance state
  const [guildRaiders, setGuildRaiders] = useState<GuildRaider[]>([])
  const [guildRaidEvents, setGuildRaidEvents] = useState<RaidEvent[]>([])
  // The weeks the loaded scores count: the selected team's own number, or the guild's.
  // In All teams, a raider on a team with its own number goes by that (GuildRaider.weeks).
  const [scoredWeeks, setScoredWeeks] = useState(4)
  const [yourWeeks, setYourWeeks] = useState(4)
  /** The first raid day that counts for anyone in the table. */
  const [windowStart, setWindowStart] = useState('')
  // GH #119: tracked raids in the window that fall outside the scored schedule.
  const [scheduleMismatch, setScheduleMismatch] = useState<{ count: number; days: number[] } | null>(null)
  const [sortBy, setSortBy] = useState<'score' | 'name'>('score')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

  const supabase = createClient()
  const { showNotification } = useNotification()
  const {
    activeTeamId, activeTeam, teams, hasTeams, setTeam, resolvedRaidDays,
    loading: teamsLoading, loadFailed: teamsFailed, retry: retryTeams,
  } = useRaidTeam()

  // Set page title
  useEffect(() => {
    document.title = 'LootList+ • Attendance'
  }, [])

  // Track page view
  useEffect(() => {
    if (guildId) trackClientEvent('attendance_page_viewed', { guild_id: guildId })
  }, [guildId])

  // Get the start of a week based on first raid day
  const getWeekStart = (dateString: string, firstRaidDay: number) => {
    const date = parseDate(dateString)
    const currentDay = date.getDay()
    const daysToSubtract = (currentDay - firstRaidDay + 7) % 7
    const weekStart = new Date(date)
    weekStart.setDate(weekStart.getDate() - daysToSubtract)
    return toDateString(weekStart)
  }

  // Calculate the most recent tracked week (the current week)
  const mostRecentTrackedWeek = useMemo(() => {
    // Use expansion's first raid day, fallback to guild settings
    const firstRaidDay = expansionRaidSchedule?.first_raid_day ?? guildSettings?.first_raid_day ?? 0
    const today = parseDate(guildToday(expansionRaidSchedule?.timezone))
    const currentDay = today.getDay()
    const daysToSubtract = (currentDay - firstRaidDay + 7) % 7
    const currentWeekStartDate = new Date(today)
    currentWeekStartDate.setDate(currentWeekStartDate.getDate() - daysToSubtract)
    return toDateString(currentWeekStartDate)
  }, [expansionRaidSchedule, guildSettings])

  // Get configured raid day numbers
  const configuredRaidDays = useMemo(() => {
    const src = expansionRaidSchedule || guildSettings
    if (!src) return []
    return [src.first_raid_day, src.second_raid_day, src.third_raid_day, src.fourth_raid_day, src.fifth_raid_day]
      .filter((d: number | null | undefined) => d !== null && d !== undefined)
      .slice(0, src.raid_days_per_week || 2)
  }, [expansionRaidSchedule, guildSettings])

  // Group raid events by week
  const raidsByWeek = useMemo((): WeekGroup[] => {
    // Use expansion's first raid day, fallback to guild settings
    const firstRaidDay = expansionRaidSchedule?.first_raid_day ?? guildSettings?.first_raid_day ?? 0
    const grouped: Record<string, RaidEvent[]> = {}

    guildRaidEvents.forEach(raid => {
      const weekStart = getWeekStart(raid.raid_date, firstRaidDay)
      if (!grouped[weekStart]) {
        grouped[weekStart] = []
      }
      grouped[weekStart].push(raid)
    })
    // Sort each week's events by (date, team_id) so columns are stable across renders
    Object.values(grouped).forEach(events => {
      events.sort((a, b) =>
        a.raid_date.localeCompare(b.raid_date) ||
        (a.raid_team_id ?? '').localeCompare(b.raid_team_id ?? '')
      )
    })

    // Generate 1 upcoming week of placeholder raid dates
    if (configuredRaidDays.length > 0) {
      const today = parseDate(guildToday(expansionRaidSchedule?.timezone))
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)

      // Scan up to 14 days ahead to find 1 full week of raid days
      const cursor = new Date(tomorrow)
      const limit = new Date(tomorrow)
      limit.setDate(limit.getDate() + 14)

      const existingDates = new Set(guildRaidEvents.map(r => r.raid_date))
      const upcomingByWeek: Record<string, RaidEvent[]> = {}
      let weeksFound = 0

      while (cursor < limit && weeksFound < 1) {
        if (configuredRaidDays.includes(cursor.getDay())) {
          const dateStr = toDateString(cursor)
          if (!existingDates.has(dateStr)) {
            const weekStart = getWeekStart(dateStr, firstRaidDay)
            if (!upcomingByWeek[weekStart]) {
              upcomingByWeek[weekStart] = []
              weeksFound++
            }
            upcomingByWeek[weekStart].push({
              id: `upcoming-${dateStr}`,
              raid_date: dateStr,
              is_skipped: false,
              notes: null,
              wcl_report_code: null,
            })
          }
        }
        cursor.setDate(cursor.getDate() + 1)
      }

      // Fill remaining raid days for the week we found
      const weekKey = Object.keys(upcomingByWeek)[0]
      if (weekKey) {
        const weekStartDate = parseDate(weekKey)
        for (let d = 0; d < 7; d++) {
          const checkDate = new Date(weekStartDate)
          checkDate.setDate(checkDate.getDate() + d)
          const checkStr = toDateString(checkDate)
          if (
            configuredRaidDays.includes(checkDate.getDay()) &&
            !existingDates.has(checkStr) &&
            checkStr > toDateString(today) &&
            !upcomingByWeek[weekKey].some(r => r.raid_date === checkStr)
          ) {
            upcomingByWeek[weekKey].push({
              id: `upcoming-${checkStr}`,
              raid_date: checkStr,
              is_skipped: false,
              notes: null,
              wcl_report_code: null,
            })
          }
        }
        upcomingByWeek[weekKey].sort((a, b) => a.raid_date.localeCompare(b.raid_date))

        // Merge upcoming placeholders into grouped, preserving existing events.
        // Object.assign would OVERWRITE a week group if an upcoming date falls in
        // the same week as an existing event (e.g., Tuesday event + Thursday placeholder
        // when first_raid_day is Tuesday — both map to the same week key).
        Object.entries(upcomingByWeek).forEach(([key, upcomingRaids]) => {
          if (grouped[key]) {
            upcomingRaids.forEach(upcoming => {
              if (!grouped[key].some(existing => existing.raid_date === upcoming.raid_date)) {
                grouped[key].push(upcoming)
              }
            })
          } else {
            grouped[key] = upcomingRaids
          }
        })
      }
    }

    if (Object.keys(grouped).length === 0) return []

    // Sort weeks descending (most recent first) and raids within each week ascending
    const todayStr = guildToday(expansionRaidSchedule?.timezone)
    // Match the engine's window so the dashboard counts and dim/bright shading
    // line up with what computeAttendance actually scores (GH #80). Previously
    // the UI used a naive `today - rollingWeeks*7` start that shifted the
    // window vs. engine, so events in the in-progress reset week rendered as
    // "current" while the engine excluded them — making a raider's visual
    // attendance count look higher than the scored one.
    const resetDay = guildSettings?.week_reset_day ?? null
    const windowEndStr = getAttendanceWindowEnd(todayStr, resetDay)
    // Out-of-window covers BOTH ends — anything before windowStart OR
    // after windowEnd (i.e. the in-progress reset week) is excluded by
    // the scoring engine. Decided raid by raid: a group starts on the first
    // raid day, not the reset day, so it can hold raids on both sides of a reset.
    const isOutsideWindow = (raid: RaidEvent) => raid.raid_date < windowStart || raid.raid_date > windowEndStr

    return Object.entries(grouped)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([weekStart, raids]) => ({
        weekStart,
        label: parseDate(weekStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        isMostRecent: weekStart === mostRecentTrackedWeek,
        isUpcoming: raids.every(r => r.raid_date > todayStr),
        isOutsideWindow: raids.every(isOutsideWindow),
        raids: raids.sort((a, b) =>
          a.raid_date.localeCompare(b.raid_date) ||
          (a.raid_team_id ?? '').localeCompare(b.raid_team_id ?? '')
        ).map(raid => ({ ...raid, isOutsideWindow: isOutsideWindow(raid) }))
      }))
  }, [guildRaidEvents, windowStart, expansionRaidSchedule, guildSettings, mostRecentTrackedWeek, configuredRaidDays])

  // Sort raiders
  const sortedRaiders = useMemo(() => {
    return [...guildRaiders].sort((a, b) => {
      if (sortBy === 'score') {
        return sortDirection === 'desc'
          ? b.attendanceScore - a.attendanceScore
          : a.attendanceScore - b.attendanceScore
      }
      return sortDirection === 'desc'
        ? b.name.localeCompare(a.name)
        : a.name.localeCompare(b.name)
    })
  }, [guildRaiders, sortBy, sortDirection])

  useEffect(() => {
    // Switching team mid-load must not let the older answer land last.
    let stale = false
    const isStale = () => stale

    const loadData = async () => {
      if (!user) return
      if (!reloadBehindPage.current) setLoading(true)
      reloadBehindPage.current = false
      setError(null)
      // Without the teams this would load every team's raids as one. It runs
      // again once they are known.
      if (teamsLoading || teamsFailed) return

      try {
        // Get active character
        const activeCharResult = await supabase
          .from('user_active_characters')
          .select('active_character_id, active_guild_id')
          .eq('user_id', user.id)
          .single()
        assertRead(activeCharResult)
        if (isStale()) return
        const activeCharData = activeCharResult.data

        if (!activeCharData?.active_character_id || !activeCharData?.active_guild_id) {
          return
        }

        // PERFORMANCE: Parallelize independent queries that only need activeCharData
        const [
          characterResult,
          settingsResult,
          guildResult,
          membershipResult
        ] = await Promise.all([
          // Query 1: Get character details
          supabase
            .from('characters')
            .select('id, name, class:wow_classes(name, color_hex)')
            .eq('id', activeCharData.active_character_id)
            .single(),

          // Query 2: Load guild settings
          supabase
            .from('guild_settings')
            .select('*')
            .eq('guild_id', activeCharData.active_guild_id)
            .single(),

          // Query 3: Get guild data for expansion
          supabase
            .from('guilds')
            .select('active_expansion_id')
            .eq('id', activeCharData.active_guild_id)
            .single(),

          // Query 4: Get character's role and join date in the guild
          supabase
            .from('character_guild_memberships')
            .select('role, joined_at')
            .eq('character_id', activeCharData.active_character_id)
            .eq('guild_id', activeCharData.active_guild_id)
            .single()
        ])

        if (isStale()) return
        assertRead(guildResult)
        assertRead(membershipResult)

        // Check critical queries for errors
        if (characterResult.error) {
          console.error('Failed to load character data:', characterResult.error)
          setError("Couldn't load your character data. Check your connection and try again.")
          return
        }

        if (settingsResult.error) {
          console.error('Failed to load guild settings:', settingsResult.error)
          setError("Couldn't load guild settings. Check your connection and try again.")
          return
        }

        const characterData = characterResult.data
        const settingsData = settingsResult.data
        const guildData = guildResult.data
        const membershipData = membershipResult.data

        if (!characterData) {
          return
        }

        setActiveCharacter(characterData)
        setGuildId(activeCharData.active_guild_id)

        if (settingsData) {
          setGuildSettings(settingsData)
        }

        // Get expansion data if guild has an active expansion
        let raidStartDate: string | null = null
        let expansionRaidDays: typeof expansionRaidSchedule = null
        if (guildData?.active_expansion_id) {
          const expansionResult = await supabase
            .from('expansions')
            .select('raid_start_date, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, timezone')
            .eq('id', guildData.active_expansion_id)
            .single()

          assertRead(expansionResult)
          if (isStale()) return
          const expansionData = expansionResult.data
          raidStartDate = expansionData?.raid_start_date || null
          setExpansionStartDate(raidStartDate)

          if (expansionData) {
            expansionRaidDays = {
              raid_days_per_week: expansionData.raid_days_per_week ?? 2,
              first_raid_day: expansionData.first_raid_day,
              second_raid_day: expansionData.second_raid_day,
              third_raid_day: expansionData.third_raid_day,
              fourth_raid_day: expansionData.fourth_raid_day,
              fifth_raid_day: expansionData.fifth_raid_day,
              timezone: expansionData.timezone ?? 'America/New_York'
            }
            setExpansionRaidSchedule(expansionRaidDays)
          }
        }

        const role = membershipData?.role || 'Member'
        setMemberRole(role)

        // Calculate role modifier using guild settings
        const modifier = getRankModifier(role, settingsData || {})
        setRoleModifier(modifier)

        // Today is the guild's date, as the bot and the addon read it, not this browser's.
        const todayStr = guildToday(expansionRaidDays?.timezone)
        const today = parseDate(todayStr)

        // The weeks to score, and the first raid day to read for them.
        // A selected team's own number of weeks comes before the guild's.
        // Counted across teams, a raider has one score, from every team's raids over
        // the guild's weeks. A selected team only picks who and which raids to show.
        const combined = settingsData?.combined_team_attendance === true
        // `teams` is empty in a guild that left Premium, which goes by the guild's weeks.
        const windowFor = (teamId: string | null) => resolveAttendanceWindow({
          guildRollingWeeks: settingsData?.rolling_attendance_weeks,
          teamRollingWeeksOverride: combined ? null : teams.find(t => t.id === teamId)?.rolling_weeks_override,
          asOfDate: todayStr,
          weekResetDay: settingsData?.week_reset_day,
        })
        const { rollingWeeks: weeks } = windowFor(activeTeamId)
        // In All teams each raider is scored over their own team's weeks, so read the longest.
        const fetchStart = (activeTeamId ? [activeTeamId] : [null, ...teams.map(t => t.id)])
          .map(id => windowFor(id).fetchStart).sort()[0]
        // Never from before the expansion started.
        const notBeforeExpansion = (date: string) => raidStartDate && raidStartDate > date ? raidStartDate : date

        // Build guild raid day settings (used for both event creation and filtering)
        const guildRaidDaySettings = {
          raid_days_per_week: expansionRaidDays?.raid_days_per_week ?? settingsData?.raid_days_per_week ?? 2,
          first_raid_day: expansionRaidDays?.first_raid_day ?? settingsData?.first_raid_day ?? null,
          second_raid_day: expansionRaidDays?.second_raid_day ?? settingsData?.second_raid_day ?? null,
          third_raid_day: expansionRaidDays?.third_raid_day ?? settingsData?.third_raid_day ?? null,
          fourth_raid_day: expansionRaidDays?.fourth_raid_day ?? settingsData?.fourth_raid_day ?? null,
          fifth_raid_day: expansionRaidDays?.fifth_raid_day ?? settingsData?.fifth_raid_day ?? null,
        }

        // Auto-create missing raid events for scheduled dates in the window.
        // This ensures events exist even if the officer hasn't visited Raid Tracking yet.
        // When a team is selected, use the team's resolved raid days (may be a subset).
        if (guildData?.active_expansion_id) {
          const raidDaysForEnsure = activeTeamId
            ? resolvedRaidDays(guildRaidDaySettings)
            : [
                guildRaidDaySettings.first_raid_day,
                guildRaidDaySettings.second_raid_day,
                guildRaidDaySettings.third_raid_day,
                guildRaidDaySettings.fourth_raid_day,
                guildRaidDaySettings.fifth_raid_day,
              ].filter((d): d is number => d !== null && d !== undefined)
                .slice(0, guildRaidDaySettings.raid_days_per_week)

          if (raidDaysForEnsure.length > 0) {
            // Goes back whole raid weeks, not to fetchStart, which can be up to 6 days
            // earlier. A raid created here is empty, so everyone would have missed it.
            const raidWeek = parseDate(getWeekStart(todayStr, guildRaidDaySettings.first_raid_day ?? 0))
            raidWeek.setDate(raidWeek.getDate() - weeks * 7)

            const scheduledDates: string[] = []
            const cursor = parseDate(notBeforeExpansion(toDateString(raidWeek)))
            const endDate = new Date(today)
            endDate.setHours(23, 59, 59, 999)
            while (cursor <= endDate) {
              const cursorDateStr = toDateString(cursor)
              if (isDateScheduled(cursorDateStr, cursor.getDay(), raidDaysForEnsure, activeTeam?.schedule_history ?? null)) {
                scheduledDates.push(cursorDateStr)
              }
              cursor.setDate(cursor.getDate() + 1)
            }
            if (scheduledDates.length > 0) {
              try {
                await fetch('/api/raid-events/ensure', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    guild_id: activeCharData.active_guild_id,
                    dates: scheduledDates,
                    expansion_id: guildData.active_expansion_id,
                    raid_team_id: activeTeamId || undefined,
                  }),
                })
              } catch {
                // Non-critical: events may already exist
              }
            }
          }
        }

        // Get raid events in the rolling window (last X completed reset weeks), and the week in progress
        // For team view: fetch team events + unassigned (for denominator)
        // Display grid still filters by team, but scoring uses team+unassigned.
        // Counted across teams, scoring needs every team's.
        let raidEventsQuery = supabase
          .from('raid_events')
          .select('id, raid_date, is_skipped, notes, wcl_report_code, raid_team_id, is_bonus')
          .eq('guild_id', activeCharData.active_guild_id)
          .gte('raid_date', notBeforeExpansion(fetchStart))
          .lte('raid_date', todayStr)
          .eq('is_skipped', false)
          .order('raid_date', { ascending: true })
        if (activeTeamId && !combined) {
          raidEventsQuery = raidEventsQuery.or(`raid_team_id.eq.${activeTeamId},raid_team_id.is.null`)
        }
        // Every team's raid days. `teams` is empty in a guild that left Premium,
        // though it keeps its teams.
        const guildTeamsQuery = supabase
          .from('raid_teams')
          .select('id, raid_days_override, schedule_history')
          .eq('guild_id', activeCharData.active_guild_id)
          .order('sort_order', { ascending: true })
        const [raidEventsResult, guildTeamsResult] = await Promise.all([raidEventsQuery, guildTeamsQuery])
        assertRead(raidEventsResult)
        assertRead(guildTeamsResult)
        const raidEventsData = raidEventsResult.data
        const guildTeams: TeamSchedule[] = guildTeamsResult.data ?? []

        // Filter to only show raid days that match the configured schedule
        // When a team is selected, use team-resolved days (may be a subset of guild days)
        const raidDays = activeTeamId
          ? resolvedRaidDays(guildRaidDaySettings)
          : [
              guildRaidDaySettings.first_raid_day,
              guildRaidDaySettings.second_raid_day,
              guildRaidDaySettings.third_raid_day,
              guildRaidDaySettings.fourth_raid_day,
              guildRaidDaySettings.fifth_raid_day,
            ].filter(day => day !== null && day !== undefined)
              .slice(0, guildRaidDaySettings.raid_days_per_week)

        // Show ALL tracked raid events that have attendance data, regardless of schedule.
        // Only filter empty events (no attendance) to match the current configured schedule.
        // This handles: schedule changes leaving orphan events, while keeping off-schedule tracked raids.
        const allRaidEvents = raidEventsData || []

        // Deduplicate by (raid_date, raid_team_id) — collapses genuine duplicates
        // (same date AND same team) while preserving legitimate cross-team raids
        // on the same date. Within a (date, team) bucket, prefer events that
        // hold attendance records.
        const allRaidIds = allRaidEvents.map((e: RaidEvent) => e.id)
        // Paginated — historical events × ~30 records each easily exceeds the
        // 1000-row PostgREST cap, which silently drops raids from the visible
        // grid because their existing-attendance flag goes missing.
        // Split so the raid ids fit in the request URL.
        const existingAttendance = (await Promise.all(chunkIds(allRaidIds).map(ids =>
          selectAllPagesOrThrow<{ raid_event_id: string }>('tracked raids', (start, end) =>
            supabase
              .from('attendance_records')
              .select('raid_event_id')
              .in('raid_event_id', ids)
              .order('id', { ascending: true })
              .range(start, end)
          )))).flat()

        const raidIdsWithAttendance = new Set(existingAttendance.map((r) => r.raid_event_id))

        const deduplicatedRaidEvents: RaidEvent[] = Array.from(
          allRaidEvents.reduce((map: Map<string, RaidEvent>, event: RaidEvent) => {
            const key = `${event.raid_date}|${event.raid_team_id ?? 'null'}`
            const existing = map.get(key)
            if (!existing) {
              map.set(key, event)
            } else if (raidIdsWithAttendance.has(event.id) && !raidIdsWithAttendance.has(existing.id)) {
              map.set(key, event)
            }
            return map
          }, new Map<string, RaidEvent>()).values()
        )

        // Raids each team held before it changed its nights. They still count.
        const oldNightRaidIds = new Map((activeTeam && !combined ? [activeTeam] : guildTeams).map(team => {
          const teamNights = {
            id: team.id,
            raidDays: resolveRaidDays(guildRaidDaySettings, team.raid_days_override),
            history: team.schedule_history,
          }
          return [team.id, new Set(findOldNightRaids(deduplicatedRaidEvents, teamNights).filter(id => raidIdsWithAttendance.has(id)))]
        }))

        // On the raid days of the view: the selected team's, or the guild's. In
        // All teams, a team's raid is also on schedule on that team's own raid days.
        const isOnSchedule = (event: RaidEvent) => {
          const eventDay = parseDate(event.raid_date).getDay()
          if ((raidDays as number[]).includes(eventDay)) return true
          const teamId = activeTeamId ?? event.raid_team_id
          if (teamId && oldNightRaidIds.get(teamId)?.has(event.id)) return true
          const team = activeTeamId ? undefined : guildTeams.find(t => t.id === teamId)
          return team !== undefined && resolveRaidDays(guildRaidDaySettings, team.raid_days_override).includes(eventDay)
        }

        // Filter out events that don't match the current raid schedule.
        // When a team is selected: only its raid days, and raids held on its old nights.
        // When "All teams": events WITH attendance always show (officer tracked an off-schedule day),
        // events WITHOUT attendance only show if they match a configured raid day.
        // Bonus events (officer-created off-schedule raids) are always kept.
        const viewRaidEvents = activeTeamId ? splitRaidsForTeam(deduplicatedRaidEvents, activeTeamId).own : deduplicatedRaidEvents
        const filteredRaidEvents = viewRaidEvents.filter(event => {
          if (event.is_bonus) return true
          if (!activeTeamId && raidIdsWithAttendance.has(event.id)) return true
          return isOnSchedule(event)
        })

        if (isStale()) return
        setGuildRaidEvents(filteredRaidEvents)
        setScoredWeeks(weeks)
        setWindowStart(fetchStart)

        // GH #119: flag tracked raids that fall outside the scored schedule.
        // Mirror the engine's own determination (isOnSchedule) over in-window
        // events that actually hold attendance, so we never warn about a raid that
        // genuinely counts (team overrides, a team's old nights) or about empty
        // off-schedule auto-events nobody recorded.
        // A team's raid is in the window for that team's weeks, and one with no team for anyone's.
        const winStart = (e: RaidEvent) => e.raid_team_id ? windowFor(e.raid_team_id).fetchStart : fetchStart
        const winEnd = getAttendanceWindowEnd(todayStr, settingsData?.week_reset_day)
        const trackedInWindow = viewRaidEvents.filter(e =>
          e.raid_date >= winStart(e) && e.raid_date <= winEnd && raidIdsWithAttendance.has(e.id) && !isOnSchedule(e)
        )
        const mismatch = detectScheduleMismatch(
          trackedInWindow as unknown as ScheduleMismatchEvent[],
          raidDays as number[],
          null, // isOnSchedule has left out the raids on old nights
        )
        setScheduleMismatch(
          mismatch.offScheduleEvents.length > 0
            ? { count: mismatch.offScheduleEvents.length, days: mismatch.unscheduledDays }
            : null
        )

        // Load guild-wide attendance data (includes score for all characters)
        // Pass filteredRaidEvents (schedule-filtered) so computeAttendance matches the overview.
        // Counted across teams, the engine keeps each team's raids to that team's raid days.
        const scoredRaidEvents = combined && activeTeamId ? deduplicatedRaidEvents : filteredRaidEvents
        await loadGuildAttendance(activeCharData.active_guild_id, scoredRaidEvents, settingsData, characterData.id, guildRaidDaySettings, guildTeams, raidDays as number[], oldNightRaidIds, raidStartDate, windowFor, todayStr, isStale)
      } catch (error) {
        if (isStale()) return
        console.error('Failed to load attendance data:', error)
        setError(ATTENDANCE_LOAD_ERROR)
      } finally {
        if (!isStale()) setLoading(false)
      }
    }

    loadData().catch((error) => {
      console.error('Unhandled error in loadData:', error)
      setError(ATTENDANCE_LOAD_ERROR)
      setLoading(false)
    })
    return () => { stale = true }
  }, [user, activeTeamId, teamsLoading, teamsFailed, reloadKey])

  const loadGuildAttendance = async (guildId: string, raidEvents: RaidEvent[], settings: GuildSettingsRow | null, activeCharacterId: string, guildRaidDays: RaidDaySettings, guildTeams: TeamSchedule[], raidDays: number[], oldNightRaidIds: ReadonlyMap<string, ReadonlySet<string>>, raidStartDate: string | null, windowFor: (teamId: string | null) => AttendanceWindow, todayStr: string, isStale: () => boolean) => {
      const raidEventIds = raidEvents.map(r => r.id)
      const combined = settings?.combined_team_attendance === true
      const raidDaysPerWeek = raidDays.length || settings?.raid_days_per_week || 2
      // A team's week never counts more raids than its raid days. The guild's
      // weekly minimum is applied by the engine, with or without a team.
      const weeklyCap = activeTeamId ? raidDaysPerWeek : undefined

      // Types for the two paginated attendance reads
      type AttendanceRow = {
        raid_event_id: string
        character_id: string | null
        signed_up: boolean
        attended: boolean
        no_call_no_show: boolean
        was_late: boolean | null
        was_benched: boolean | null
        is_excused: boolean | null
        points_override: number | null
      }
      type FillInEvent = { id: string; raid_date: string; raid_team_id: string | null }
      type FillInRow = {
        raid_event_id: string
        character_id: string | null
        attended: boolean
      }

      // Build raider list from guild memberships (all active members).
      const [membersResponse, attendanceRecords, teamMembers, allGuildAttendance, vacationWeeks] = await Promise.all([
        // Query 1: Fetch guild members via API (uses service role to see all members)
        fetch(`/api/guild-members?guild_id=${guildId}`).then(r => r.ok ? r.json() : null),

        // Query 2: Attendance records for team events. Paginated — N raiders ×
        // M raid events easily breaks the 1000-row PostgREST cap (40×28 = 1,120
        // for a 4-week window). Truncation silently corrupts every score on
        // the page.
        // Split so the raid ids fit in the request URL.
        Promise.all(chunkIds(raidEventIds).map(ids =>
          selectAllPagesOrThrow<AttendanceRow>('attendance records', (start, end) =>
            supabase
              .from('attendance_records')
              .select('raid_event_id, character_id, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused, points_override')
              .in('raid_event_id', ids)
              .order('id', { ascending: true })
              .range(start, end)
          ))).then(pages => pages.flat()),

        // Query 3: Fetch ALL team memberships for the guild. When a team is
        // selected, this drives roster filtering. When no team is selected
        // (guild view), it's still needed so each raider's score is computed
        // against their own team's events (team-aware engine).
        selectAllPagesOrThrow<{ character_id: string; raid_team_id: string }>('raid team members', (start, end) =>
          supabase
            .from('raid_team_members')
            .select('character_id, raid_team_id')
            .eq('guild_id', guildId)
            .order('id', { ascending: true })
            .range(start, end)
        ),

        // Query 4: If team selected, also get ALL guild attendance (for
        // fill-in credit detection). Paginated — this read has no character
        // or event filter and on an active guild crosses 1000 rows within
        // weeks, silently breaking fill-in credit at scale. Counted across
        // teams, Query 2 already holds every team's.
        activeTeamId && !combined
          ? selectAllPagesOrThrow<FillInRow>('fill-in attendance', (start, end) =>
              supabase
                .from('attendance_records')
                .select('raid_event_id, character_id, attended')
                .eq('attended', true)
                .order('id', { ascending: true })
                .range(start, end)
            )
          : Promise.resolve(null as FillInRow[] | null),

        // Query 5: The weeks raiders take off
        readVacationWeeks(supabase, guildId, settings),
      ])

      // Map character → the teams to score them on. Drives both roster filtering
      // (when a team is selected) and per-raider team-aware scoring (always).
      const selectedTeamMembers = teamMembers.filter(m => m.raid_team_id === activeTeamId)
      const teamIdsByCharacterId = teamIdsByCharacter(activeTeamId && !combined ? selectedTeamMembers : teamMembers)
      const teamCharacterIds: Set<string> | null = activeTeamId ? new Set(selectedTeamMembers.map(m => m.character_id)) : null

      const allAttendance = attendanceRecords

      if (!membersResponse?.members) throw new Error('guild members read failed')
      if (isStale()) return

      const busiestTeamRaidDays = countBusiestTeamRaidDays(guildRaidDays, guildTeams)
      const teamRaidDays = (teamId: string | null) => teamId
        ? countTeamRaidDays(guildRaidDays, guildTeams.find(t => t.id === teamId)?.raid_days_override)
        : busiestTeamRaidDays
      // In All teams, a raider on a team goes by that team's raid days. With a
      // team selected, raidEvents already holds only the raids on its days.
      const raidDaysOf = (teamId: string | null) => {
        if (!teamId) return raidDays
        const team = activeTeamId && !combined ? undefined : guildTeams.find(t => t.id === teamId)
        return team ? resolveRaidDays(guildRaidDays, team.raid_days_override) : []
      }

      // The personal numbers below are only set when they can be worked out, so
      // start from none instead of the previously chosen team's.
      setAttendanceScore(0)
      setTrackedRaidCount(null)
      setYourRaids([])
      setBestTeamId(null)
      setAcrossTeams(false)
      setYourWeeks(windowFor(teamIdsByCharacterId.get(activeCharacterId)?.[0] ?? activeTeamId).rollingWeeks)
      setOnSelectedTeam(!teamCharacterIds || !activeCharacterId || teamCharacterIds.has(activeCharacterId))

      if (membersResponse.members.length === 0 || raidEvents.length === 0) {
        setGuildRaiders([])
        return
      }

      // Build role, join date, and character lookups from guild members
      const roleByCharacterId: Record<string, string> = {}
      const joinDateByCharacterId: Record<string, string> = {}
      // Flatten all guild member characters into the raider list
      const activeRaiders: Array<{ character_id: string; character: { id: string; name: string; user_id: string; class: { name: string; color_hex: string } | null } }> = []
      for (const member of membersResponse.members) {
        for (const char of member.characters || []) {
          roleByCharacterId[char.id] = member.role || 'Member'
          if (member.joined_at) joinDateByCharacterId[char.id] = member.joined_at
          activeRaiders.push({
            character_id: char.id,
            character: {
              id: char.id,
              name: char.name,
              user_id: member.user_id,
              class: char.class || null
            }
          })
        }
      }

      // Filter roster to team members when a team is selected
      const filteredRaiders = teamCharacterIds
        ? activeRaiders.filter(r => teamCharacterIds.has(r.character_id))
        : activeRaiders

      // Build attendance map: characterId -> raidEventId -> status
      const attendanceByCharacter: Record<string, Map<string, AttendanceStatus>> = {}
      allAttendance.forEach((record) => {
        if (!record.character_id) return
        if (!attendanceByCharacter[record.character_id]) {
          attendanceByCharacter[record.character_id] = new Map()
        }
        attendanceByCharacter[record.character_id].set(record.raid_event_id, {
          signed_up: record.signed_up,
          attended: record.attended,
          no_call_no_show: record.no_call_no_show,
          was_late: record.was_late ?? undefined,
          was_benched: record.was_benched ?? undefined,
          is_excused: record.is_excused ?? undefined,
          points_override: record.points_override,
        })
      })

      // Build fill-in data: attendance records on events NOT in the team event set
      // This enables cross-team fill-in credit
      const fillInEventMap = new Map<string, FillInEvent>()
      const fillInRecordsByCharacter: Record<string, { raid_event_id: string; attended: boolean }[]> = {}
      if (activeTeamId && allGuildAttendance) {
        // Find all raid_event_ids that are NOT in the team events
        const teamEventIdSet = new Set(raidEventIds)
        const otherEventIds = new Set<string>()
        for (const rec of allGuildAttendance) {
          if (rec.attended && rec.character_id && !teamEventIdSet.has(rec.raid_event_id)) {
            otherEventIds.add(rec.raid_event_id)
            if (!fillInRecordsByCharacter[rec.character_id]) fillInRecordsByCharacter[rec.character_id] = []
            fillInRecordsByCharacter[rec.character_id].push({ raid_event_id: rec.raid_event_id, attended: true })
          }
        }
        // Fetch event dates for the fill-in events
        if (otherEventIds.size > 0) {
          const fillInResults = await Promise.all(chunkIds([...otherEventIds]).map(ids =>
            supabase
              .from('raid_events')
              .select('id, raid_date, raid_team_id')
              .in('id', ids)
              .eq('is_skipped', false)
          ))
          for (const result of fillInResults) {
            assertRead(result)
            for (const e of result.data || []) fillInEventMap.set(e.id, e)
          }
        }
      }

      // Calculate attendance score for each raider using the engine
      const newMemberMode = (settings?.new_member_mode || 'raw') as 'raw' | 'fair' | 'minimum_gate'

      // One raider's score, over their own team's weeks, and the raids they are
      // expected at. In All teams, a raider on several teams has their best team's
      // score. A guild that counts attendance across teams has one score for them
      // in every view.
      const scoreRaider = (characterId: string) => {
        const raiderTeamIds = teamIdsByCharacterId.get(characterId) ?? []
        const raiderTeamId = raiderTeamIds[0] ?? null
        const records = Array.from(attendanceByCharacter[characterId] ?? []).map(([raidId, status]) => ({
          raid_event_id: raidId,
          signed_up: status.signed_up,
          attended: status.attended,
          no_call_no_show: status.no_call_no_show,
          was_late: status.was_late,
          was_benched: status.was_benched,
          is_excused: status.is_excused,
          points_override: status.points_override,
        }))
        const joinedAt = joinDateByCharacterId[characterId]
        const input = {
          records,
          raidEvents,
          // The same window this page read the raids for (see resolveAttendanceWindow).
          config: { ...(settings || {}), rolling_attendance_weeks: windowFor(raiderTeamId).rollingWeeks },
          memberJoinedAt: joinedAt ? toDateString(new Date(joinedAt)) : undefined,
          newMemberMode,
          asOfDate: todayStr,
          raidStartDate: raidStartDate || undefined,
          weekResetDay: (settings as { week_reset_day?: number | null } | null)?.week_reset_day ?? undefined,
          vacationWeeks: vacationWeeks.get(characterId),
        }
        const owedTo = (teamId: string | null) =>
          raidsOwed(raidEvents, records, teamId, raidDaysOf(teamId), teamId ? oldNightRaidIds.get(teamId) : undefined)

        const raiderTeams = guildTeams.filter(t => raiderTeamIds.includes(t.id))
        if (raiderTeams.length > (combined ? 0 : 1)) {
          const schedules = raiderTeams.map(t => ({
            ...resolveTeamSchedule(guildRaidDays, t), oldNightRaidIds: oldNightRaidIds.get(t.id), rollingWeeks: windowFor(t.id).rollingWeeks,
          }))
          const owedRaids = raiderTeams.flatMap(t => owedTo(t.id))
          if (combined) {
            return { result: computeCombinedAttendance(input, schedules), owedRaids, bestTeamId: null, acrossTeams: raiderTeams.length > 1, fillIns: [], window: windowFor(null) }
          }
          const result = computeBestTeamAttendance(input, schedules)
          return { result, owedRaids, bestTeamId: result.teamId, acrossTeams: false, fillIns: [], window: windowFor(result.teamId) }
        }

        const owedRaids = owedTo(raiderTeamId)
        const fillInRecords = fillInRecordsByCharacter[characterId] || []
        const fillInEvents = fillInRecords.map(r => fillInEventMap.get(r.raid_event_id)).filter((e): e is FillInEvent => Boolean(e))
        const result = computeAttendance({
          ...input,
          raidEvents: raiderTeamId ? raidEvents : owedRaids,
          raidDays: raiderTeamId ? raidDaysOf(raiderTeamId) : [], // owedRaids are already filtered
          fillInEvents: fillInEvents.length > 0 ? fillInEvents : undefined,
          fillInRecords: fillInRecords.length > 0 ? fillInRecords : undefined,
          weeklyAttendanceCap: weeklyCap,
          raiderTeamId,
          teamRaidDays: teamRaidDays(raiderTeamId),
          oldNightRaidIds: raiderTeamId ? oldNightRaidIds.get(raiderTeamId) : undefined,
        })
        return { result, owedRaids, bestTeamId: null, acrossTeams: false, fillIns: fillInEvents.filter(e => result.fillInEventIds?.includes(e.id)), window: windowFor(raiderTeamId) }
      }

      const raiders: GuildRaider[] = filteredRaiders.map((s) => {
        const char = s.character
        const { result, owedRaids, bestTeamId, acrossTeams, fillIns, window } = scoreRaider(s.character_id)

        return {
          id: s.character_id,
          name: char.name,
          role: roleByCharacterId[s.character_id] || 'Member',
          className: char.class?.name || 'Unknown',
          classColor: char.class?.color_hex || '#ffffff',
          attendanceScore: result.score,
          raidsInWindow: result.raidsInWindow,
          countedEventIds: [...(result.countedEventIds ?? []), ...(result.fillInEventIds ?? [])],
          coveredEventIds: result.coveredEventIds ?? [],
          fillIns,
          bestTeamId,
          acrossTeams,
          attendance: attendanceByCharacter[s.character_id] || new Map(),
          owedEventIds: new Set(owedRaids.map(r => r.id)),
          vacationWeeks: vacationWeeks.get(s.character_id),
          weeks: window.rollingWeeks,
          countsFrom: window.fetchStart,
        }
      })

      if (isStale()) return
      setGuildRaiders(raiders)

      // Set personal attendance score from guild computation.
      // This avoids a separate client-side query that can fail silently due to RLS.
      if (activeCharacterId) {
        const myRaider = raiders.find(r => r.id === activeCharacterId)
        if (myRaider) {
          setAttendanceScore(myRaider.attendanceScore)
          setTrackedRaidCount(myRaider.raidsInWindow)
          setBestTeamId(myRaider.bestTeamId)
          setAcrossTeams(myRaider.acrossTeams)
          setYourWeeks(myRaider.weeks)
          // With a team selected, the raids they made with another team are not in the grid.
          const madeElsewhere = myRaider.fillIns.map(raid => [raid.id, { signed_up: false, attended: true, no_call_no_show: false }] as const)
          setYourRaids(describeYourRaids({
            // Raids only another team still counts are left out.
            raids: [...raidEvents.filter(raid => raid.raid_date >= myRaider.countsFrom), ...myRaider.fillIns],
            attendance: new Map([...myRaider.attendance, ...madeElsewhere]),
            countedEventIds: myRaider.countedEventIds,
            coveredEventIds: myRaider.coveredEventIds,
            owedEventIds: myRaider.owedEventIds,
            vacationWeeks: myRaider.vacationWeeks,
            today: todayStr,
            rollingWeeks: myRaider.weeks,
            weekResetDay: settings?.week_reset_day,
          }))
        } else if (!teamCharacterIds && attendanceByCharacter[activeCharacterId]) {
          // Active character not in guild member list (e.g. left guild) but may
          // have attendance records.
          const { result } = scoreRaider(activeCharacterId)
          setAttendanceScore(result.score)
          setTrackedRaidCount(result.raidsInWindow)
        }
      }
  }

  const formatShortDate = (dateString: string): string => {
    const date = parseDate(dateString)
    const dayLetter = ['Su', 'M', 'T', 'W', 'Th', 'F', 'Sa'][date.getDay()]
    return `${dayLetter} ${date.getMonth() + 1}/${date.getDate()}`
  }

  const toggleSort = (column: 'score' | 'name') => {
    if (sortBy === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortDirection(column === 'score' ? 'desc' : 'asc')
    }
    trackClientEvent('attendance_tab_changed', { tab_name: column })
  }

  const todayStr = guildToday(expansionRaidSchedule?.timezone)
  const bestTeam = teams.find(t => t.id === bestTeamId)
  // The teams with their own number of weeks, which All teams scores their raiders by.
  const teamWeeks = activeTeamId || guildSettings?.combined_team_attendance ? []
    : teams.map(t => ({ name: t.name, weeks: resolveRollingWeeks(scoredWeeks, t.rolling_weeks_override) })).filter(t => t.weeks !== scoredWeeks)

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 font-poppins">
      {/* Header - Always visible */}
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
        {serverHeading ?? (
          <div>
            <Heading level={1} emblem="bell">Attendance</Heading>
            <p className="text-muted-foreground mt-1 text-base">Who raided, and how much attendance credit they have</p>
          </div>
        )}
        {hasTeams && (
          <TeamSelector
            teams={teams}
            activeTeamId={activeTeamId}
            onTeamChange={setTeam}
            className="w-40"
          />
        )}
      </div>

      {/* GH #119: schedule-mismatch warning. Officer-only — raiders can't change
          the schedule, so there's nothing for them to act on. */}
      {isOfficer && scheduleMismatch && (
        <div className="bg-warning/10 border border-warning/30 rounded-xl px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="text-sm mt-0.5">⚠️</span>
              <div>
                <p className="text-sm font-semibold text-warning">
                  {scheduleMismatch.count} tracked {scheduleMismatch.count === 1 ? 'raid' : 'raids'} fall outside your raid schedule
                </p>
                <p className="text-sm text-foreground-secondary text-pretty">
                  {scheduleMismatch.count === 1 ? 'A raid' : 'Raids'} in the current window {scheduleMismatch.count === 1 ? 'lands' : 'land'} on {formatDayList(scheduleMismatch.days)}, which {scheduleMismatch.days.length === 1 ? "isn't" : "aren't"} in your schedule, so {scheduleMismatch.count === 1 ? "it doesn't" : "they don't"} count toward attendance or Loot Score. Add {scheduleMismatch.days.length === 1 ? 'that day' : 'those days'} to your raid schedule, or move the {scheduleMismatch.count === 1 ? 'raid' : 'raids'} to a scheduled day.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => router.push('/guild-settings')}
              className="shrink-0"
            >
              Update raid schedule
            </Button>
          </div>
        </div>
      )}

      {/* The body of AttendancePageSkeleton, so loading.tsx hands over without a swap */}
      {teamsFailed ? (
        <ErrorState message={ATTENDANCE_LOAD_ERROR} onRetry={retryTeams} size="lg" variant="card" />
      ) : loading ? (
        <AttendanceContentSkeleton label="Loading attendance" />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey(n => n + 1)}
          size="lg"
          variant="card"
        />
      ) : (
        <>
          {/* Personal Summary Cards */}
          {activeCharacter && !onSelectedTeam && (
            // Proposed copy; owner sign-off is pending.
            <p className="text-14 text-muted-foreground">
              {activeCharacter.name} isn&apos;t on {activeTeam?.name ?? 'this team'}, so there is no attendance to show for you here.
            </p>
          )}
          {activeCharacter && onSelectedTeam && (
        <>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-14 font-medium" style={{ color: classTextColor((activeCharacter.class as { color_hex?: string } | null)?.color_hex) }}>
              {activeCharacter.name}
            </span>
            <span className="text-foreground-muted text-13">
              • Your attendance{bestTeam && ` with ${bestTeam.name}, your best team`}{acrossTeams && ' across all your teams'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            <Card className="p-3 sm:p-6">
              <p className="text-muted-foreground text-xs sm:text-sm mb-1 inline-flex items-center gap-1">
                <span className="hidden sm:inline">Attendance credit (previous {yourWeeks} weeks)</span>
                <span className="sm:hidden">Credit</span>
                <InfoTooltip content="Points earned from attending raids within the rolling window. Added directly to your Loot Score." iconSize={12} />
              </p>
              <p className={`text-28 sm:text-42 font-bold leading-none tabular-nums ${
                attendanceScore >= (guildSettings?.max_attendance_bonus || 8) * 0.75 ? 'text-success' :
                attendanceScore >= (guildSettings?.max_attendance_bonus || 8) * 0.5 ? 'text-warning' :
                'text-destructive'
              }`}>
                {attendanceScore.toFixed(guildSettings?.decimal_places || 2)} <span className="block sm:inline mt-1 sm:mt-0 text-14 sm:text-18 text-muted-foreground">/ {(guildSettings?.max_attendance_bonus || 8).toFixed(guildSettings?.decimal_places || 2)}</span>
              </p>
            </Card>

            <Card className="p-3 sm:p-6">
              <p className="text-muted-foreground text-xs sm:text-sm mb-1 inline-flex items-center gap-1">Role modifier <InfoTooltip content="Guild-configured modifier based on your role. Most members have 0." iconSize={12} /></p>
              <p className={`text-28 sm:text-42 font-bold leading-none ${roleModifier < 0 ? 'text-destructive' : roleModifier > 0 ? 'text-success' : 'text-foreground'}`}>
                {roleModifier >= 0 ? '+' : ''}{roleModifier}
              </p>
              <p className="text-muted-foreground text-xs sm:text-sm mt-2">{memberRole}</p>
            </Card>

            <Card className="p-3 sm:p-6">
              <p className="text-muted-foreground text-xs sm:text-sm mb-1 inline-flex items-center gap-1">Tracked raids <InfoTooltip content="Total raids logged within the rolling attendance window. Your attendance rate is based on how many of these you attended." iconSize={12} /></p>
              <p className="text-28 sm:text-42 font-bold text-foreground leading-none">
                {trackedRaidCount ?? 0}
              </p>
              <p className="text-muted-foreground text-xs sm:text-sm mt-2"><span className="hidden sm:inline">Last {yourWeeks} reset weeks</span><span className="sm:hidden">{yourWeeks}wk window</span></p>
            </Card>
          </div>
          <YourRaids raids={yourRaids} teams={teams} />
        </>
      )}

      {guildId && guildSettings?.vacation_weeks_enabled && (
        <VacationWeeksCard
          key={guildId}
          guildId={guildId}
          characterId={activeCharacter?.id ?? null}
          canManage={hasPermission('manage_attendance')}
          onChange={() => {
            reloadBehindPage.current = true
            setReloadKey(n => n + 1)
          }}
        />
      )}

      {/* Guild attendance Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-foreground font-semibold">Guild attendance</h2>
            <p className="text-foreground-muted text-12 mt-0.5">
              {/* Proposed copy for teams with their own weeks; owner sign-off is pending. */}
              Last {scoredWeeks} reset weeks{teamWeeks.length > 0 && ` (${teamWeeks.map(t => `${t.name}: ${t.weeks}`).join(', ')})`}{hasTeams && guildSettings?.combined_team_attendance && '. Credit counts the raids of every team a raider is on.'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-12 text-foreground-muted">Sort:</span>
            <Button
              variant={sortBy === 'score' ? 'selected' : 'ghost'}
              size="sm"
              onClick={() => toggleSort('score')}
              aria-pressed={sortBy === 'score'}
              className="text-12"
            >
              Credit
              {sortBy === 'score' && (sortDirection === 'desc' ? <HugeiconsIcon icon={ArrowDown01Icon} size={12} /> : <HugeiconsIcon icon={ArrowUp01Icon} size={12} />)}
            </Button>
            <Button
              variant={sortBy === 'name' ? 'selected' : 'ghost'}
              size="sm"
              onClick={() => toggleSort('name')}
              aria-pressed={sortBy === 'name'}
              className="text-12"
            >
              Name
              {sortBy === 'name' && (sortDirection === 'desc' ? <HugeiconsIcon icon={ArrowDown01Icon} size={12} /> : <HugeiconsIcon icon={ArrowUp01Icon} size={12} />)}
            </Button>
          </div>
        </div>

        {guildRaidEvents.length === 0 ? (
          <div className="p-8 text-center">
            <HugeiconsIcon icon={Calendar01Icon} size={48} className="text-foreground-muted mx-auto mb-3" />
            <p className="text-foreground-muted">No raid events in the attendance window. Your score updates after first pull.</p>
          </div>
        ) : guildRaiders.length === 0 ? (
          <div className="p-8 text-center">
            <HugeiconsIcon icon={Calendar01Icon} size={48} className="text-foreground-muted mx-auto mb-3" />
            <p className="text-foreground-muted">No raiders with loot lists</p>
            <p className="text-foreground-muted text-sm mt-1">Raiders show up here once they submit a loot list</p>
          </div>
        ) : (
          <div
            role="region"
            aria-label="Attendance by raid"
            tabIndex={0}
            className="overflow-x-auto max-h-[calc(100vh-356px)] sm:max-h-[calc(100vh-300px)] overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <table className="w-full min-w-max">
              {/* Header row with week groupings */}
              <thead className="sticky top-0 z-20">
                <tr className="bg-background-subtle">
                  <th className="sticky left-0 z-20 bg-background-subtle px-2 sm:px-3 py-2 text-left text-11 font-medium text-foreground-muted w-[96px] min-w-[96px] max-w-[96px] sm:w-[140px] sm:min-w-[140px] sm:max-w-[140px]">
                    Character
                  </th>
                  <th className="sticky sm:left-[140px] z-20 bg-background-subtle px-2 py-2 text-left text-11 font-medium text-foreground-muted w-[96px] min-w-[96px] max-w-[96px] hidden sm:table-cell">
                    Role
                  </th>
                  <th className="sticky left-[96px] sm:left-[236px] z-20 bg-background-subtle px-2 py-2 text-center text-11 font-medium text-foreground-muted min-w-[48px] sm:min-w-[56px]">
                    Credit
                  </th>
                  {/* Week grouping headers */}
                  {raidsByWeek.map(week => (
                    <th
                      key={week.weekStart}
                      colSpan={week.raids.length}
                      className={`px-2 py-2 text-center text-11 font-medium border-l border-border ${
                        week.isOutsideWindow
                          ? 'bg-muted/50 text-muted-foreground/50'
                          : week.isUpcoming
                            ? 'bg-muted text-muted-foreground'
                            : week.isMostRecent
                              ? 'bg-success/10 text-success'
                              : 'bg-accent/10 text-accent'
                      }`}
                    >
                      Week of {week.label}
                    </th>
                  ))}
                </tr>
                {/* Sub-header for individual dates */}
                <tr className="bg-background-subtle">
                  <th className="sticky left-0 z-20 bg-background-subtle px-2 sm:px-3 py-1.5" />
                  <th className="sticky sm:left-[140px] z-20 bg-background-subtle px-2 py-1.5 hidden sm:table-cell" />
                  <th className="sticky left-[96px] sm:left-[236px] z-20 bg-background-subtle px-2 py-1.5" />
                  {raidsByWeek.flatMap(week =>
                    week.raids.map(raid => (
                      <th
                        key={raid.id}
                        className={`px-2 py-1.5 text-center text-11 font-normal min-w-[50px] border-l border-border ${
                          raid.isOutsideWindow
                            ? 'bg-muted/30 text-muted-foreground/30'
                            : week.isUpcoming
                              ? 'bg-muted/50 text-muted-foreground/50'
                              : week.isMostRecent
                                ? 'bg-success/5 text-success'
                                : 'bg-accent/5 text-accent/50'
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5 justify-center">
                          {!activeTeamId && raid.raid_team_id && (() => {
                            const t = teams.find(tm => tm.id === raid.raid_team_id)
                            return t ? <span role="img" aria-label={t.name} className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.color_hex }} title={t.name} /> : null
                          })()}
                          {raid.wcl_report_code ? (
                            <a
                              href={getWclReportUrl(raid.wcl_report_code, guildSettings?.wcl_guild_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline text-brand-wcl"
                              title="View WCL report"
                            >
                              {formatShortDate(raid.raid_date)}
                            </a>
                          ) : (
                            formatShortDate(raid.raid_date)
                          )}
                        </span>
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedRaiders.map(raider => (
                  <tr key={raider.id} className="hover:bg-muted transition-colors">
                    <th scope="row" className="sticky left-0 z-10 bg-background-elevated px-2 sm:px-3 py-2.5 text-left font-normal truncate max-w-[96px] sm:max-w-[140px]" title={raider.name}>
                      <span className="font-medium text-12 sm:text-13" style={{ color: classTextColor(raider.classColor) }}>
                        {raider.name}
                      </span>
                    </th>
                    <td className="sticky sm:left-[140px] z-10 bg-background-elevated px-2 py-2.5 text-11 sm:text-12 text-muted-foreground truncate max-w-[96px] hidden sm:table-cell" title={raider.role}>
                      {raider.role}
                    </td>
                    <td className="sticky left-[96px] sm:left-[236px] z-10 bg-background-elevated px-2 py-2.5 text-center">
                      <span className={`font-semibold text-13 tabular-nums ${
                        raider.attendanceScore >= (guildSettings?.max_attendance_bonus || 8) * 0.75 ? 'text-success' :
                        raider.attendanceScore >= (guildSettings?.max_attendance_bonus || 8) * 0.5 ? 'text-warning' :
                        'text-destructive'
                      }`}>
                        {raider.attendanceScore.toFixed(guildSettings?.decimal_places || 2)}
                      </span>
                    </td>
                    {raidsByWeek.flatMap(week =>
                      week.raids.map(raid => {
                        const weekOff = isInVacationWeek(raid.raid_date, raider.vacationWeeks)
                        if (raid.raid_date > todayStr) {
                          const upcoming = weekOff ? { glyph: RAID_STATES.vacation.glyph, label: `${RAID_STATES.vacation.label}, upcoming` } : UPCOMING
                          return (
                            <td
                              key={raid.id}
                              className="px-2 py-2.5 text-center border-l border-border bg-muted/30"
                            >
                              <span role="img" aria-label={upcoming.label} title={upcoming.label} className="inline-flex items-center justify-center w-6 h-6 rounded text-11 font-medium text-muted-foreground">
                                {upcoming.glyph}
                              </span>
                            </td>
                          )
                        }
                        const status = raider.attendance.get(raid.id)
                        const notOwed = !raider.owedEventIds.has(raid.id) && getRaidState(status) === 'empty'
                        const state = getRaidState(status, weekOff && !notOwed)
                        const cell = notOwed ? OTHER_TEAM : RAID_STATES[state]
                        const isOutsideWindow = raid.isOutsideWindow || raid.raid_date < raider.countsFrom
                        const cellLabel = isOutsideWindow ? `${cell.label}, outside the scoring window` : cell.label
                        return (
                          <td
                            key={raid.id}
                            className={`px-2 py-2.5 text-center border-l border-border ${
                              isOutsideWindow
                                ? 'bg-muted/20'
                                : notOwed ? 'bg-muted/10'
                                : week.isMostRecent ? 'bg-success/5' : 'bg-accent/5'
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded text-11 font-medium ${
                                isOutsideWindow ? 'opacity-50 ' + cellStyle[state]
                                  : notOwed ? 'opacity-50 ' + cellStyle[state]
                                  : cellStyle[state]
                              }`}
                              role="img"
                              aria-label={cellLabel}
                              title={cellLabel}
                            >
                              {cell.glyph}
                            </span>
                          </td>
                        )
                      })
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-12">
            <span className="text-foreground-muted">Legend:</span>
            {(Object.entries(RAID_STATES) as [RaidState, { glyph: string; label: string }][]).filter(([state]) => state !== 'vacation' || guildSettings?.vacation_weeks_enabled).map(([state, { glyph, label }]) => (
              <div key={state} className="flex items-center gap-1.5">
                <span aria-hidden className={`inline-flex items-center justify-center w-5 h-5 rounded text-11 font-medium ${cellStyle[state]}`}>{glyph}</span>
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
            {[UPCOMING, ...(hasTeams ? [OTHER_TEAM] : [])].map(({ glyph, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <span aria-hidden className="inline-flex items-center justify-center w-5 h-5 rounded bg-muted/30 text-muted-foreground text-11 font-medium">{glyph}</span>
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
            <span className="text-muted-foreground">Faded raids don&apos;t count toward credit.</span>
          </div>

          {/* Color coding explanation */}
          <div className="flex flex-wrap items-center gap-4 text-12 text-foreground-muted">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-success/10 border border-success/30" />
              <span>Current week</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-accent/10 border border-accent/20" />
              <span>Previous tracked weeks</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-muted border border-border" />
              <span>Upcoming</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
