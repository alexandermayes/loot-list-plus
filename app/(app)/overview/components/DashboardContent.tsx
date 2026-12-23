'use client'

import { createClient } from '@/utils/supabase/client'
import { useState, useEffect, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import WelcomeScreen from '@/app/components/WelcomeScreen'
import { HugeiconsIcon } from '@hugeicons/react'
import { UserIcon, CheckmarkCircle01Icon, AlertCircleIcon, Award01Icon, Cancel01Icon, Add01Icon, Calendar03Icon, Shield01Icon, AnalyticsUpIcon } from '@hugeicons/core-free-icons'
import { Card } from '@/components/ui/card'
import { NoRaidsEmptyState } from '@/app/components/NoRaidsEmptyState'
import { getGuildGame, hidesRaidDependentCards, type RaidTierStatus } from '@/domain/expansion/game'

// Lazy load modals to reduce initial bundle size
// No server render: the dialog only ever opens in the browser, and the early-load
// hint Next.js writes for it names a file the build never creates (a 404 per visit).
const CreateCharacterModal = dynamic(() => import('@/app/components/CreateCharacterModal').then(mod => ({ default: mod.CreateCharacterModal })), {
  loading: () => null,
  ssr: false,
})
const OnboardingModal = dynamic(() => import('@/app/components/OnboardingModal'), {
  loading: () => null
})
const AwardMoment = dynamic(() => import('./AwardMoment'), {
  loading: () => null
})
const GuardianConversionModal = dynamic(() => import('@/app/components/GuardianConversionModal'), {
  loading: () => null
})
const GuardianConversionBanner = dynamic(() => import('@/app/components/GuardianConversionBanner'), {
  loading: () => null
})
import { formatMoment, parseDate, parseDay, toDateString } from '@/utils/date'
import { usePendingSubmissionCount } from '@/app/hooks/usePendingSubmissionCount'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { onboardingListMode } from '@/lib/onboarding'
import { DashboardDataSkeleton, SkeletonText } from '@/components/ui/skeletons'
import { StatusBadge, type SubmissionStatus } from '@/components/ui/status-badge'
import { getRaidIcon } from '@/utils/raidIcons'
import { Heading } from '@/components/ui/typography'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { InfoTooltip } from '@/components/ui/info-tooltip'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useResubmitCount } from '@/app/hooks/useResubmitCount'
import ItemLink from '@/app/components/ItemLink'
import { computeScore, computeAttendance, computeBestTeamAttendance, guildToday, filterByRaidDay, resolveOwnedEvents, getRoleModifierWithLabel, calculateBadLuckBonus, resolveAttendanceWindow, splitRaidsForTeam, type ItemPriority, type AttendanceResult, type RaiderTeamSchedule, type ScoreExplanation, type ScoreInput } from '@/domain/scoring'
import type { RaidEvent } from '@/domain/types'
import { calculateDonationsBatch } from '@/lib/donations/batch'
import { getSpecRoles, getRoleDisplayName, type Role } from '@/domain/loot/spec-role-mapping'
import { refreshWowheadTooltips } from '@/lib/wowhead'
import { useNotification } from '@/app/contexts/NotificationContext'
import { trackClientEvent, usePagePerf } from '@/utils/analytics/client'
import { SetupGuide } from './SetupGuide'
import { SetYourFiveCard, discoveryListStatus, shouldShowSetYourFiveCard } from './SetYourFiveCard'
import { buildOverviewScoreExplanation, topPickRank } from './overview-score'
import { pickLowCompetitionItems } from './low-competition'
import { countWonListItems } from './won-count'
import { ScoreSplit } from '@/app/components/ScoreSplit'
import { hasFeature } from '@/domain/guild/feature-flags'
import type { RaidTeam, TeamSchedule } from '@/domain/raid-team/types'
import type { Tables } from '@/lib/database.types'
import { countBusiestTeamRaidDays, resolveRaidDays, resolveTeamSchedule } from '@/domain/raid-team/settings'
import { findOldNightRaids } from '@/domain/raid-team/old-nights'
import { readMarkedRaidIds, readTeamSchedules } from '@/lib/attendance/marked-raids'
import { paginatedSelect, selectAllPagesOrThrow } from '@/utils/supabase/paginate'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'
import { isActiveCompetitor, buildItemCompetition } from '@/domain/loot/item-competition'
import { itemIdentityKey, wowheadIdForDisplay } from '@/domain/loot/item-identity'
import { heldPhases, resolveRankingsHold } from '@/domain/loot/rankings-hold'
import { bestScoringRow, buildTierContext, toNeedLines } from '@/lib/loot/need-lines'
import { classTextColor } from '@/lib/class-text-color'
import { getRaidState, RAID_STATES, type RaidState } from '@/app/(app)/attendance/components/your-raids'
import { daysUntilRaid, raidNightLine, todayInTimezone } from './raid-night'
import { ListRankLine } from './ListRankLine'

// Get next N raid dates from configured raid days
function getNextRaidDates(raidDays: number[], timezone: string, count = 2): Date[] {
  const dates: Date[] = []

  // Determine "today" in the guild's timezone so we pick the correct day-of-week
  const todayInTz = todayInTimezone(timezone)

  for (let i = 0; i < 14 && dates.length < count; i++) {
    const candidate = new Date(todayInTz)
    candidate.setDate(todayInTz.getDate() + i)
    if (raidDays.includes(candidate.getDay())) {
      dates.push(candidate)
    }
  }
  return dates
}

// Get ISO week key for grouping dates by week (e.g. "2026-07")
function getISOWeekKey(date: Date): string {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const yearStart = new Date(d.getFullYear(), 0, 4)
  const weekNum = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${d.getFullYear()}-${String(weekNum).padStart(2, '0')}`
}

// Get WoWhead class icon URL
function getClassIconUrl(className: string | undefined): string {
  if (!className) return ''
  const classNameLower = className.toLowerCase().replace(' ', '')
  return `https://wow.zamimg.com/images/wow/icons/large/classicon_${classNameLower}.jpg`
}

// Greeting tuples: [prefix, suffix]
type Greeting = readonly [string, string]

// Generic greetings (any faction/class)
const GENERIC_GREETINGS: Greeting[] = [
  ['Welcome back, ', ''],
  ['Ready for raid, ', '?'],
  ['May your loot be epic, ', ''],
  ['Time to hunt some purples, ', ''],
  ['The hunt begins, ', ''],
  ["Let's get that loot, ", ''],
  ['Good to see you, ', ''],
  ['Locked in and ready, ', ''],
  ['The council recognizes ', ''],
  ['Raid night awaits, ', ''],
  ['Loot awaits, ', ''],
  ['Back for more, ', '?'],
  ['Another raid day, ', ''],
  ['Eyes on the prize, ', ''],
  ['First pull soon, ', ''],
  ['Flasks up, ', ''],
  ['Bis or bust, ', ''],
  ['Your list is waiting, ', ''],
  ['Welcome to prog night, ', ''],
  ['Clear the instance, ', ''],
]

// Horde-only greetings
const HORDE_GREETINGS: Greeting[] = [
  ["Lok'tar Ogar, ", ''],
  ['Strength and honor, ', ''],
  ['Victory or death, ', ''],
  ['For the Horde, ', ''],
  ['Blood and thunder, ', ''],
  ['Spirits guide you, ', ''],
  ['Time is money, ', ''],
  ['Honor guide your blade, ', ''],
  ['Orgrimmar stands behind you, ', ''],
  ['Thunder Bluff welcomes you, ', ''],
  ['The Dark Lady watches over you, ', ''],
  ['We are the Horde, ', ''],
  ['No mercy, ', ''],
  ['Glory or death, ', ''],
  ['The ancestors watch, ', ''],
  ['Thrall would be proud, ', ''],
  ['For Orgrimmar, ', ''],
  ['War drums are beating, ', ''],
  ['The Horde needs you, ', ''],
  ['Warchief approves, ', ''],
]

// Alliance-only greetings
const ALLIANCE_GREETINGS: Greeting[] = [
  ['Well met, ', ''],
  ['Light be with you, ', ''],
  ['For the Alliance, ', ''],
  ['By the Light, ', ''],
  ['Glory to the Alliance, ', ''],
  ['Honor and glory, ', ''],
  ['Stand as one, ', ''],
  ['Keep your feet on the ground, ', ''],
  ['May the Light protect you, ', ''],
  ['Stormwind salutes you, ', ''],
  ['Walk with the Naaru, ', ''],
  ["King's honor, ", ''],
  ['Live to serve, ', ''],
  ['Light guide your path, ', ''],
  ['For Khaz Modan, ', ''],
  ['Strength in unity, ', ''],
  ['The Alliance stands strong, ', ''],
  ['Varian would be proud, ', ''],
  ['For Azeroth, ', ''],
  ['The Light prevails, ', ''],
]

// Class-specific greetings (keyed by class name)
const CLASS_GREETINGS: Record<string, Greeting[]> = {
  Warrior: [
    ['Charge in, ', ''],
    ['No retreat, ', ''],
    ['Arms or fury, ', '?'],
    ['Shields up, ', ''],
    ['Recklessness engaged, ', ''],
    ['Execute phase coming, ', ''],
  ],
  Paladin: [
    ['The Light protects, ', ''],
    ['Bubble hearth later, ', ''],
    ['Justice demands it, ', ''],
    ['Lay on Hands ready, ', ''],
    ['Blessings up, ', ''],
    ['Retribution awaits, ', ''],
  ],
  Hunter: [
    ['All loot is hunter loot, ', ''],
    ['Lock and load, ', ''],
    ['Eyes of the beast, ', ''],
    ['Misdirect on the tank, ', ''],
    ['Feign death ready, ', ''],
    ['Steady shot, ', ''],
  ],
  Rogue: [
    ['Sneaking in, ', ''],
    ['From the shadows, ', ''],
    ['Tricks on you, ', ''],
    ['Vanish is up, ', ''],
    ['Cloak and dagger, ', ''],
    ['Backstab ready, ', ''],
  ],
  Priest: [
    ['Stay in the light, ', ''],
    ["Don't forget to shield, ", ''],
    ['Fortitude up, ', ''],
    ['Prayer of mending on, ', ''],
    ['Spirit shell ready, ', ''],
    ['Mind control resisted, ', ''],
  ],
  'Death Knight': [
    ['Suffer well, ', ''],
    ['The chill of death awaits, ', ''],
    ['Rise up, ', ''],
    ['Army of the dead standing by, ', ''],
    ['Grip them close, ', ''],
    ['Runeblades sharpened, ', ''],
  ],
  Shaman: [
    ['The elements call, ', ''],
    ['Totems down, ', ''],
    ['Storm, earth and fire, ', ''],
    ['Heroism ready, ', ''],
    ['Chain heal bouncing, ', ''],
    ['Ankh is off cooldown, ', ''],
  ],
  Mage: [
    ['Conjure up some luck, ', ''],
    ['Portals are extra, ', ''],
    ['Int food ready, ', ''],
    ['Blink and you miss it, ', ''],
    ['Spellsteal on cooldown, ', ''],
    ['Arcane intellect up, ', ''],
  ],
  Warlock: [
    ['Your soul is mine, ', ''],
    ['Summoning stone is up, ', ''],
    ['Fear nothing, ', ''],
    ['Soulstone ready, ', ''],
    ['Healthstone in your bags, ', ''],
    ['Curses applied, ', ''],
  ],
  Druid: [
    ['Nature calls, ', ''],
    ['Innervate ready, ', ''],
    ['Wild growth, ', ''],
    ['Bear form engaged, ', ''],
    ['Rebirth is off cooldown, ', ''],
    ['Shapeshifting in, ', ''],
  ],
}

// Time-of-day greetings (small chance to appear)
function getTimeGreeting(): Greeting | null {
  const hour = new Date().getHours()
  if (hour < 6) return ['Burning the midnight oil, ', '']
  if (hour < 8) return ['Early bird gets the loot, ', '']
  if (hour >= 23) return ['Late night grind, ', '?']
  return null
}

// Pick a random greeting weighted toward specificity: class > faction > generic
function pickGreeting(faction?: string, className?: string): Greeting {
  // 20% chance to show a time-of-day greeting if one applies
  const timeGreet = getTimeGreeting()
  if (timeGreet && Math.random() < 0.2) return timeGreet

  const pool: Greeting[] = []

  // Always include generic
  pool.push(...GENERIC_GREETINGS)

  // Add faction-specific
  if (faction === 'Horde') {
    pool.push(...HORDE_GREETINGS)
  } else if (faction === 'Alliance') {
    pool.push(...ALLIANCE_GREETINGS)
  }

  // Add class-specific (doubled to weight them higher)
  const classGreets = className ? CLASS_GREETINGS[className] : undefined
  if (classGreets) {
    pool.push(...classGreets, ...classGreets)
  }

  return pool[Math.floor(Math.random() * pool.length)]
}

interface RaidTier {
  id: string
  name: string
  is_active: boolean
  phase?: number
  list_mode?: string
}

interface Character {
  id: string
  name: string
  realm: string | null
  level: number | null
  is_main: boolean
  class?: {
    name: string
    color_hex: string
  }
}

/** A list the raider has to pick up again: unfinished, or sent back by an officer. */
function needsRaiderAction(status: string): boolean {
  return status === 'draft' || status === 'rejected' || status === 'needs_revision'
}

interface LootSubmission {
  id: string
  character_id: string
  raid_tier_id: string | null
  expansion_id: string | null
  phase: number | null
  status: string
  updated_at: string
  character: Character
  raid_tier: RaidTier
  phase_label: string
}

interface TiedCharacter {
  character_id: string
  name: string
  class_color: string
}

interface LootPriorityItem {
  item_id: string
  item_name: string
  wowhead_id: number | null // D-13: null for a need row (NeedLabel)
  character_name: string
  character_id: string
  rank: number
  loot_score: number // rank + attendance + modifiers
  tied_characters: TiedCharacter[] // Characters with same rank
  classification: string
  boss_name: string
  raid_tier_id: string
  is_loot_council?: boolean
  // Carried so a Discovery list's fan-out rows can be shown once per need (D-28).
  kind?: string | null
  need_key?: string | null
  /** 'all 3 raids' or the tier names; set only on a need line. */
  need_suffix?: string
}

interface ReceivedItem {
  id: string
  item_name: string
  wowhead_id: number | null // D-13: null for a need award (NeedLabel)
  boss_name: string
  classification: string
  awarded_date: string
  raid_tier_name: string
}

const NO_AWARDS: ReceivedItem[] = []

type CharacterTeam = Pick<RaidTeam, 'id' | 'name' | 'color_hex' | 'sort_order' | 'raid_days_override' | 'rolling_weeks_override' | 'schedule_history'>
// One constant, so a raider on no team does not load the page again on every render.
const NO_TEAMS: CharacterTeam[] = []

interface DashboardContentProps {
  // Server-rendered heading passed in from page.tsx. Used as the LCP-friendly
  // initial heading until GuildContext loads and the dynamic contextual
  // greeting kicks in. Both SSR and first client render produce the same
  // markup (this prop), so no hydration mismatch.
  serverHeading?: React.ReactNode
  // Server-computed attendance summary for the hero card. When present, the
  // SSR HTML contains the percentage + raid counts immediately so LCP fires
  // with TTFB instead of waiting for client hydration + 3 queries +
  // computeAttendance. Client overrides with the full tier/missed-raids
  // version once loadDashboardData completes.
  initialAttendance?: { percentage: number; attended: number; total: number } | null
}

export default function DashboardContent({ serverHeading, initialAttendance }: DashboardContentProps = {}) {
  const { activeGuild, activeMember, activeCharacter, userGuilds, loading: guildLoading, isOfficer, hasPermission, currentExpansion, characterMemberships, user, refreshCharacters } = useGuildContext()
  const { showNotification } = useNotification()
  const [raidTiers, setRaidTiers] = useState<RaidTier[]>([])
  // True once tiers have loaded and come back empty for the active expansion
  // (a new expansion such as WoW Forever, or every current tier disabled).
  const [noRaidTiers, setNoRaidTiers] = useState(false)
  const [loading, setLoading] = useState(true)
  const [insightsLoading, setInsightsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [greeting, setGreeting] = useState<Greeting | null>(null)
  const [greetingName, setGreetingName] = useState<string>('')

  // New dashboard state
  const [allSubmissions, setAllSubmissions] = useState<LootSubmission[]>([]) // For current character
  const [listsFailed, setListsFailed] = useState(false)
  const { count: pendingReviewCount } = usePendingSubmissionCount(activeGuild?.id ?? null, hasPermission('manage_submissions'))
  const [lootPriority, setLootPriority] = useState<LootPriorityItem[]>([])
  // Set when the raider has a list, but its phase hides rankings until the
  // deadline (GH #626). opensAt is null when no deadline is set.
  const [rankingsHeld, setRankingsHeld] = useState<{ opensAt: string | null } | null>(null)
  const [receivedItems, setReceivedItems] = useState<ReceivedItem[]>([])
  const [actionsNeeded, setActionsNeeded] = useState<LootSubmission[]>([])
  const [dismissedActions, setDismissedActions] = useState<Set<string>>(new Set())
  const [showCreateCharacterModal, setShowCreateCharacterModal] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [showGuardianConversion, setShowGuardianConversion] = useState(false)
  const [guardianSpecId, setGuardianSpecId] = useState<string | null>(null)

  // Stats state
  const [stats, setStats] = useState({
    completedLists: 0,
    pendingReviews: 0,
    actionsNeeded: 0
  })

  // Loot list deadline for empty state messaging
  const [lootListDeadline, setLootListDeadline] = useState<string | null>(null)
  const [phaseDeadlines, setPhaseDeadlines] = useState<Record<string, string | null>>({})

  // Guild settings for display formatting
  const [decimalPlaces, setDecimalPlaces] = useState<number>(2)

  // Widget state — score explanation from the engine + BLP range (which is item-dependent)
  const [scoreExplanation, setScoreExplanation] = useState<ScoreExplanation | null>(null)

  // What the Set your 5 card needs, keyed by guild and character so a result for
  // the previous one never shows while the next loads (no flash, no stale card).
  const [listStatus, setListStatus] = useState<({ key: string } & ReturnType<typeof discoveryListStatus>) | null>(null)
  const [blpInfo, setBlpInfo] = useState<{ enabled: boolean; range: { min: number; max: number } | null }>({ enabled: false, range: null })

  const [attendanceData, setAttendanceData] = useState<{
    percentage: number
    attended: number
    total: number
    tierInfo?: { current: string; nextTier: string; raidsNeeded: number; nextBonus: number }
    missedRaids?: { date: string; status: string }[]
    /** The team these numbers are from, for a raider on several. */
    bestTeam?: string
  } | null>(initialAttendance ?? null)

  const [trialData, setTrialData] = useState<{
    isTrial: boolean
    startedAt: string | null
    weeksCompleted: number
    weeksRequired: number
    autoPromote: boolean
  } | null>(null)

  const [nextRaidDates, setNextRaidDates] = useState<Date[]>([])
  // The timezone those dates were worked out in, so "today" can be read in the same one.
  const [raidTimezone, setRaidTimezone] = useState('')

  const [competitionData, setCompetitionData] = useState<Record<string, {
    totalWanting: number
    userRank: number
  }>>({})

  // Quick-win widget state
  const [attendanceTrend, setAttendanceTrend] = useState<number[]>([])
  const [lootEfficiency, setLootEfficiency] = useState<{ received: number; total: number } | null>(null)
  const [itemBlpData, setItemBlpData] = useState<Record<string, { timesPassed: number; bonus: number }>>({})
  const [lowCompetitionItems, setLowCompetitionItems] = useState<Array<{
    item_id: string
    item_name: string
    wowhead_id: number | null
    boss_name: string
    competitors: number
  }>>([])

  // Team membership for the active character (Pro guilds only)
  const [teamsRead, setTeamsRead] = useState<{ key: string; teams: CharacterTeam[]; failed: boolean } | null>(null)
  const [teamCharacterIds, setTeamCharacterIds] = useState<Set<string> | null>(null)
  const teamsKey = activeCharacter?.id && activeGuild?.id && hasFeature(activeGuild, 'raid_teams')
    ? `${activeGuild.id}:${activeCharacter.id}`
    : null
  const currentTeams = teamsRead?.key === teamsKey ? teamsRead : null
  // False until this character's teams are read. Nothing is scored before that:
  // it would count as a raider on no team, with the wrong raids.
  const teamsReady = teamsKey === null || currentTeams !== null
  const characterTeams = currentTeams?.teams ?? NO_TEAMS

  const supabase = createClient()
  const router = useRouter()
  const { count: resubmitCount } = useResubmitCount(activeGuild?.id ?? null)
  const searchParams = useSearchParams()

  // Set page title
  useEffect(() => {
    document.title = 'LootList+ • Overview'
  }, [])

  // Fetch teams for the active character
  useEffect(() => {
    if (!activeCharacter?.id || !activeGuild?.id || teamsKey === null) return
    let cancelled = false
    supabase
      .from('raid_team_members')
      .select('raid_team_id, raid_teams (id, name, color_hex, sort_order, raid_days_override, rolling_weeks_override, schedule_history)')
      .eq('character_id', activeCharacter.id)
      .eq('guild_id', activeGuild.id)
      .then(({ data, error }: { data: Array<{ raid_teams: unknown }> | null; error: { message: string } | null }) => {
        if (cancelled) return
        if (error) console.error("Error loading the raider's teams:", error)
        const teams = ((data ?? []).map(m => m.raid_teams).filter(Boolean) as CharacterTeam[])
          .sort((a, b) => a.sort_order - b.sort_order)
        setTeamsRead({ key: teamsKey, teams, failed: !data })
      })
    return () => { cancelled = true }
  }, [activeCharacter?.id, activeGuild?.id, teamsKey, supabase])

  // Fetch character IDs of all members on the active character's raid teams
  useEffect(() => {
    if (characterTeams.length === 0 || !activeGuild?.id) {
      setTeamCharacterIds(null)
      return
    }
    let cancelled = false
    const teamIds = characterTeams.map(t => t.id)
    supabase
      .from('raid_team_members')
      .select('character_id')
      .eq('guild_id', activeGuild.id)
      .in('raid_team_id', teamIds)
      .then(({ data }: { data: Array<{ character_id: string }> | null }) => {
        if (cancelled) return
        setTeamCharacterIds(new Set((data || []).map(m => m.character_id)))
      })
    return () => { cancelled = true }
  }, [characterTeams, activeGuild?.id, supabase])

  // Preload LCP image (class icon) as soon as character data is available
  useEffect(() => {
    const className = activeCharacter?.class?.name
    if (!className) return
    const url = getClassIconUrl(className)
    if (!url) return
    // Avoid duplicate preload links
    const existing = document.querySelector(`link[rel="preload"][href="${url}"]`)
    if (existing) return
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = url
    link.fetchPriority = 'high'
    document.head.appendChild(link)
    return () => { link.remove() }
  }, [activeCharacter?.class?.name])

  // Track page view and load performance
  useEffect(() => {
    if (activeGuild?.id) trackClientEvent('overview_page_viewed', { guild_id: activeGuild.id })
  }, [activeGuild?.id])
  usePagePerf('overview', loading)

  // Check for create_character query param (from guild join flow)
  useEffect(() => {
    if (searchParams.get('create_character') === 'true') {
      setShowCreateCharacterModal(true)
      // Clean up the URL
      router.replace('/overview', { scroll: false })
    }
  }, [searchParams, router])

  // Auto-open character creation modal for users who joined a guild but have no character
  useEffect(() => {
    if (activeGuild && !activeCharacter && !guildLoading) {
      setShowCreateCharacterModal(true)
    }
  }, [activeGuild, activeCharacter, guildLoading])

  // Refresh Wowhead tooltips when loot priority or received items load
  // Deferred to idle callback to avoid blocking LCP paint
  useEffect(() => {
    if (lootPriority.length > 0 || receivedItems.length > 0) {
      if ('requestIdleCallback' in window) {
        requestIdleCallback(() => refreshWowheadTooltips())
      } else {
        setTimeout(() => refreshWowheadTooltips(), 200)
      }
    }
  }, [lootPriority, receivedItems])

  // Load dismissed actions from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('dismissedActions')
      if (stored) {
        try {
          setDismissedActions(new Set(JSON.parse(stored)))
        } catch (e) {
          console.error('Failed to parse dismissed actions:', e)
        }
      }
    }
  }, [])

  // Show onboarding modal for first-time users
  useEffect(() => {
    if (typeof window !== 'undefined' && activeGuild && activeCharacter && !loading) {
      const hasSeenOnboarding = localStorage.getItem('lootlist_onboarding_seen')
      if (!hasSeenOnboarding) {
        setShowOnboarding(true)
      }
    }
  }, [activeGuild, activeCharacter, loading])

  // Check if active character is a Feral Druid that needs Guardian conversion
  useEffect(() => {
    if (!activeCharacter || !activeGuild || loading) return
    const isFeral = activeCharacter.spec?.name === 'Feral' && activeCharacter.class?.name === 'Druid'
    if (!isFeral) return
    // Check if already dismissed (field may not exist on older records)
    if (activeCharacter.guardian_conversion_dismissed) return

    // Fetch Guardian spec ID for this class
    async function loadGuardianSpec() {
      const supabaseClient = createClient()
      const { data } = await supabaseClient
        .from('class_specs')
        .select('id')
        .eq('name', 'Guardian')
        .eq('class_id', activeCharacter!.class!.id)
        .single()
      if (data) {
        setGuardianSpecId(data.id)
        setShowGuardianConversion(true)
      }
    }
    loadGuardianSpec()
  }, [activeCharacter, activeGuild, loading])

  const handleCloseOnboarding = () => {
    localStorage.setItem('lootlist_onboarding_seen', 'true')
    setShowOnboarding(false)
  }

  // Set greeting based on active character name (falls back to profile name)
  useEffect(() => {
    if (!greeting) {
      setGreeting(pickGreeting(activeGuild?.faction, activeCharacter?.class?.name))
    }
    if (activeCharacter?.name) {
      setGreetingName(activeCharacter.name)
      return
    }
    if (user) {
      setGreetingName(user?.user_metadata?.custom_claims?.global_name || user?.user_metadata?.full_name || user?.user_metadata?.name || 'User')
    }
  }, [activeCharacter, activeGuild, user])

  // Handle dismissing an action
  const handleDismissAction = (e: React.MouseEvent, submissionId: string) => {
    e.stopPropagation() // Prevent triggering the parent click handler
    const newDismissed = new Set(dismissedActions)
    newDismissed.add(submissionId)
    setDismissedActions(newDismissed)

    // Save to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('dismissedActions', JSON.stringify(Array.from(newDismissed)))
    }
  }

  // Calculate visible actions count (excluding dismissed)
  const visibleActionsCount = useMemo(() => {
    return actionsNeeded.filter(submission => !dismissedActions.has(submission.id)).length
  }, [actionsNeeded, dismissedActions])

  useEffect(() => {
    const loadData = async () => {
      if (!user) return

      // Wait for guild context to load
      if (guildLoading) {
        return
      }

      // If no active guild, show WelcomeScreen (don't redirect to preserve sidebar)
      if (!activeGuild) {
        setNoRaidTiers(false)
        setLoading(false)
        return
      }

      // This runs again once the teams are read.
      if (!teamsReady) return

      // Check if guild has active expansion set
      if (!activeGuild.active_expansion_id) {
        setRaidTiers([])
        setNoRaidTiers(false)
        setError('Your guild needs an active expansion. Ask an Officer to set one in expansion settings.')
        setLoading(false)
        return
      }

      // Get raid tiers for current expansion
      const expansionId = currentExpansion?.expansion_id || activeGuild.active_expansion_id
      if (!expansionId) {
        setRaidTiers([])
        setNoRaidTiers(false)
        setLoading(false)
        return
      }

      try {
        // Fire all independent queries in parallel: tiers, deadlines, and dashboard data
        const [tiersResult, deadlineResult, submissionRead] = await Promise.all([
          supabase
            .from('raid_tiers')
            .select('id, name, is_active, phase, list_mode')
            .eq('expansion_id', expansionId)
            .eq('is_guild_active', true),
          supabase
            .from('expansions')
            .select('phase_deadlines, current_phase')
            .eq('id', expansionId)
            .single(),
          // Start dashboard data loading in parallel — it only needs
          // activeCharacter, guildId, and expansionId (not tier results)
          loadDashboardData(user.id, activeGuild.id, [], expansionId),
        ])

        const { data: tiersData, error: tiersError } = tiersResult
        if (tiersError) {
          console.error('Error loading raid tiers:', tiersError)
          setRaidTiers([])
          setNoRaidTiers(false)
        } else {
          setRaidTiers(tiersData || [])
          setNoRaidTiers((tiersData || []).length === 0)
        }

        // The card reads the same results the page already has: the tiers,
        // the expansion's current phase (so a Discovery tier in a locked phase
        // does not count, WR-07) and the character's lists. A thrown error
        // skips this, and a failed read flags an error, so the card stays
        // hidden rather than guessing (E3).
        if (submissionRead && activeCharacter) {
          setListStatus({
            key: `${activeGuild.id}:${activeCharacter.id}`,
            ...discoveryListStatus({
              tiers: tiersData,
              tiersError: Boolean(tiersError) || Boolean(deadlineResult.error),
              currentPhase: (deadlineResult.data?.current_phase as number | null | undefined) ?? null,
              submissions: submissionRead.submissions,
              submissionsError: submissionRead.error,
            }),
          })
        }

        const { data: expansionDeadlineData } = deadlineResult
        if (expansionDeadlineData?.phase_deadlines) {
          const allPhaseDeadlines = expansionDeadlineData.phase_deadlines as Record<string, string | null>
          setPhaseDeadlines(allPhaseDeadlines)
          // Find the nearest future deadline across all phases
          const deadlines = Object.values(allPhaseDeadlines)
            .filter((d): d is string => d !== null)
            .sort()
          const now = new Date().toISOString()
          const nextDeadline = deadlines.find(d => d > now) || deadlines[deadlines.length - 1] || null
          setLootListDeadline(nextDeadline)
        } else {
          setPhaseDeadlines({})
          setLootListDeadline(null)
        }
      } catch (error) {
        console.error('Error loading overview data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData().catch(console.error)
  }, [user, guildLoading, activeGuild, activeCharacter, currentExpansion, teamsReady, characterTeams])

  // Function to load all dashboard data for current character
  const loadDashboardData = async (userId: string, guildId: string, currentExpansionTiers: RaidTier[], expansionId: string): Promise<{ submissions: Array<{ phase: number | null; status: string }> | null; error: boolean } | undefined> => {
    try {
      if (!activeCharacter) {
        return
      }

      const currentCharacter: Character = {
        id: activeCharacter.id,
        name: activeCharacter.name,
        realm: activeCharacter.realm,
        level: activeCharacter.level,
        is_main: activeCharacter.is_main || false,
        class: activeCharacter.class
      }

      // Build a phase-to-tier-names map for display labels
      const phaseTierNames: Record<number, string[]> = {}
      for (const tier of currentExpansionTiers) {
        if (tier.phase != null) {
          if (!phaseTierNames[tier.phase]) phaseTierNames[tier.phase] = []
          phaseTierNames[tier.phase].push(tier.name)
        }
      }

      // Fast path: submissions query for stats (renders immediately)
      // Slow path: loot priority + received items (load in background, render progressively)
      const submissionsResult = await supabase
        .from('loot_submissions')
        .select('id, character_id, guild_id, raid_tier_id, expansion_id, phase, status, updated_at')
        .eq('character_id', activeCharacter.id)
        .eq('guild_id', guildId)
        .eq('expansion_id', expansionId)
        .order('updated_at', { ascending: false })

      // Fire slow queries in background — they'll update their own state when done
      setInsightsLoading(true)
      Promise.all([
        loadLootPriority([activeCharacter.id]),
        loadReceivedItems(activeCharacter.id)
      ]).finally(() => setInsightsLoading(false))

      // Process submissions result (stats + actions)
      const { data: submissions, error: submissionsError } = submissionsResult
      if (submissionsError) {
        console.error('Error loading submissions:', submissionsError)
      }

      type SubmissionRow = { id: string; character_id: string; raid_tier_id: string | null; expansion_id: string | null; phase: number | null; status: string; updated_at: string }
      const transformedSubmissions: LootSubmission[] = (submissions || []).map((sub: SubmissionRow) => {
        const phaseLabel = sub.phase != null && phaseTierNames[sub.phase]
          ? `Phase ${sub.phase}: ${phaseTierNames[sub.phase].join(', ')}`
          : sub.phase != null
            ? `Phase ${sub.phase}`
            : 'Unknown'
        return {
          id: sub.id,
          character_id: sub.character_id,
          raid_tier_id: sub.raid_tier_id,
          expansion_id: sub.expansion_id,
          phase: sub.phase,
          status: sub.status,
          updated_at: sub.updated_at,
          character: currentCharacter,
          raid_tier: { id: sub.raid_tier_id || sub.id, name: phaseLabel, is_active: true },
          phase_label: phaseLabel,
        }
      })

      setAllSubmissions(transformedSubmissions)
      setListsFailed(Boolean(submissionsError))

      const completedCount = transformedSubmissions.filter(s => s.status === 'approved').length
      const pendingCount = transformedSubmissions.filter(s => s.status === 'pending').length
      const actionsCount = transformedSubmissions.filter(s =>
        needsRaiderAction(s.status)
      ).length

      setStats({
        completedLists: completedCount,
        pendingReviews: pendingCount,
        actionsNeeded: actionsCount
      })

      const actions = transformedSubmissions.filter(s =>
        needsRaiderAction(s.status)
      )
      setActionsNeeded(actions)

      return {
        submissions: submissionsError ? null : transformedSubmissions.map(sub => ({ phase: sub.phase, status: sub.status })),
        error: Boolean(submissionsError),
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error)
      showNotification('error', 'Couldn\'t load dashboard data. Check your connection and try again.')
      return { submissions: null, error: true }
    }
  }

  // A character without a list to show must not keep the last character's cards.
  const clearListCards = () => {
    setRankingsHeld(null)
    setLootPriority([])
    setLootEfficiency(null)
    setLowCompetitionItems([])
  }

  // Function to load loot priority items
  const loadLootPriority = async (characterIds: string[]) => {
    try {
      if (characterIds.length === 0 || !activeGuild) return

      const characterId = characterIds[0]

      // Initialize default values for attendance and modifiers
      let attendanceScore = 0
      let roleModifier = 0
      let roleBonus = 0
      let specRole: string | null = null
      let missedRaids: { date: string; status: string }[] = []
      let bestTeam: string | undefined
      let trialPenaltyValue = 0
      // The widget's inputs, kept so the split can be scored once the raider's
      // number 1 pick is known further down (D-21, UI-11).
      let baseScoreInput: ScoreInput | null = null
      let widgetDecimalPlaces = 2
      let attendedRaidCount = 0
      let totalRaidCount = 0
      let membershipStatus = 'full'
      let trialStartedAt: string | null = null
      let characterRole = 'Member'
      let savedGuildSettings: Tables<'guild_settings'> | null = null
      let savedRaidDays: number[] = []
      let savedTimezone = 'UTC'
      const savedDeduplicatedRaidEvents: Array<{ id: string; raid_date: string }> = []
      const savedAttendanceRecords: Array<{ raid_event_id: string; attended: boolean }> = []
      let donationBonusForChar = 0

      // Start all independent fetches in parallel: submission items, guild settings, membership, expansion, raid events
      const submissionItemsPromise = supabase
        .from('loot_submission_items')
        .select(`
          loot_item_id,
          rank,
          slot,
          submission:loot_submissions!inner (
            id,
            character_id,
            guild_id,
            status
          )
        `)
        .eq('submission.character_id', characterId)
        .eq('submission.guild_id', activeGuild.id)
        .eq('submission.status', 'approved')
        .is('removed_at', null)

      const guildSettingsPromise = supabase
        .from('guild_settings')
        .select('*')
        .eq('guild_id', activeGuild.id)
        .single()

      const membershipPromise = characterId
        ? supabase
            .from('character_guild_memberships')
            .select('joined_at, membership_status, trial_started_at, role')
            .eq('character_id', characterId)
            .eq('guild_id', activeGuild.id)
            .single()
        : Promise.resolve({ data: null, error: null })

      const expansionDataPromise = activeGuild?.active_expansion_id
        ? supabase
            .from('expansions')
            .select('raid_start_date, raid_days_per_week, first_raid_day, second_raid_day, third_raid_day, fourth_raid_day, fifth_raid_day, timezone')
            .eq('id', activeGuild.active_expansion_id)
            .single()
        : Promise.resolve({ data: null, error: null })

      // Start raid events query eagerly, before settings arrive, then filter
      // client-side to the resolved rolling window. This eliminates a
      // sequential round-trip (previously waited for settings first).
      //
      // The eager window MUST cover the widest configurable rolling window
      // (the team override input caps at 52 weeks). When it was narrower than
      // the configured window the engine scored whatever happened to be
      // fetched — the same silent truncation the resolved-window pairing below
      // exists to prevent. A year of one guild's raid_events is a few hundred
      // rows, well under the PostgREST row cap.
      const maxRollingWeeks = 52
      const eagerPeriodStart = new Date()
      eagerPeriodStart.setDate(eagerPeriodStart.getDate() - (maxRollingWeeks * 7))
      // This browser's date bounds the read. The scored window ends at least a
      // day before the guild's date, which is at most a day ahead of it.
      const readUpTo = toDateString(new Date())

      // Fetch team events + unassigned events for denominator.
      // Fill-in credit is handled separately via all guild events.
      // A raider on several teams needs every team's: they have their best team's score.
      const activeTeam = characterTeams.length === 1 ? characterTeams[0] : null
      const raidEventsPromise = activeTeam
        ? supabase
            .from('raid_events')
            .select('id, raid_date, raid_team_id, is_bonus')
            .eq('guild_id', activeGuild.id)
            .eq('is_skipped', false)
            .gte('raid_date', toDateString(eagerPeriodStart))
            .lte('raid_date', readUpTo)
            .or(`raid_team_id.eq.${activeTeam.id},raid_team_id.is.null`)
        : supabase
            .from('raid_events')
            .select('id, raid_date, raid_team_id, is_bonus')
            .eq('guild_id', activeGuild.id)
            .eq('is_skipped', false)
            .gte('raid_date', toDateString(eagerPeriodStart))
            .lte('raid_date', readUpTo)

      // A guild that leaves Premium keeps its raiders' teams. Overview shows no
      // team then, but Loot Rankings and Attendance still score by it.
      const keptTeamsPromise = characterId && !hasFeature(activeGuild, 'raid_teams')
        ? supabase
            .from('raid_team_members')
            .select('raid_team_id')
            .eq('character_id', characterId)
            .eq('guild_id', activeGuild.id)
        : Promise.resolve({ data: [], error: null })

      // Every team's raid days, for a raider on no team or on a kept one.
      const guildTeamsPromise = activeTeam
        ? Promise.resolve({ data: [], error: null })
        : supabase.from('raid_teams').select('id, raid_days_override, schedule_history').eq('guild_id', activeGuild.id).order('sort_order', { ascending: true })

      // Await all independent fetches in parallel instead of one after another
      const [settingsResult, membershipResult, expansionDataResult, raidEventsResult, keptTeamsResult, guildTeamsResult] = await Promise.all([
        guildSettingsPromise,
        membershipPromise,
        expansionDataPromise,
        raidEventsPromise,
        keptTeamsPromise,
        guildTeamsPromise
      ])
      if (keptTeamsResult.error) console.error('Error loading the raid teams:', keptTeamsResult.error)
      if (guildTeamsResult.error) console.error("Error loading the guild's raid teams:", guildTeamsResult.error)
      const keptTeamIds: string[] = (keptTeamsResult.data ?? []).map((m: { raid_team_id: string }) => m.raid_team_id)
      const guildTeams: TeamSchedule[] = guildTeamsResult.data ?? []
      const severalTeams: (TeamSchedule & Partial<CharacterTeam>)[] = characterTeams.length > 1 ? characterTeams
        : keptTeamIds.length > 1 ? guildTeams.filter(team => keptTeamIds.includes(team.id))
        : []
      const raiderTeamId = activeTeam?.id ?? (severalTeams.length > 0 ? null : keptTeamIds[0] ?? null)
      const raiderTeam = activeTeam ?? guildTeams.find(team => team.id === raiderTeamId)
      // The guild's date, as the bot and the addon read it, not this browser's.
      const todayStr = guildToday((expansionDataResult.data as { timezone?: string | null } | null)?.timezone)

      // Try to get guild settings and attendance (may not be set up yet)
      try {
        const guildSettings = settingsResult.error ? null : settingsResult.data

        if (guildSettings) {
          // Set decimal places for display formatting
          setDecimalPlaces(guildSettings.decimal_places ?? 2)
          savedGuildSettings = guildSettings

          const membership = membershipResult.data
          if (membership) {
            membershipStatus = membership.membership_status || 'full'
            trialStartedAt = membership.trial_started_at || null
            characterRole = membership.role || 'Member'
          }

          // Get expansion's raid day configuration
          const expansionData = expansionDataResult.data
          type RaidDaySource = {
            raid_days_per_week?: number | null
            first_raid_day?: number | null
            second_raid_day?: number | null
            third_raid_day?: number | null
            fourth_raid_day?: number | null
            fifth_raid_day?: number | null
            timezone?: string | null
          }
          const raidDaySource = (expansionData || guildSettings) as RaidDaySource
          const baseSettings = {
            raid_days_per_week: raidDaySource.raid_days_per_week || 2,
            first_raid_day: raidDaySource.first_raid_day ?? null,
            second_raid_day: raidDaySource.second_raid_day ?? null,
            third_raid_day: raidDaySource.third_raid_day ?? null,
            fourth_raid_day: raidDaySource.fourth_raid_day ?? null,
            fifth_raid_day: raidDaySource.fifth_raid_day ?? null,
          }
          // Apply team raid day overrides if character is on a team
          let raidDays = resolveRaidDays(baseSettings, raiderTeam?.raid_days_override)
          const busiestTeamRaidDays = countBusiestTeamRaidDays(baseSettings, guildTeams)
          if (expansionData) {
            savedTimezone = (expansionData as RaidDaySource).timezone || 'UTC'
          }
          // Every night they could raid, whichever of their teams runs it.
          savedRaidDays = severalTeams.length > 0
            ? [...new Set(severalTeams.flatMap(team => resolveRaidDays(baseSettings, team.raid_days_override)))]
            : raidDays

          // Apply the team rolling weeks override to BOTH the event window and
          // the engine config. Resolving them separately let the engine window
          // wider than what we kept here, silently scoring a truncated event
          // set (and reading "0 of 0 raids" outright at an override of 0).
          const windowFor = (team: Partial<CharacterTeam> | null | undefined) => resolveAttendanceWindow({
            guildRollingWeeks: guildSettings.rolling_attendance_weeks,
            teamRollingWeeksOverride: team?.rolling_weeks_override,
            asOfDate: todayStr,
            weekResetDay: (guildSettings as { week_reset_day?: number | null }).week_reset_day,
          })
          const { rollingWeeks } = windowFor(activeTeam)
          // The longest window of the raider's teams, when they are on several.
          const actualPeriodStartStr = (severalTeams.length > 0 ? severalTeams : [activeTeam])
            .map(team => windowFor(team).fetchStart)
            .sort()[0]

          let raidEventsData: RaidEvent[] = (raidEventsResult.data || []).filter(
            (e: { raid_date: string }) => e.raid_date >= actualPeriodStartStr
          )

          // Raids the team held before it changed its nights. They still count.
          let oldNightRaidIds: ReadonlySet<string> | undefined = raiderTeam
            ? await readMarkedRaidIds(supabase, findOldNightRaids(raidEventsData, {
                id: raiderTeam.id, raidDays, history: raiderTeam.schedule_history,
              })).catch(error => {
                console.error("Error loading raids on the team's old nights:", error)
                return undefined
              })
            : undefined

          // Fetch ALL character attendance records (guild-wide, not just team
          // events) so we can detect fill-in attendance on other teams'.
          // Paginated — a 3-year+ raider attending all raids crosses 1000 rows,
          // and silent truncation feeds wrong attendance into the team-aware
          // score shown right on the dashboard.
          type AttRecord = { raid_event_id: string; signed_up: boolean; attended: boolean; no_call_no_show: boolean; was_late?: boolean; was_benched?: boolean; is_excused?: boolean; points_override?: number | null }
          const charRecords = await paginatedSelect<AttRecord>((start, end) =>
            supabase
              .from('attendance_records')
              .select('raid_event_id, signed_up, attended, no_call_no_show, was_late, was_benched, is_excused, points_override')
              .eq('character_id', characterId)
              .order('id', { ascending: true })
              .range(start, end)
          )
          const teamEventIds = new Set(raidEventsData.map((r: { id: string }) => r.id))

          // Records on team events (for primary scoring)
          const teamRecords = charRecords.filter((r: AttRecord) => teamEventIds.has(r.raid_event_id))

          // Fill-in: records on events NOT in team events (other teams' events)
          let fillInEvents: { id: string; raid_date: string }[] = []
          let fillInRecords: { raid_event_id: string; attended: boolean }[] = []
          const raidDaysPerWeek = raidDays.length || raidDaySource?.raid_days_per_week || 2
          // A team's week never counts more raids than its raid days. The guild's
          // weekly minimum is applied by the engine, with or without a team.
          const weeklyCap = activeTeam ? raidDaysPerWeek : undefined

          if (activeTeam) {
            const fillInRecordCandidates = charRecords.filter((r: AttRecord) => !teamEventIds.has(r.raid_event_id) && r.attended)
            if (fillInRecordCandidates.length > 0) {
              // Fetch the events for these fill-in records to get dates
              const fillInEventIds = fillInRecordCandidates.map(r => r.raid_event_id)
              const { data: fillInEventData } = await supabase
                .from('raid_events')
                .select('id, raid_date')
                .in('id', fillInEventIds)
                .eq('is_skipped', false)
              fillInEvents = fillInEventData || []
              fillInRecords = fillInRecordCandidates.map(r => ({ raid_event_id: r.raid_event_id, attended: r.attended }))
            }
          }

          // Compute attendance via engine (handles windowing, dedup, new member mode, fill-in credit)
          const newMemberMode = (guildSettings.new_member_mode || 'raw') as 'raw' | 'fair' | 'minimum_gate'
          const raidStartDate = (expansionData as { raid_start_date?: string | null } | null)?.raid_start_date || undefined
          const attendanceInput = {
            records: teamRecords,
            raidEvents: raidEventsData,
            config: { ...guildSettings, rolling_attendance_weeks: rollingWeeks },
            memberJoinedAt: membership?.joined_at ? toDateString(new Date(membership.joined_at)) : undefined,
            newMemberMode,
            asOfDate: todayStr,
            raidStartDate,
            weekResetDay: (guildSettings as { week_reset_day?: number | null }).week_reset_day ?? undefined,
          }
          let attendanceResult: AttendanceResult
          let scoredTeamId = raiderTeamId
          if (severalTeams.length > 0) {
            const schedules = (await readTeamSchedules(supabase, baseSettings, severalTeams, raidEventsData).catch((error): RaiderTeamSchedule[] => {
              console.error("Error loading raids on the teams' old nights:", error)
              return severalTeams.map(team => resolveTeamSchedule(baseSettings, team))
            })).map((schedule, i) => ({ ...schedule, rollingWeeks: windowFor(severalTeams[i]).rollingWeeks }))
            const best = computeBestTeamAttendance(attendanceInput, schedules)
            attendanceResult = best
            // The missed raids below are the ones that team's score counts.
            const scored = severalTeams.find(team => team.id === best.teamId)
            const schedule = schedules.find(({ id }) => id === best.teamId)
            scoredTeamId = best.teamId
            bestTeam = scored?.name
            raidDays = schedule?.raidDays ?? []
            oldNightRaidIds = schedule?.oldNightRaidIds
            raidEventsData = splitRaidsForTeam(raidEventsData, best.teamId).own
              .filter(event => event.raid_date >= windowFor(scored).fetchStart)
          } else {
            attendanceResult = computeAttendance({
              ...attendanceInput,
              raidDays,
              fillInEvents: fillInEvents.length > 0 ? fillInEvents : undefined,
              fillInRecords: fillInRecords.length > 0 ? fillInRecords : undefined,
              weeklyAttendanceCap: weeklyCap,
              raiderTeamId,
              teamRaidDays: raiderTeamId ? raidDaysPerWeek : busiestTeamRaidDays,
              oldNightRaidIds,
            })
          }

          attendanceScore = attendanceResult.score
          attendedRaidCount = attendanceResult.raidsAttended
          totalRaidCount = attendanceResult.raidsInWindow

          // Build missed raids list — only events that count toward this character's attendance
          // Skip when the raider's teams could not be read
          if (totalRaidCount > 0 && !currentTeams?.failed) {
            const recordByEvent = new Map<string, AttRecord>()
            for (const r of teamRecords) recordByEvent.set(r.raid_event_id, r)

            // The same raids the score picks from: the right raid days, one per night.
            const onRaidDays = filterByRaidDay(raidEventsData, raidDays, teamRecords, scoredTeamId, oldNightRaidIds)
            const covered = new Set(attendanceResult.coveredEventIds)

            missedRaids = resolveOwnedEvents(onRaidDays, teamRecords, scoredTeamId)
              .filter(e => {
                // A raid with another team made up for it.
                if (covered.has(e.id)) return false
                const rec = recordByEvent.get(e.id)
                if (!rec) return true
                if (rec.no_call_no_show) return true
                if (rec.is_excused) return true
                if (rec.was_late) return true
                if (rec.was_benched) return true
                if (!rec.attended) return true
                return false
              })
              // The same state Attendance shows for this record, so the two pages use one word for it.
              .map(e => ({ date: e.raid_date, status: getRaidState(recordByEvent.get(e.id)) }))
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 8)
          }

          // Compute spec roles for role bonus display
          const specName = activeCharacter?.spec?.name || null
          const className = activeCharacter?.class?.name || null
          let specRoles: string[] = []
          if (specName && className) {
            const fullSpecName = className === specName ? className : `${specName} ${className}`
            specRoles = getSpecRoles(fullSpecName)
            specRole = specRoles.length > 0 ? specRoles[0] : null
          }

          // Donation bonus for this character (0 when feature is off — short-circuit in helper).
          // A failed read counts as 0 here, so it doesn't take the rest of Overview down.
          donationBonusForChar = (await calculateDonationsBatch(
            supabase,
            activeGuild.id,
            guildSettings,
            [characterId],
          ).catch((error): Record<string, number> => {
            console.error('Error loading donation bonus:', error)
            return {}
          }))[characterId] ?? 0

          // Use engine for modifier display values + explanation
          const baseInput = {
            itemRank: 0,
            character: {
              characterId,
              specId: activeCharacter?.spec?.id || null,
              specRoles,
              guildRank: characterRole,
              membershipStatus,
            },
            attendance: attendanceResult,
            config: guildSettings,
            itemPriority: null,
            timesPassed: 0,
            donationBonus: donationBonusForChar,
            asOfDate: todayStr,
          }
          const dummyScore = computeScore(baseInput)
          roleModifier = dummyScore.components.rankModifier
          roleBonus = dummyScore.components.roleBonus
          trialPenaltyValue = dummyScore.components.trialPenalty

          // The explanation is built after the pick is known; standing does not
          // depend on it, so the item rank 0 score above is still the standing.
          baseScoreInput = baseInput
          widgetDecimalPlaces = guildSettings.decimal_places ?? 2

          // Get matched role label for display
          const roleResult = getRoleModifierWithLabel(specRoles, guildSettings)
          specRole = roleResult.matchedRole
        }
      } catch (error) {
        // Attendance system not set up yet, use rank only
      }

      // Attendance, trial progress and the raid schedule do not depend on a list,
      // so they are set before the returns below for a raider without one.
      // Attendance snapshot
      const attPercentage = totalRaidCount > 0 ? attendedRaidCount / totalRaidCount : 0
      let tierInfo: { current: string; nextTier: string; raidsNeeded: number; nextBonus: number } | undefined
      if (savedGuildSettings?.attendance_type === 'breakpoint' && totalRaidCount > 0) {
        const thresholds = [
          { name: 'High', threshold: savedGuildSettings.max_attendance_threshold, bonus: savedGuildSettings.max_attendance_bonus },
          { name: 'Mid', threshold: savedGuildSettings.middle_attendance_threshold, bonus: savedGuildSettings.middle_attendance_bonus },
          { name: 'Low', threshold: savedGuildSettings.bottom_attendance_threshold, bonus: savedGuildSettings.bottom_attendance_bonus },
        ]
        let currentTier = 'None'
        let nextTier = thresholds[thresholds.length - 1]
        for (let i = 0; i < thresholds.length; i++) {
          if (attPercentage >= thresholds[i].threshold) {
            currentTier = thresholds[i].name
            nextTier = i > 0 ? thresholds[i - 1] : thresholds[i]
            break
          }
        }
        if (currentTier !== thresholds[0].name) {
          const raidsNeeded = Math.ceil(nextTier.threshold * totalRaidCount) - attendedRaidCount
          tierInfo = {
            current: currentTier,
            nextTier: nextTier.name,
            raidsNeeded: Math.max(0, raidsNeeded),
            nextBonus: nextTier.bonus
          }
        }
      }
      setAttendanceData({
        percentage: Math.round(attPercentage * 100),
        attended: attendedRaidCount,
        total: totalRaidCount,
        tierInfo,
        missedRaids: missedRaids.length > 0 ? missedRaids : undefined,
        bestTeam,
      })

      // Trial progress
      if (membershipStatus === 'trial') {
        const weeksRequired = savedGuildSettings?.trial_auto_promote_weeks || 4
        let weeksCompleted = 0
        if (trialStartedAt) {
          const started = new Date(trialStartedAt)
          const now = new Date()
          weeksCompleted = Math.floor((now.getTime() - started.getTime()) / (7 * 24 * 60 * 60 * 1000))
        }
        setTrialData({
          isTrial: true,
          startedAt: trialStartedAt,
          weeksCompleted: Math.min(weeksCompleted, weeksRequired),
          weeksRequired,
          autoPromote: savedGuildSettings?.trial_auto_promote_enabled || false
        })
      } else {
        setTrialData(null)
      }

      // Next raid dates
      if (savedRaidDays.length > 0) {
        setNextRaidDates(getNextRaidDates(savedRaidDays, savedTimezone, 2))
        setRaidTimezone(savedTimezone)
      } else {
        setNextRaidDates([])
      }

      // Await the submission items that started fetching in parallel with guild settings
      const { data: submissionItems } = await submissionItemsPromise

      if (!submissionItems || submissionItems.length === 0) {
        clearListCards()
        return
      }

      // Get unique loot item IDs
      type SubmissionItemData = { loot_item_id: string; rank: number; slot: number; submission: unknown }
      const itemIds = [...new Set(submissionItems.map((si: SubmissionItemData) => si.loot_item_id))]

      // Fetch item details
      const { data: items } = await supabase
        .from('loot_items')
        .select('id, name, wowhead_id, kind, need_key, boss_name, classification, raid_tier_id, is_loot_council')
        .in('id', itemIds)

      if (!items) {
        clearListCards()
        return
      }

      // Filter items to tiers that are visible OR whose phase deadline has passed,
      // leaving out phases that hide their rankings until the deadline (GH #626)
      let filteredItems = items
      let heldRankings: { opensAt: string | null } | null = null
      // The tiers and names a Discovery list is shown against (D-28). Filled
      // from the tier read below, from the tiers the raider's need rows sit in.
      let needTierContext = buildTierContext([])
      const raidTierIds = [...new Set(items.map((i: { raid_tier_id: string }) => i.raid_tier_id).filter(Boolean))]
      if (raidTierIds.length > 0) {
        // Fetch tier details and phase deadlines in parallel
        const expansionId = currentExpansion?.expansion_id || activeGuild.active_expansion_id
        const [tierDetailsResult, phaseDeadlinesResult] = await Promise.all([
          supabase
            .from('raid_tiers')
            .select('id, name, sort_order, phase, master_sheet_visible')
            .in('id', raidTierIds),
          expansionId
            ? supabase
                .from('expansions')
                .select('phase_deadlines, phase_groups, deadline_hidden_phases')
                .eq('id', expansionId)
                .single()
            : Promise.resolve({ data: null })
        ])

        const { data: tierDetails } = tierDetailsResult
        if (tierDetails) {
          // Read before the visibility filter: "all 3 raids" speaks for the
          // tiers the list covers, not only the ones whose sheet is open.
          const needTierIds = new Set(
            items
              .filter((i: { kind?: string | null }) => i.kind === 'need')
              .map((i: { raid_tier_id: string }) => i.raid_tier_id),
          )
          needTierContext = buildTierContext(
            tierDetails.filter((t: { id: string }) => needTierIds.has(t.id)),
          )
          let phaseDeadlines: Record<string, string | null> = {}
          if (phaseDeadlinesResult.data?.phase_deadlines) {
            phaseDeadlines = phaseDeadlinesResult.data.phase_deadlines as Record<string, string | null>
          }

          const now = new Date().toISOString()
          const holdConfig = {
            hiddenPhases: phaseDeadlinesResult.data?.deadline_hidden_phases,
            phaseDeadlines,
            phaseGroups: phaseDeadlinesResult.data?.phase_groups as number[][] | null | undefined,
          }
          const held = heldPhases(holdConfig)
          // Only a raid with Ranks on opens at the deadline, so only that one is promised.
          const heldTier = tierDetails.find((t: { phase: number | null; master_sheet_visible: boolean | null }) =>
            t.master_sheet_visible && t.phase != null && held.has(t.phase))
          if (heldTier) {
            heldRankings = { opensAt: resolveRankingsHold(heldTier.phase, holdConfig)?.deadline ?? null }
          }
          const accessibleTierIds = new Set(
            tierDetails
              .filter((t: { id: string; phase: number | null; master_sheet_visible: boolean | null }) => {
                if (t.phase != null && held.has(t.phase)) return false
                // Tier is accessible if rankings are visible
                if (t.master_sheet_visible) return true
                // Or if the tier's phase deadline has passed
                if (t.phase != null) {
                  const deadline = phaseDeadlines[t.phase.toString()]
                  if (deadline && deadline < now) return true
                }
                return false
              })
              .map((t: { id: string }) => t.id)
          )
          filteredItems = items.filter((i: { raid_tier_id: string }) => accessibleTierIds.has(i.raid_tier_id))
        }
      }

      if (filteredItems.length === 0) {
        clearListCards()
        setRankingsHeld(heldRankings)
        return
      }
      setRankingsHeld(null)

      // Use filtered item IDs for downstream queries
      const filteredItemIds = [...new Set(filteredItems.map((i: { id: string }) => i.id))]

      // Fetch BLP data, competition data, and loot efficiency in parallel
      const blpData: Record<string, number> = {}
      const competitionMap: Record<string, { totalWanting: number; userRank: number }> = {}
      // Stays false when the awards could not be read, so the page never says "Won 0" for that.
      let awardsRead = false
      // D-19: identity keys, so a need is skipped only when that exact need was
      // awarded; items keep the wowhead_id key (every award of that wowhead is skipped).
      const receivedIdentityKeys = new Set<string>()
      const prioritiesMap: Record<string, ItemPriority> = {}

      await Promise.all([
        // Priorities: fetch officer-set item priorities for score calculation
        (async () => {
          try {
            const { data: priorities } = await supabase
              .from('guild_item_priorities')
              .select('item_id, role_priorities, class_priorities, character_priorities, priority_bonuses')
              .eq('guild_id', activeGuild.id)
              .in('item_id', filteredItemIds)
            if (priorities) {
              for (const p of priorities) {
                prioritiesMap[p.item_id] = p as ItemPriority
              }
            }
          } catch {
            // Priorities not critical — scores will omit priority bonus
          }
        })(),
        // BLP: fetch times_passed for this character's items
        (async () => {
          if (savedGuildSettings?.blp_enabled) {
            try {
              const { data: blpRecords } = await supabase
                .from('blp_tracking')
                .select('loot_item_id, times_passed')
                .eq('character_id', characterId)
                .in('loot_item_id', filteredItemIds)
              if (blpRecords) {
                for (const rec of blpRecords) {
                  blpData[rec.loot_item_id] = rec.times_passed || 0
                }
              }
            } catch {
              // BLP not critical
            }
          }
        })(),
        // Competition: count others wanting the same items.
        // Paginated — for an active guild ~40 raiders × ~50 items per submission,
        // the cross-product can easily exceed the 1000-row PostgREST cap and the
        // "X others want this" count silently undercounts popular items.
        (async () => {
          try {
            type CompetitionRow = {
              loot_item_id: string
              rank: number
              submission:
                | { character_id: string; guild_id: string; status: string }
                | { character_id: string; guild_id: string; status: string }[]
                | null
            }
            const allSubmissionsForItems = await paginatedSelect<CompetitionRow>(
              (start, end) =>
                supabase
                  .from('loot_submission_items')
                  .select(`
                    loot_item_id,
                    rank,
                    submission:loot_submissions!inner (
                      character_id,
                      guild_id,
                      status
                    )
                  `)
                  .in('loot_item_id', filteredItemIds)
                  .eq('submission.guild_id', activeGuild.id)
                  .eq('submission.status', 'approved')
                  .is('removed_at', null)
                  .order('id', { ascending: true })
                  .range(start, end)
            )

            if (allSubmissionsForItems.length > 0) {
              // Flatten to the shared entry shape and leave out raiders who no
              // longer have an active membership in this guild (GH #326),
              // using the same check the award routes use. The viewer's own
              // entries always count (buildItemCompetition).
              const entries = allSubmissionsForItems
                .map(sub => {
                  const submission = Array.isArray(sub.submission) ? sub.submission[0] : sub.submission
                  if (!submission) return null
                  return { loot_item_id: sub.loot_item_id, character_id: submission.character_id, rank: sub.rank }
                })
                .filter((e): e is { loot_item_id: string; character_id: string; rank: number } => e !== null)

              const otherCharacterIds = [
                ...new Set(entries.map(e => e.character_id).filter(id => id && id !== characterId)),
              ]
              const departedCompetitorIds = otherCharacterIds.length > 0
                ? await findInvalidCharacterIds(supabase, activeGuild.id, otherCharacterIds)
                : []

              Object.assign(competitionMap, buildItemCompetition(entries, characterId, departedCompetitorIds))
            }
          } catch {
            // Competition data not critical
          }
        })(),
        // Track which items were received (matched by wowhead_id so cross-tier
        // awards on the same physical item are detected).
        // Paginated: a 3+ year veteran can easily cross 1000 awards, and a
        // truncated set would leave items they already received showing as
        // still-available priorities.
        (async () => {
          try {
            type AwardRow = { loot_item: { id: string; wowhead_id: number | null; kind: string | null } | null }
            const allAwards = await selectAllPagesOrThrow<AwardRow>('loot awards', (start, end) =>
              supabase
                .from('loot_history')
                .select('loot_item:loot_items(id, wowhead_id, kind)')
                .eq('character_id', characterId)
                .eq('guild_id', activeGuild.id)
                .order('id', { ascending: true })
                .range(start, end)
            )
            awardsRead = true
            for (const h of allAwards) {
              const identityKey = itemIdentityKey(h.loot_item)
              if (identityKey != null) {
                receivedIdentityKeys.add(identityKey)
              }
            }
          } catch {
            // Not critical
          }
        })()
      ])

      // Build priority items with character's rank and competition info
      const priorityItems: LootPriorityItem[] = []

      // Dedupe submission items to the user's BEST rank per item. A character
      // can have the same item ranked twice (mainspec + offspec), and the
      // scoring engine awards loot off the higher-ranked entry — so the
      // priority list, tied-rank lookup, and score calc must all use the same
      // (highest) rank. Picking arbitrary-first via .find() previously could
      // produce a lower score for the user than what they actually compete at.
      const bestRankByItemId = new Map<string, number>()
      for (const si of submissionItems as SubmissionItemData[]) {
        const prev = bestRankByItemId.get(si.loot_item_id)
        if (prev === undefined || si.rank > prev) {
          bestRankByItemId.set(si.loot_item_id, si.rank)
        }
      }

      // Collect all item/rank pairs we need to check for ties (BATCHED - avoids N+1)
      type LootItemData = { id: string; name: string; wowhead_id: number | null; kind?: string | null; need_key?: string | null; boss_name: string; classification: string | null; raid_tier_id: string }
      const itemRankPairs = filteredItems
        .map((item: LootItemData) => {
          const rank = bestRankByItemId.get(item.id)
          return rank !== undefined ? { itemId: item.id, rank } : null
        })
        .filter((pair: { itemId: string; rank: number } | null): pair is { itemId: string; rank: number } => pair !== null)

      // Characters left out of the tied-raider list, from a membership check
      // run right after the batched read below (GH #326). Empty until that
      // check finds anyone to look up, or if the check finds nobody inactive.
      let departedTieIds: ReadonlySet<string> = new Set()

      // Batch fetch all same-rank submissions for all items in ONE query
      // Note: Supabase returns joined relations as arrays
      let allSameRankSubmissions: Array<{
        loot_item_id: string
        rank: number
        submission: {
          id: string
          character_id: string
          guild_id: string
          status: string
          character: {
            id: string
            name: string
            class: { color_hex: string } | null
          } | {
            id: string
            name: string
            class: { color_hex: string } | null
          }[] | null
        } | {
          id: string
          character_id: string
          guild_id: string
          status: string
          character: {
            id: string
            name: string
            class: { color_hex: string } | null
          } | {
            id: string
            name: string
            class: { color_hex: string } | null
          }[] | null
        }[] | null
      }> = []

      if (itemRankPairs.length > 0) {
        // Build OR conditions for each item/rank pair
        const orConditions = itemRankPairs
          .map((pair: { itemId: string; rank: number }) => `and(loot_item_id.eq.${pair.itemId},rank.eq.${pair.rank})`)
          .join(',')

        const { data: batchedSubmissions } = await supabase
          .from('loot_submission_items')
          .select(`
            loot_item_id,
            rank,
            submission:loot_submissions!inner (
              id,
              character_id,
              guild_id,
              status,
              character:characters (
                id,
                name,
                class:wow_classes (
                  color_hex
                )
              )
            )
          `)
          .or(orConditions)
          .eq('submission.guild_id', activeGuild.id)
          .eq('submission.status', 'approved')
          .is('removed_at', null)

        allSameRankSubmissions = (batchedSubmissions || []) as typeof allSameRankSubmissions

        // Leave out tied raiders without an active membership in this guild
        // (GH #326). A failed lookup empties the tie rows for this load
        // rather than showing an unfiltered list; it never reaches the
        // outer catch or shows a toast.
        const tieCharacterIds = new Set<string>()
        for (const sub of allSameRankSubmissions) {
          const submission = Array.isArray(sub.submission) ? sub.submission[0] : sub.submission
          const subCharacterId = submission?.character_id
          if (subCharacterId && subCharacterId !== characterId) tieCharacterIds.add(subCharacterId)
        }
        if (tieCharacterIds.size > 0) {
          try {
            departedTieIds = new Set(
              await findInvalidCharacterIds(supabase, activeGuild.id, [...tieCharacterIds]),
            )
          } catch (err) {
            console.error('Dashboard ties: membership check failed:', err)
            allSameRankSubmissions = []
          }
        }
      }

      // Group submissions by item_id for quick lookup
      const submissionsByItem = new Map<string, typeof allSameRankSubmissions>()
      for (const sub of allSameRankSubmissions) {
        const existing = submissionsByItem.get(sub.loot_item_id) || []
        existing.push(sub)
        submissionsByItem.set(sub.loot_item_id, existing)
      }

      for (const item of filteredItems) {
        // Skip items already received (matched by wowhead_id for cross-tier awards);
        // a need is skipped only when that need was awarded (D-19)
        const itemKey = itemIdentityKey(item)
        if (itemKey != null && receivedIdentityKeys.has(itemKey)) continue

        // Use the character's best (highest) rank for this item — see comment
        // above bestRankByItemId.
        const charRank = bestRankByItemId.get(item.id)

        if (charRank !== undefined) {
          // Get same-rank submissions from our batched results
          const sameRankSubmissions = submissionsByItem.get(item.id) || []

          // Filter out current character and build tied characters list.
          // Team filtering is applied at render time so it responds to
          // teamCharacterIds loading without re-running this query.
          const tiedCharacters: TiedCharacter[] = sameRankSubmissions
            .filter(sub => {
              const submission = Array.isArray(sub.submission) ? sub.submission[0] : sub.submission
              if (submission?.character_id === characterId) return false
              return isActiveCompetitor(submission?.character_id, departedTieIds, characterId)
            })
            .map(sub => {
              const submission = Array.isArray(sub.submission) ? sub.submission[0] : sub.submission
              const char = Array.isArray(submission?.character)
                ? submission.character[0]
                : submission?.character
              const classInfo = Array.isArray(char?.class) ? char.class[0] : char?.class

              return {
                character_id: submission?.character_id || '',
                name: char?.name || 'Unknown',
                class_color: classInfo?.color_hex || '#ffffff'
              }
            })

          // Calculate loot score for this item (now includes priority bonus — was hardcoded 0 before)
          const specName = activeCharacter?.spec?.name || null
          const className = activeCharacter?.class?.name || null
          let itemSpecRoles: string[] = []
          if (specName && className) {
            const fullSpecName = className === specName ? className : `${specName} ${className}`
            itemSpecRoles = getSpecRoles(fullSpecName)
          }
          const itemScoreResult = computeScore({
            itemRank: charRank,
            character: {
              characterId,
              specId: activeCharacter?.spec?.id || null,
              specRoles: itemSpecRoles,
              guildRank: characterRole,
              membershipStatus,
            },
            attendance: { score: attendanceScore },
            config: (savedGuildSettings || {}) as Parameters<typeof computeScore>[0]['config'],
            itemPriority: prioritiesMap[item.id] || null,
            timesPassed: blpData[item.id] || 0,
            donationBonus: donationBonusForChar,
            asOfDate: todayStr,
          })
          const lootScore = itemScoreResult.total

          priorityItems.push({
            item_id: item.id,
            item_name: item.name,
            wowhead_id: item.wowhead_id,
            character_name: activeCharacter?.name || '',
            character_id: characterId,
            rank: charRank,
            loot_score: lootScore,
            tied_characters: tiedCharacters,
            classification: item.classification || 'Unlimited',
            boss_name: item.boss_name,
            raid_tier_id: item.raid_tier_id,
            is_loot_council: item.is_loot_council,
            kind: item.kind,
            need_key: item.need_key,
          })
        }
      }

      // D-28: a Discovery list fans each need out over every tier, so group
      // the rows first. The top-five cut below then runs over lines, and five
      // different needs fill five lines instead of one need taking three. A
      // need line scores as its best tier row; item rows pass through in
      // their original order, so a Known raider's list is unchanged.
      const priorityLines = toNeedLines(priorityItems, needTierContext.listTierIds, needTierContext.tierNameById)
        .map((line): LootPriorityItem => {
          if (line.type === 'item') return line.row
          const best = bestScoringRow(line.rows, (row) => row.loot_score) ?? line.rows[0]
          return { ...best, need_suffix: line.suffix }
        })

      // Sort by loot score (HIGHEST score = highest priority) and take top 5
      const topPriority = priorityLines
        .sort((a, b) => b.loot_score - a.loot_score)
        .slice(0, 5)

      setLootPriority(topPriority)

      // Hoist computed values to widget state
      // Score explanation from the engine (contract-driven)
      // Interest is that of the number 1 pick still on the list: the widget has no
      // item context, and rank 50 is the pick that reads "your number 1 pick".
      setScoreExplanation(
        baseScoreInput
          ? buildOverviewScoreExplanation(baseScoreInput, topPickRank(priorityItems.map(item => item.rank)), widgetDecimalPlaces)
          : null
      )

      // BLP range is item-dependent (varies across the player's list), so computed separately
      const blpValues = Object.values(blpData).map(tp => calculateBadLuckBonus(tp, (savedGuildSettings || {}) as Parameters<typeof calculateBadLuckBonus>[1]))
      setBlpInfo({
        enabled: !!savedGuildSettings?.blp_enabled,
        range: savedGuildSettings?.blp_enabled && blpValues.length > 0
          ? { min: Math.min(...blpValues), max: Math.max(...blpValues) }
          : null
      })

      // Competition data
      setCompetitionData(competitionMap)

      // Quick Win 1: Attendance trend sparkline (weekly breakdown)
      if (savedDeduplicatedRaidEvents.length > 0 && savedAttendanceRecords.length > 0) {
        const attendedIds = new Set(
          savedAttendanceRecords.filter(r => r.attended).map(r => r.raid_event_id)
        )
        const weekMap = new Map<string, { total: number; attended: number }>()
        for (const event of savedDeduplicatedRaidEvents) {
          const d = parseDate(event.raid_date)
          const weekKey = getISOWeekKey(d)
          const entry = weekMap.get(weekKey) || { total: 0, attended: 0 }
          entry.total++
          if (attendedIds.has(event.id)) entry.attended++
          weekMap.set(weekKey, entry)
        }
        const sorted = [...weekMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))
        const last8 = sorted.slice(-8)
        setAttendanceTrend(last8.map(([, v]) => v.total > 0 ? v.attended / v.total : 0))
      } else {
        setAttendanceTrend([])
      }

      // Quick Win 2: Loot efficiency
      setLootEfficiency(awardsRead ? countWonListItems(filteredItems, receivedIdentityKeys) : null)

      // Quick Win 3: Per-item BLP data for highlights
      if (savedGuildSettings?.blp_enabled && Object.keys(blpData).length > 0) {
        const blpMap: Record<string, { timesPassed: number; bonus: number }> = {}
        for (const [itemId, tp] of Object.entries(blpData)) {
          const bonus = calculateBadLuckBonus(tp, (savedGuildSettings || {}) as unknown as Parameters<typeof calculateBadLuckBonus>[1])
          if (bonus > 0) {
            blpMap[itemId] = { timesPassed: tp, bonus }
          }
        }
        setItemBlpData(blpMap)
      } else {
        setItemBlpData({})
      }

      // Quick Win 4: Low-competition items (not in top 5, 0-1 competitors)
      setLowCompetitionItems(pickLowCompetitionItems(filteredItems, {
        shownItemIds: new Set(topPriority.map(p => p.item_id)),
        receivedIdentityKeys,
        competition: competitionMap,
      }))

    } catch (error) {
      console.error('Error loading loot priority:', error)
      showNotification('error', 'Couldn\'t load your loot priority. Try refreshing the page.')
    }
  }

  // Function to load received items (loot history)
  const loadReceivedItems = async (characterId: string) => {
    try {
      if (!characterId || !activeGuild) return

      const { data: historyData, error } = await supabase
        .from('loot_history')
        .select(`
          id,
          awarded_date,
          loot_item:loot_items (
            id,
            name,
            wowhead_id,
            kind,
            boss_name,
            classification
          ),
          raid_tier:raid_tiers (
            name
          )
        `)
        .eq('character_id', characterId)
        .eq('guild_id', activeGuild.id)
        .order('awarded_date', { ascending: false })
        .limit(5)

      if (error) {
        console.error('Error loading received items:', error)
        setReceivedItems([])
        return
      }

      if (!historyData || historyData.length === 0) {
        setReceivedItems([])
        return
      }

      type LootHistoryRow = {
        id: string
        awarded_date: string
        loot_item?: { name?: string; wowhead_id?: number | null; kind?: string | null; boss_name?: string; classification?: string } | null
        raid_tier?: { name?: string } | null
      }
      const transformedItems: ReceivedItem[] = (historyData as unknown as LootHistoryRow[]).map((h) => ({
        id: h.id,
        item_name: h.loot_item?.name || 'Unknown Item',
        // D-13: null for a need award so ItemLink renders a NeedLabel, never item=0
        wowhead_id: wowheadIdForDisplay(h.loot_item),
        boss_name: h.loot_item?.boss_name || 'Unknown Boss',
        classification: h.loot_item?.classification || 'Unlimited',
        awarded_date: h.awarded_date,
        raid_tier_name: h.raid_tier?.name || 'Unknown Tier'
      }))

      setReceivedItems(transformedItems)
    } catch (error) {
      console.error('Error loading received items:', error)
      showNotification('error', 'Couldn\'t load your received items. Try refreshing the page.')
      setReceivedItems([])
    }
  }

  // Dynamic contextual subtitle for the overview greeting
  // Memoized, deterministic subtitle — avoids flicker as data loads in.
  // Picks the highest-priority contextual line rather than rolling randomly.
  // NOTE: must be called unconditionally (before any early return) to satisfy
  // the rules of hooks.
  const contextualSubtitle = useMemo(() => {
    const charName = activeCharacter?.name || 'adventurer'

    // Priority 1: Raid night imminent
    if (nextRaidDates.length > 0) {
      // Calendar days, not hours: counting hours to midnight said "today" the day before a raid.
      const line = raidNightLine(daysUntilRaid(nextRaidDates[0], todayInTimezone(raidTimezone)))
      if (line) return line
    }

    // Priority 2: Deadline approaching
    if (lootListDeadline) {
      const deadline = new Date(lootListDeadline)
      const diffDays = Math.ceil((deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      if (diffDays > 0 && diffDays <= 3) {
        return `Loot List deadline in ${diffDays} day${diffDays === 1 ? '' : 's'}.`
      }
    }

    // Priority 3: Officer actions waiting
    if (pendingReviewCount > 0) {
      return `${pendingReviewCount} submission${pendingReviewCount === 1 ? '' : 's'} waiting for review.`
    }

    // Priority 4: #1 priority item
    if (lootPriority.length > 0) {
      return `#1 priority: ${lootPriority[0].item_name}`
    }

    // Priority 5: Items received
    if (receivedItems.length > 0) {
      return `${receivedItems.length} item${receivedItems.length === 1 ? '' : 's'} received this tier. Keep it up.`
    }

    return `Viewing loot for ${charName}`
  }, [activeCharacter?.name, nextRaidDates, raidTimezone, lootListDeadline, pendingReviewCount, lootPriority, receivedItems.length])

  // Show welcome screen if no active guild (after loading completes)
  // Dev preview: ?welcome=true forces the welcome screen for testing
  const forceWelcome = process.env.NODE_ENV === 'development' && searchParams.get('welcome') === 'true'
  if ((!guildLoading && !activeGuild) || forceWelcome) {
    return <WelcomeScreen />
  }

  // Hero section (greeting + character card) can render as soon as guild context is ready.
  // Dashboard data sections below the hero wait for the full data load.
  const heroReady = !guildLoading && !!activeGuild
  // loading only clears once the raid_tiers query for the active expansion
  // has resolved (see loadData), so this never flips before tiers are known.
  const raidTierStatus: RaidTierStatus = loading ? 'loading' : noRaidTiers ? 'none' : 'available'
  const hideRaidCards = hidesRaidDependentCards(getGuildGame(activeGuild), raidTierStatus)
  const dataLoading = loading || guildLoading
  // D-14: nudge a raider with no submitted Discovery list. The status counts as
  // loaded only for this guild and character, so nothing flashes while it loads.
  const showSetYourFive = heroReady && !!activeCharacter && !hideRaidCards && shouldShowSetYourFiveCard({
    hasDiscoveryTier: listStatus?.hasDiscoveryTier ?? false,
    statusLoaded: listStatus !== null && listStatus.key === `${activeGuild?.id}:${activeCharacter?.id}`,
    statusError: listStatus?.statusError ?? false,
    submissionStatus: listStatus?.submissionStatus ?? null,
  })

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 font-poppins">
      {/* Header - Always visible but stable during loading */}
      <div>
        {!heroReady || !greeting || !greetingName ? (
          // Server-rendered fallback if provided (LCP target), otherwise the
          // generic placeholder. Same markup on SSR + first client render.
          serverHeading ?? <Heading level={1} emblem="campfire-pot">Welcome back!</Heading>
        ) : (
          <Heading level={1} emblem="campfire-pot">
            {greeting[0]}<span style={{ color: classTextColor(activeCharacter?.class?.color_hex) }}>{greetingName}</span>{greeting[1]}
          </Heading>
        )}
        {/* The subtitle depends on the dashboard data: one line of bone, the
            same as DashboardContentSkeleton's, until it's known */}
        {!heroReady || (activeCharacter && insightsLoading) || (!activeCharacter && !activeGuild) ? (
          <SkeletonText className="mt-1 w-[42%] max-w-md text-base" />
        ) : (
          <p className="text-muted-foreground mt-1 text-base">
            {activeCharacter ? contextualSubtitle : `Welcome back to ${activeGuild?.name}`}
          </p>
        )}
        {(characterTeams.length > 0 || (activeCharacter && raidTiers.length > 0)) && (
          <div className="flex items-center gap-2 flex-wrap mt-4">
            {characterTeams.map(team => (
              <Card
                key={team.id}
                className="inline-flex items-center gap-2 h-7 px-3"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-border/50 shrink-0"
                  style={{ backgroundColor: team.color_hex }}
                />
                <span className="text-xs text-foreground">{team.name}</span>
              </Card>
            ))}
            {activeCharacter && raidTiers.length > 0 && (() => {
              const phases = [...new Set(raidTiers.map(t => t.phase).filter((p): p is number => p != null))].sort((a, b) => a - b)
              if (phases.length === 0) return null

              const phaseStatus: Record<number, string | undefined> = {}
              for (const sub of allSubmissions) {
                // Newest first, so an older list never hides the current one.
                if (sub.phase != null) phaseStatus[sub.phase] ??= sub.status
              }

              const statusTextColor = (status?: string) => {
                if (status === 'approved') return 'text-success'
                if (status === 'pending') return 'text-yellow-500'
                if (status === 'rejected' || status === 'needs_revision') return 'text-destructive'
                return 'text-muted-foreground'
              }

              const statusLabel = (status?: string) => {
                if (status === 'approved') return 'Approved'
                if (status === 'pending') return 'Pending'
                if (status === 'rejected' || status === 'needs_revision') return 'Revise'
                if (status === 'draft') return 'Draft'
                return 'Not started'
              }

              return (
                <>
                  {phases.map(phase => {
                    const tiersInPhase = raidTiers.filter(t => t.phase === phase)
                    const iconTier = tiersInPhase[0]
                    const tierNames = tiersInPhase.map(t => t.name).join(', ')
                    const status = phaseStatus[phase]

                    return (
                      <button
                        key={phase}
                        onClick={() => router.push(`/loot-list?phase=${phase}`)}
                        className="inline-flex items-center gap-2 min-h-7 max-w-full py-0.5 pl-1.5 pr-3 rounded-2xl text-left border border-border bg-background-elevated hover:border-accent/40 transition-colors cursor-pointer"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-accent/20 text-accent text-11 font-bold shrink-0">P{phase}</span>
                        {iconTier && (
                          <img
                            src={getRaidIcon(iconTier.name, getGuildGame(activeGuild))}
                            alt=""
                            className="w-4 h-4 rounded border border-border/50 shrink-0"
                          />
                        )}
                        {/* A phase can hold several raids, so the names wrap inside the pill on a phone. */}
                        <span className="min-w-0 text-xs text-foreground">{tierNames}</span>
                        {/* After a failed read the status is unknown, not "Not started". */}
                        {!listsFailed && (
                          <>
                            <span className="text-xs text-muted-foreground/60" aria-hidden="true">·</span>
                            <span className={`text-xs shrink-0 ${statusTextColor(status)}`}>{statusLabel(status)}</span>
                          </>
                        )}
                      </button>
                    )
                  })}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push('/loot-list')}
                    className="h-7 px-3 text-xs rounded-full"
                  >
                    View all lists
                  </Button>
                </>
              )
            })()}
          </div>
        )}
      </div>

      {showSetYourFive && <SetYourFiveCard />}

      {/* Resubmit nudge: lists the raider edited-after-submit or that officers
          sent back. Officers can't act until they're resubmitted (GH #123). */}
      {resubmitCount > 0 && (
        <Alert variant="warning" className="flex items-center gap-3">
          <HugeiconsIcon icon={AlertCircleIcon} size={18} className="shrink-0" />
          <AlertDescription className="flex-1 text-foreground">
            You have {resubmitCount} loot {resubmitCount === 1 ? 'list' : 'lists'} that{' '}
            {resubmitCount === 1 ? "isn't submitted" : "aren't submitted"}. Officers can&apos;t see{' '}
            {resubmitCount === 1 ? 'it' : 'them'} until you resubmit.
          </AlertDescription>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push('/loot-list')}
            className="shrink-0"
          >
            Review lists
          </Button>
        </Alert>
      )}

      {/* Officer banner: unconverted Feral Druids in guild */}
      {heroReady && hasPermission('manage_loot') && activeGuild && (
        <GuardianConversionBanner guildId={activeGuild.id} />
      )}

      {/* Setup guide for new guild admins */}
      {heroReady && hasPermission('manage_settings') && activeGuild && (
        <SetupGuide
          guildId={activeGuild.id}
          guildName={activeGuild.name}
          guildIconUrl={activeGuild.icon_url}
          hasExpansion={!!activeGuild.active_expansion_id}
          raidTierStatus={raidTierStatus}
        />
      )}

      {/* While the guild loads, the body of DashboardContentSkeleton (this
          route's loading.tsx), so the hand-over doesn't swap shapes */}
      {guildLoading ? <DashboardDataSkeleton label="Loading your dashboard" /> : (
        <>
          {/* Error Message (e.g., no expansion set) */}
          {error && (
            <div className="bg-background-elevated border border-accent/30 rounded-xl p-6">
              <div className="flex items-start gap-3">
                <div className="text-accent mt-0.5">&#x26A0;&#xFE0F;</div>
                <div className="flex-1">
                  <p className="text-foreground font-semibold text-base">Action required</p>
                  <p className="text-muted-foreground text-sm mt-1">{error}</p>
                  {hasPermission('manage_settings') && (
                    <Button className="mt-3" onClick={() => router.push('/guild-settings')}>
                      Manage expansions
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Create Character CTA - Show when no active character */}
          {!activeCharacter && (
            <Card
              onClick={() => setShowCreateCharacterModal(true)}
              className="p-6 hover:border-accent/50 transition-colors cursor-pointer"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-16 h-16 bg-muted border border-border-strong rounded-full flex items-center justify-center flex-shrink-0">
                  <HugeiconsIcon icon={Add01Icon} size={32} className="text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <h2 className="text-20 sm:text-24 font-bold text-foreground">
                    Create your first character
                  </h2>
                  <p className="text-muted-foreground text-sm mt-1">
                    Add a character to start submitting loot lists and tracking your priority
                  </p>
                </div>
                <Button className="w-full sm:w-auto">
                  Create character
                </Button>
              </div>
            </Card>
          )}

          {/* No raid tiers yet for the active expansion (e.g. a new
              expansion such as WoW Forever, or every current tier disabled) */}
          {noRaidTiers && !error && (
            <NoRaidsEmptyState game={getGuildGame(activeGuild)} />
          )}

          {/* Insights: load progressively (don't block stats above) */}
          {insightsLoading ? (
            activeCharacter && !dataLoading && !hideRaidCards ? <DashboardDataSkeleton label="Loading your dashboard" /> : null
          ) : (
          <>

          {/* Insights Row */}
          {!hideRaidCards && activeCharacter && (scoreExplanation || attendanceData) && (
            <div className={`grid grid-cols-1 ${trialData?.isTrial ? 'md:grid-cols-3' : 'md:grid-cols-2 lg:grid-cols-3'} gap-4`}>
              {/* Widget 1: Score Breakdown (contract-driven from explainScore) */}
              {scoreExplanation && (
                <Card className="p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <HugeiconsIcon icon={AnalyticsUpIcon} size={18} className="text-accent" />
                    <h3 className="text-15 font-semibold text-foreground">Score breakdown</h3>
                  </div>
                  <ScoreSplit
                    variant="tiles"
                    standing={scoreExplanation.standing}
                    interest={scoreExplanation.interest}
                    total={scoreExplanation.total}
                    decimalPlaces={decimalPlaces}
                    totalLabel="Total for your number 1 pick"
                    className="mb-4"
                  />
                  <div className="space-y-2.5">
                    {scoreExplanation.lines
                      .filter(line => line.key !== 'itemRank' && line.key !== 'badLuckBonus')
                      .map(line => {
                        const contextLabel = line.key === 'rankModifier' && line.context?.rankName
                          ? ` (${line.context.rankName})`
                          : line.key === 'roleBonus' && line.context?.matchedRole
                            ? ` (${getRoleDisplayName(line.context.matchedRole as Role)})`
                            : ''

                        return (
                          <div key={line.key} className="flex items-center justify-between">
                            <span className="text-13 text-foreground-secondary inline-flex items-center gap-1.5">
                              {line.label}
                              {contextLabel && <span className="text-muted-foreground">{contextLabel}</span>}
                              <InfoTooltip content={line.detail} />
                            </span>
                            <span className={`text-13 font-medium tabular-nums ${line.value >= 0 ? 'text-foreground' : 'text-destructive'}`}>
                              {line.value >= 0 ? '+' : ''}{line.value.toFixed(decimalPlaces)}
                            </span>
                          </div>
                        )
                      })}
                    {/* The tiles say the lines are standing, so the old base score note is gone;
                        the BLP note stays because that line is left out of the list above. */}
                    {blpInfo.enabled && (
                      <div className="border-t border-border pt-2 mt-2">
                        <p className="text-11 text-muted-foreground inline-flex items-center gap-1">
                          BLP applied per item
                          <InfoTooltip content="Bad luck protection varies per item. When loot is awarded through raid tracking and you don't win, your BLP for that item increases. Resets when you receive it." />
                        </p>
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {/* Widget 2: Attendance Snapshot */}
              {attendanceData && (
                <Card className="p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <HugeiconsIcon icon={CheckmarkCircle01Icon} size={18} className="text-accent" />
                    <h3 className="text-15 font-semibold text-foreground">Attendance</h3>
                  </div>
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="text-28 font-bold text-foreground leading-none">{attendanceData.percentage}%</span>
                    <span className="text-13 text-foreground-secondary">{attendanceData.attended} of {attendanceData.total} raids</span>
                  </div>
                  {attendanceData.bestTeam && (
                    <p className="text-11 text-muted-foreground break-words">With {attendanceData.bestTeam}, your best team</p>
                  )}
                  {/* Progress bar */}
                  <div className="w-full h-2 bg-muted rounded-full mt-3 overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(attendanceData.percentage, 100)}%` }}
                    />
                  </div>
                  {/* Attendance trend sparkline */}
                  {attendanceTrend.length >= 2 && (
                    <div className="mt-3 flex items-center gap-2">
                      <svg viewBox="0 0 100 24" className="w-full h-6" preserveAspectRatio="none">
                        <polyline
                          points={attendanceTrend.map((v, i) => `${(i / (attendanceTrend.length - 1)) * 100},${24 - v * 20 - 2}`).join(' ')}
                          fill="none"
                          stroke="hsl(var(--accent))"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className="text-11 text-muted-foreground whitespace-nowrap flex-shrink-0">
                        {attendanceTrend.length}w
                      </span>
                    </div>
                  )}
                  {attendanceData.tierInfo && (
                    <p className="text-11 text-muted-foreground mt-2 tabular-nums">
                      {attendanceData.tierInfo.raidsNeeded > 0
                        ? `${attendanceData.tierInfo.raidsNeeded} more raid${attendanceData.tierInfo.raidsNeeded !== 1 ? 's' : ''} to reach ${attendanceData.tierInfo.nextTier} tier (+${attendanceData.tierInfo.nextBonus.toFixed(decimalPlaces)})`
                        : `${attendanceData.tierInfo.current} tier`}
                    </p>
                  )}
                  {/* Missed raids breakdown */}
                  {attendanceData.missedRaids && attendanceData.missedRaids.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <p className="text-11 font-semibold text-muted-foreground mb-2">Missed raids</p>
                      <div className="space-y-1">
                        {attendanceData.missedRaids.map((r, i) => {
                          // Words come from Attendance's list. No warning yellow as text: it is 1.98:1 on a light card.
                          const quiet: Partial<Record<RaidState, string>> = {
                            late: 'text-foreground-secondary',
                            benched: 'text-muted-foreground',
                            excused: 'text-muted-foreground',
                          }
                          const state = (r.status in RAID_STATES ? r.status : 'empty') as RaidState
                          const info = { label: RAID_STATES[state].label, color: quiet[state] ?? 'text-destructive' }
                          const [y, m, d] = r.date.split('-').map(Number)
                          const date = new Date(y, m - 1, d)
                          const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                          const dayStr = date.toLocaleDateString('en-US', { weekday: 'short' })
                          return (
                            <div key={i} className="flex items-center justify-between text-11">
                              <span className="text-foreground-secondary">{dayStr} {dateStr}</span>
                              <span className={info.color}>{info.label}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {attendanceData.total === 0 && (
                    <p className="text-11 text-muted-foreground mt-2">No raids count toward attendance yet</p>
                  )}
                </Card>
              )}

              {/* Widget 3: Trial Progress (conditional) OR Widget 4: Upcoming Raids */}
              {trialData?.isTrial ? (
                <Card className="p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <HugeiconsIcon icon={Shield01Icon} size={18} className="text-warning" />
                    <h3 className="text-15 font-semibold text-foreground">Trial progress</h3>
                  </div>
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="text-28 font-bold text-foreground leading-none">
                      Week {trialData.weeksCompleted}
                    </span>
                    <span className="text-13 text-foreground-secondary">of {trialData.weeksRequired}</span>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full h-2 bg-muted rounded-full mt-3 overflow-hidden">
                    <div
                      className="h-full bg-warning rounded-full transition-all duration-500"
                      style={{ width: `${Math.min((trialData.weeksCompleted / trialData.weeksRequired) * 100, 100)}%` }}
                    />
                  </div>
                  <p className="text-11 text-muted-foreground mt-2">
                    {trialData.autoPromote
                      ? trialData.weeksCompleted >= trialData.weeksRequired
                        ? 'Eligible for promotion'
                        : `Auto-promote after ${trialData.weeksRequired} weeks`
                      : 'Promotion at officer discretion'}
                  </p>
                </Card>
              ) : (
                <Card className="p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <HugeiconsIcon icon={Calendar03Icon} size={18} className="text-accent" />
                    <h3 className="text-15 font-semibold text-foreground">Next raid</h3>
                  </div>
                  {nextRaidDates.length > 0 ? (
                    <div className="space-y-2">
                      {nextRaidDates.map((date, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-accent/10 rounded-lg flex flex-col items-center justify-center flex-shrink-0">
                            <span className="text-11 font-medium text-accent leading-none">
                              {date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
                            </span>
                            <span className="text-16 font-bold text-foreground leading-tight">
                              {date.getDate()}
                            </span>
                          </div>
                          <span className="text-13 text-foreground-secondary">
                            {date.toLocaleDateString(undefined, { weekday: 'long' })}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-13 text-muted-foreground">No raid schedule set</p>
                  )}
                </Card>
              )}
            </div>
          )}

          {/* Loot Priority and Received Items Grid */}
          {!hideRaidCards && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Next in Line - Top Items */}
            <Card className="p-4 sm:p-6">
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <HugeiconsIcon icon={Award01Icon} size={28} className="text-accent flex-shrink-0 sm:hidden" />
                <HugeiconsIcon icon={Award01Icon} size={32} className="text-accent flex-shrink-0 hidden sm:block" />
                <div>
                  <h2 className="text-20 sm:text-24 font-bold text-foreground">Next in line</h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 sm:mt-1">Your highest priority items</p>
                </div>
              </div>
              {rankingsHeld ? (
                <EmptyState
                  art="crayons"
                  title="Rankings are hidden until the deadline"
                  description={rankingsHeld.opensAt
                    ? `Your list is approved. See where you rank after ${formatMoment(rankingsHeld.opensAt)}.`
                    : "Your list is approved. Your officers haven't set a deadline yet."}
                  size="compact"
                />
              ) : lootPriority.length === 0 ? (
                <EmptyState
                  art="crayons"
                  title="No priority items yet"
                  description={`Submit your Loot List and get it approved to see where you rank.${lootListDeadline ? ` Deadline: ${new Date(lootListDeadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.` : ''}`}
                  size="compact"
                  action={{ label: "Create my list", onClick: () => router.push('/loot-list'), variant: "primary" }}
                />
              ) : (
                <div className="space-y-2 sm:space-y-3">
                  {lootPriority.map((item, index) => (
                    <Card
                      variant="nested"
                      key={item.item_id}
                      onClick={() => {
                        const phase = raidTiers.find(t => t.id === item.raid_tier_id)?.phase
                        router.push(`/master-sheet?${phase != null ? `phase=${phase}&` : ''}item=${item.item_id}`)
                      }}
                      className="p-3 sm:p-4 hover:bg-muted transition-colors cursor-pointer"
                    >
                      <div className="flex items-start sm:items-center gap-3 sm:gap-4">
                        <div className="flex-shrink-0 w-8 h-8 sm:w-10 sm:h-10 bg-accent/20 rounded-full flex items-center justify-center mt-0.5 sm:mt-0">
                          <span className="text-accent font-bold text-sm sm:text-lg">#{index + 1}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mb-1 min-w-0">
                            <div className="min-w-0 flex-1">
                              <ItemLink name={item.item_name} wowheadId={item.wowhead_id} clickable={true} showIcon={true} />
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.need_suffix && (
                                <span className="text-xs text-muted-foreground flex-shrink-0 whitespace-nowrap">{item.need_suffix}</span>
                              )}
                              {item.is_loot_council && (
                                <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-accent/20 text-accent flex-shrink-0">Loot Council</span>
                              )}
                              {item.classification && item.classification !== 'Unlimited' && (
                                <span className="text-xs px-2 py-0.5 bg-accent/20 text-accent rounded-full border border-accent/30 flex-shrink-0 whitespace-nowrap">
                                  {item.classification}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-2 text-11 sm:text-xs text-muted-foreground flex-wrap">
                            <span className="truncate max-w-[100px] sm:max-w-none">{item.boss_name}</span>
                            {!item.is_loot_council && (
                              <>
                                <span>•</span>
                                <span className="font-semibold text-foreground tabular-nums">{item.loot_score.toFixed(decimalPlaces)}</span>
                              </>
                            )}
                            {!item.is_loot_council && itemBlpData[item.item_id] && (
                              <>
                                <span>•</span>
                                <span className="text-accent font-medium tabular-nums" title={`Passed ${itemBlpData[item.item_id].timesPassed} time${itemBlpData[item.item_id].timesPassed !== 1 ? 's' : ''}`}>
                                  +{itemBlpData[item.item_id].bonus.toFixed(decimalPlaces)} BLP
                                </span>
                              </>
                            )}
                          </div>
                          {!item.is_loot_council && (
                            <ListRankLine
                              rank={competitionData[item.item_id]?.userRank}
                              // If the user is on a raid team, list team members only
                              sameRank={teamCharacterIds
                                ? item.tied_characters.filter(c => teamCharacterIds.has(c.character_id))
                                : item.tied_characters}
                            />
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
              {/* Low-competition callout */}
              {lowCompetitionItems.length > 0 && (
                <div className="mt-4 bg-success/5 border border-success/20 rounded-xl p-4">
                  <p className="text-12 font-semibold text-success mb-2">Low competition on your list</p>
                  <div className="space-y-1.5">
                    {lowCompetitionItems.map(item => (
                      <div key={item.item_id} className="flex items-center justify-between min-w-0">
                        <div className="min-w-0 flex-1">
                          <ItemLink name={item.item_name} wowheadId={item.wowhead_id} clickable={true} showIcon={true} />
                        </div>
                        <span className="text-11 text-muted-foreground ml-2 flex-shrink-0">
                          {item.competitors === 0 ? 'No competition' : '1 other'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Recently Received Items */}
            <Card className="p-4 sm:p-6">
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <HugeiconsIcon icon={CheckmarkCircle01Icon} size={28} className="text-success flex-shrink-0 sm:hidden" />
                <HugeiconsIcon icon={CheckmarkCircle01Icon} size={32} className="text-success flex-shrink-0 hidden sm:block" />
                <div>
                  <h2 className="text-20 sm:text-24 font-bold text-foreground">Recently received</h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 sm:mt-1">
                    {lootEfficiency && lootEfficiency.total > 0
                      ? `Won ${lootEfficiency.received} of ${lootEfficiency.total} ${lootEfficiency.total === 1 ? 'item' : 'items'}`
                      : 'Your recent loot awards'}
                  </p>
                </div>
              </div>
              {receivedItems.length === 0 ? (
                <EmptyState
                  art="bags"
                  title="Nothing in your bags yet"
                  description="Awarded items show up here after raid night"
                  size="compact"
                  action={{ label: "View Master Sheet", onClick: () => router.push('/master-sheet'), variant: "outline" }}
                />
              ) : (
                <div className="space-y-2 sm:space-y-3">
                  {receivedItems.map((item) => (
                    <Card
                      key={item.id}
                      className="p-3 sm:p-4"
                    >
                      <div className="flex items-start sm:items-center gap-3 sm:gap-4">
                        <div className="flex-shrink-0 w-8 h-8 sm:w-10 sm:h-10 bg-success/20 rounded-full flex items-center justify-center mt-0.5 sm:mt-0">
                          <HugeiconsIcon icon={CheckmarkCircle01Icon} size={16} className="text-success sm:hidden" />
                          <HugeiconsIcon icon={CheckmarkCircle01Icon} size={20} className="text-success hidden sm:block" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mb-1 min-w-0">
                            <div className="min-w-0 flex-1">
                              <ItemLink name={item.item_name} wowheadId={item.wowhead_id} clickable={true} showIcon={true} />
                            </div>
                            {item.classification && item.classification !== 'Unlimited' && (
                              <span className="text-xs px-2 py-0.5 bg-success/20 text-success rounded-full border border-success/30 flex-shrink-0 whitespace-nowrap w-fit">
                                {item.classification}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-2 text-11 sm:text-xs text-muted-foreground flex-wrap">
                            <span className="truncate max-w-[120px] sm:max-w-none">{item.boss_name}</span>
                            <span>•</span>
                            <span className="truncate max-w-[100px] sm:max-w-none">{item.raid_tier_name}</span>
                            <span>•</span>
                            <span>{parseDay(item.awarded_date).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Card>
          </div>
          )}

          {/* Actions Needed - Current Character */}
          {actionsNeeded.filter(submission => !dismissedActions.has(submission.id)).length > 0 && (
            <Card className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4 sm:mb-6">
                <h2 className="text-20 sm:text-24 font-bold text-foreground">Actions needed</h2>
              </div>
              <div className="space-y-4">
                {actionsNeeded.filter(submission => !dismissedActions.has(submission.id)).map(submission => (
                  <Card
                    variant="nested"
                    key={submission.id}
                    className="p-4 hover:bg-muted transition-colors cursor-pointer"
                    onClick={() => router.push(submission.phase != null ? `/loot-list?phase=${submission.phase}` : '/loot-list')}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="font-semibold text-base"
                            style={{ color: classTextColor(submission.character.class?.color_hex) }}
                          >
                            {submission.character.name}
                          </span>
                          <span className="text-muted-foreground text-sm">•</span>
                          <span className="text-foreground text-sm">{submission.raid_tier.name}</span>
                          <StatusBadge status={submission.status as SubmissionStatus} />
                        </div>
                        <p className="text-muted-foreground text-sm mt-1">
                          {submission.status === 'draft'
                            ? 'Complete and submit your loot list'
                            : 'Address feedback and resubmit'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => handleDismissAction(e, submission.id)}
                          title="Dismiss"
                          aria-label="Dismiss"
                          className="hover:!bg-destructive/10 hover:text-destructive"
                        >
                          <HugeiconsIcon icon={Cancel01Icon} size={16} />
                        </Button>
                        <Button size="sm">
                          {submission.status === 'draft' ? 'Continue' : 'Revise'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </Card>
          )}

          </>
          )}

        </>
      )}

      {/* Create Character Modal */}
      <CreateCharacterModal
        isOpen={showCreateCharacterModal}
        onClose={() => setShowCreateCharacterModal(false)}
        suggestedName={activeCharacter?.name}
        required={!activeCharacter}
      />

      {/* Onboarding Modal for new users */}
      <OnboardingModal
        open={showOnboarding}
        onClose={handleCloseOnboarding}
        isOfficer={hasPermission('manage_loot')}
        canInvite={hasPermission('manage_settings')}
        guildName={activeGuild?.name}
        listMode={onboardingListMode(raidTiers)}
      />

      <AwardMoment awards={insightsLoading ? NO_AWARDS : receivedItems} characterName={activeCharacter?.name} />

      {/* Guardian Druid conversion prompt for Feral Druid players */}
      {showGuardianConversion && guardianSpecId && activeCharacter && (
        <GuardianConversionModal
          open={showGuardianConversion}
          onClose={() => setShowGuardianConversion(false)}
          characterId={activeCharacter.id}
          characterName={activeCharacter.name}
          guardianSpecId={guardianSpecId}
          onSpecChanged={refreshCharacters}
        />
      )}
    </div>
  )
}