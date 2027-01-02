import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { inflateRawSync } from 'zlib'
import type { ReactNode } from 'react'

import { GET as getAddonExport } from '@/app/api/addon/export-string/route'
import { GET as getAddonGuildData } from '@/app/api/addon/guild-data/route'
import { GET as getBotScore } from '@/app/api/bot/score/route'
import type { RaidDaysOverride, ScheduleHistoryEntry } from '@/domain/raid-team/types'
import { calculateAttendanceScore, getAttendanceWindowStart } from '@/domain/scoring'
import { parseDate, toDateString } from '@/utils/date'
import AttendanceContent from '../../(app)/attendance/components/AttendanceContent'
import LootSubmissionsContent from '../../(app)/loot-submissions/components/LootSubmissionsContent'
import MasterSheetContent from '../../(app)/master-sheet/components/MasterSheetContent'
import DashboardContent from '../../(app)/overview/components/DashboardContent'
import RaidTrackingPage from '../../(app)/raid-tracking/_client'

// The pages that scope by raid team, with the real hook. When the teams could
// not be read, none of them may act as if the guild had no teams.
//
// Aldra raids with Red, the default team. Borin raids with Blue.

type Row = Record<string, unknown>

const state = vi.hoisted(() => ({
  teams: 'ok' as 'ok' | 'failed' | 'none',
  tier: 'pro' as 'pro' | 'free',
  /** Each team's own raid days; null follows the guild's Tuesday and Thursday. */
  redDays: null as RaidDaysOverride | null,
  blueDays: null as RaidDaysOverride | null,
  /** Blue's raid days over time, saved when an officer changes them. */
  blueHistory: null as ScheduleHistoryEntry[] | null,
  /** Each team's own number of attendance weeks; null follows the guild's 4. */
  weeks: { red: null, blue: null } as Record<'red' | 'blue', number | null>,
  query: '',
  /** The earliest raid day each read of the raids asked for. */
  raidsFrom: [] as unknown[],
  /** Whether a read of the raids also gives back the ones before that day. */
  keepOlderRaids: false,
  listeners: new Set<() => void>(),
}))

vi.mock('@/app/contexts/GuildContext', async () => {
  const { toDateString } = await import('@/utils/date')
  const start = new Date()
  start.setDate(start.getDate() - 14)
  const value = {
    user: { id: 'user-a' },
    isOfficer: true,
    activeGuild: {
      id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1', created_at: '2026-01-01',
      get subscription_tier() { return state.tier },
    },
    activeCharacter: { id: 'char-a', name: 'Aldra', class: null },
    currentExpansion: {
      expansion_id: 'exp-1', expansion_name: 'Classic', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4,
      // The local day, as the pages read it. A UTC day is already tomorrow on a US evening.
      raid_start_date: toDateString(start),
    },
    loading: false,
    hasPermission: () => true,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/ExpansionContext', async () => {
  const { createContext } = await import('react')
  const value = { guildExpansions: [] }
  return { useExpansionData: () => value, ExpansionDataContext: createContext(undefined) }
})
vi.mock('@/app/components/CreateCharacterModal', () => ({ CreateCharacterModal: () => null, default: () => null }))
vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})
vi.mock('@/app/components/ExpansionGuard', () => ({ ExpansionGuard: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn(), usePagePerf: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/lib/loot/tier-need-rows', () => ({ fetchTierNeedRows: async () => [] }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('next/dynamic', async () => {
  const { lazy, Suspense } = await import('react')
  return {
    default: (loader: () => Promise<unknown>) => {
      const Loaded = lazy(async () => {
        const loaded = await loader()
        return (typeof loaded === 'function' ? { default: loaded } : loaded) as { default: React.ComponentType<object> }
      })
      const Dynamic = (props: object) => <Suspense fallback={null}><Loaded {...props} /></Suspense>
      return Dynamic
    },
  }
})
vi.mock('next/navigation', async () => {
  const { useMemo, useSyncExternalStore } = await import('react')
  const router = {
    push: vi.fn(),
    replace: (url: string) => {
      state.query = url.split('?')[1] ?? ''
      state.listeners.forEach(listener => listener())
    },
  }
  const subscribe = (listener: () => void) => {
    state.listeners.add(listener)
    return () => { state.listeners.delete(listener) }
  }
  return {
    useRouter: () => router,
    usePathname: () => '/page',
    useSearchParams: () => {
      const query = useSyncExternalStore(subscribe, () => state.query)
      return useMemo(() => new URLSearchParams(query), [query])
    },
  }
})

// The bot and the addon read the same made-up guild.
vi.mock('next/server', () => ({
  NextResponse: { json: (body: unknown, init?: { status?: number }) => ({ status: init?.status ?? 200, json: async () => body }) },
}))
vi.mock('@/utils/supabase/service-role', async () => {
  const { createClient } = await import('@/utils/supabase/client')
  return { createServiceRoleClient: createClient }
})
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: async () => ({ user: { id: 'user-a' }, error: null }) }))
vi.mock('@/utils/server-roles', () => ({ verifyOfficerPermissions: async () => ({ hasPermission: true }) }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))

const WEDNESDAY = 3
const today = toDateString(new Date())
/** The local day this many days before today. Steps whole days, so a daylight-saving change never moves it. */
const localDaysAgo = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return toDateString(date)
}
const mage = { name: 'Mage', color_hex: '#3FC7EB' }
const list = (id: string, name: string) => ({
  id: `list-${id}`, status: 'pending', resubmission_count: 0, submitted_at: '2026-12-01T00:00:00Z', review_notes: null,
  character_id: `char-${id}`, expansion_id: 'exp-1', phase: 1, character: { name, class: mage },
})
const settings = { guild_id: 'guild-1', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4, rolling_attendance_weeks: 4 }
// Yesterday here is never after the guild's today, which the pages read raids up to.
const yesterday = toDateString(new Date(Date.now() - 86_400_000))
const events = [
  { id: 'event-red', raid_date: yesterday, is_skipped: false, is_bonus: true, raid_team_id: 'red' },
  { id: 'event-blue', raid_date: yesterday, is_skipped: false, is_bonus: true, raid_team_id: 'blue' },
]
const expansion = { id: 'exp-1', name: 'Classic', current_phase: 1, phase_groups: null, raid_start_date: null }
const tables: Record<string, Row | Row[]> = {
  user_active_characters: { active_character_id: 'char-a', active_guild_id: 'guild-1' },
  characters: { id: 'char-a', name: 'Aldra', class: mage },
  character_guild_memberships: { role: 'Member', joined_at: null },
  guild_settings: settings,
  guilds: { active_expansion_id: 'exp-1' },
  expansions: expansion,
  raid_tiers: [{
    id: 'tier-1', name: 'Molten Core', phase: 1, is_active: true, is_guild_active: true, master_sheet_visible: true,
    expansion: { id: 'exp-1', name: 'Classic' },
  }],
  loot_items: [{ id: 'item-1', name: 'Test Blade', boss_name: 'Boss', item_slot: 'Neck', wowhead_id: 1, raid_tier_id: 'tier-1', kind: 'item' }],
  loot_submissions: [list('a', 'Aldra'), list('b', 'Borin')],
  raid_events: events,
  raid_team_members: [{ character_id: 'char-a', raid_team_id: 'red' }, { character_id: 'char-b', raid_team_id: 'blue' }],
}

vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    let rows: unknown = null
    let teamColumns = '*'
    const read = () => {
      if (table !== 'raid_teams') return { data: rows, error: null }
      if (state.teams === 'failed') return { data: null, error: { message: 'boom' } }
      const teams: Row[] = state.teams === 'none' ? [] : [{ id: 'red', name: 'Red', is_default: true, raid_days_override: state.redDays, rolling_weeks_override: state.weeks.red }, { id: 'blue', name: 'Blue', is_default: false, raid_days_override: state.blueDays, schedule_history: state.blueHistory, rolling_weeks_override: state.weeks.blue }]
      const columns = teamColumns.split(',').map(column => column.trim())
      return { data: teams.map(team => teamColumns === '*' ? team : Object.fromEntries(columns.map(column => [column, team[column]]))), error: null }
    }
    rows = tables[table] ?? []
    const filter = (keep: (row: Row) => boolean) => { if (Array.isArray(rows)) rows = rows.filter(keep) }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'neq', 'gte', 'lte', 'lt', 'is', 'not', 'or', 'order', 'range', 'limit']) chain[method] = () => chain
    chain.single = chain.maybeSingle = () => { if (Array.isArray(rows)) rows = rows[0] ?? null; return chain }
    // The bot names the settings it reads. One it leaves out has to be missing here too, or it scores by a default unnoticed.
    if (table === 'guild_settings') chain.select = (list: string) => {
      const columns = list.split(',').map(column => column.trim())
      if (list !== '*') rows = Object.fromEntries(Object.entries(rows as Row).filter(([column]) => columns.includes(column)))
      return chain
    }
    // A Free guild's pages leave a team's own weeks out of the read.
    if (table === 'raid_teams') chain.select = (list: string) => { teamColumns = list; return chain }
    if (table === 'raid_events') chain.gte = (column: string, value: string) => {
      state.raidsFrom.push(value)
      if (!state.keepOlderRaids) filter(row => !(column in row) || String(row[column]) >= value)
      return chain
    }
    // A read of only so many raids gets the newest ones.
    if (table === 'raid_events') chain.limit = (count: number) => {
      rows = [...rows as Row[]].sort((a, b) => String(b.raid_date).localeCompare(String(a.raid_date))).slice(0, count)
      return chain
    }
    // The addon leaves out the reset week in progress by this bound alone.
    if (table === 'raid_events') chain.lte = (column: string, value: string) => { filter(row => !(column in row) || String(row[column]) <= value); return chain }
    chain.eq = (column: string, value: unknown) => { filter(row => !(column in row) || row[column] === value); return chain }
    // The one `or` that decides which raids are scored: one team's, and those with no team.
    if (table === 'raid_events') chain.or = (either: string) => {
      const team = either.match(/^raid_team_id\.eq\.(\w+),raid_team_id\.is\.null$/)?.[1]
      filter(row => row.raid_team_id === null || row.raid_team_id === team)
      return chain
    }
    chain.in = (column: string, values: unknown[]) => { filter(row => !(column in row) || values.includes(row[column])); return chain }
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(read()).then(resolve)
    return chain
  }
  const client = { from, rpc: async () => ({ data: [], error: null }) }
  return { createClient: () => client }
})

const member = (id: string, name: string) => ({ user_id: `user-${id}`, role: 'Member', joined_at: null, characters: [{ id: `char-${id}`, name, class: mage }] })
const api: Record<string, unknown> = {
  '/api/guild-settings': { settings },
  '/api/guild-members': { members: [member('a', 'Aldra'), member('b', 'Borin')] },
  '/api/raid-events/ensure': { events },
  '/api/attendance/vacations': { rules: { weeksRequired: 8, maxBanked: 1 }, this_week: today, raiders: [] },
  '/api/loot-history': {
    data: [{ id: 'loot-1', awarded_date: today, item_name: 'Test Blade', character_name: 'Aldra', character_id: 'char-a' }],
    pagination: { total: 1 },
  },
  '/api/master-sheet/visibility': {
    rankings: ['a', 'b'].map(id => ({ rank: 50, slot: 1, submission_id: `list-${id}`, loot_item_id: 'item-1' })),
    submissions: ['a', 'b'].map(id => ({ id: `list-${id}`, status: 'approved', character_id: `char-${id}` })),
    characters: [['a', 'Aldra'], ['b', 'Borin']].map(([id, name]) => ({ id: `char-${id}`, user_id: `user-${id}`, name, class: mage, spec: null, spec_id: null })),
    memberships: ['a', 'b'].map(id => ({ character_id: `char-${id}`, role: 'Member', membership_status: 'full', joined_at: null })),
  },
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  state.teams = 'ok'
  state.tier = 'pro'
  state.redDays = null
  state.blueDays = null
  state.blueHistory = null
  state.weeks = { red: null, blue: null }
  tables.raid_events = events
  tables.expansions = expansion
  state.query = ''
  state.raidsFrom = []
  state.keepOlderRaids = false
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => api[url.split('?')[0]] ?? { data: {}, priorities: [] } })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** The team sent with each request to a route, or null when none was. */
const teamsSentTo = (route: string) => vi.mocked(fetch).mock.calls
  .filter(([url]) => String(url).split('?')[0] === route)
  .map(([url, init]) => init?.body
    ? JSON.parse(String(init.body)).raid_team_id ?? null
    : new URLSearchParams(String(url).split('?')[1]).get('raid_team_id'))

const retry = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
const seen = (name: string) => screen.queryAllByText(name).length > 0

const RAID_DAYS = "Couldn't load raid days. Check your connection and try again."
const LOOT_HISTORY = "Couldn't load loot history. Try again."

const PAGES = [
  { page: 'Loot Rankings', Page: MasterSheetContent, error: "Couldn't load master sheet data. Check your connection and try again.", action: /Export to Gargul/ },
  { page: 'Attendance', Page: AttendanceContent, error: "Couldn't load attendance data. Check your connection and try again.", action: null },
  { page: 'Raid Tracking', Page: RaidTrackingPage, error: RAID_DAYS, action: /Add bonus raid day/ },
  { page: 'Loot Submissions', Page: LootSubmissionsContent, error: "Couldn't load Loot Lists. Check your connection and try again.", action: /Delete all/ },
]

describe.each(PAGES)('$page when the raid teams are read', ({ Page, error, action }) => {
  it('shows an error when the read fails, then only the team on a retry', async () => {
    state.teams = 'failed'
    render(<Page />)
    expect(await screen.findByText(error)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1)
    expect(seen('Borin')).toBe(false)
    // Exporting, saving or deleting now would cover every team.
    if (action) expect(screen.getByRole('button', { name: action })).toBeDisabled()
    expect(teamsSentTo('/api/raid-events/ensure')).toEqual([])

    state.teams = 'ok'
    retry()
    await waitFor(() => expect(seen('Aldra')).toBe(true))
    expect(seen('Borin')).toBe(false)
    expect(screen.queryByText(error)).not.toBeInTheDocument()
    if (action) await waitFor(() => expect(screen.getByRole('button', { name: action })).toBeEnabled())
    expect(teamsSentTo('/api/raid-events/ensure').every(team => team === 'red')).toBe(true)
  })

  it('keeps the error when the retry fails too', async () => {
    state.teams = 'failed'
    render(<Page />)
    await screen.findByText(error)
    retry()
    await waitFor(() => expect(screen.queryByText(error)).not.toBeInTheDocument())
    expect(await screen.findByText(error)).toBeInTheDocument()
    expect(seen('Borin')).toBe(false)
  })

  it('shows everyone, and no error, in a guild with no teams', async () => {
    state.teams = 'none'
    render(<Page />)
    await waitFor(() => expect(seen('Borin')).toBe(true))
    expect(seen('Aldra')).toBe(true)
    expect(screen.queryByText(error)).not.toBeInTheDocument()
    if (action) await waitFor(() => expect(screen.getByRole('button', { name: action })).toBeEnabled())
    expect(teamsSentTo('/api/raid-events/ensure').every(team => team === null)).toBe(true)
  })
})

describe('Loot history when the raid teams are read', () => {
  const openHistory = () => fireEvent.click(screen.getByRole('button', { name: 'Loot history' }))

  it('asks for no loot until the team is known', async () => {
    state.teams = 'failed'
    render(<RaidTrackingPage />)
    await screen.findByText(RAID_DAYS)
    openHistory()
    expect(await screen.findByText(LOOT_HISTORY)).toBeInTheDocument()
    expect(teamsSentTo('/api/loot-history')).toEqual([])

    state.teams = 'ok'
    retry()
    expect((await screen.findAllByText('Test Blade')).length).toBeGreaterThan(0)
    expect(new Set(teamsSentTo('/api/loot-history'))).toEqual(new Set(['red']))
  })

  it('asks for the whole guild\'s loot when there are no teams', async () => {
    state.teams = 'none'
    render(<RaidTrackingPage />)
    await waitFor(() => expect(seen('Borin')).toBe(true))
    openHistory()
    expect((await screen.findAllByText('Test Blade')).length).toBeGreaterThan(0)
    expect(new Set(teamsSentTo('/api/loot-history'))).toEqual(new Set([null]))
  })
})

describe.each([
  ['Attendance', AttendanceContent],
  ['Raid Tracking', RaidTrackingPage],
])('%s opened on a link that names the team', (_page, Page) => {
  it.each(['ok', 'failed'] as const)('uses the team\'s own raid days (first read: %s)', async firstRead => {
    state.query = 'team=red'
    state.redDays = { raid_days_per_week: 1, first_raid_day: WEDNESDAY, second_raid_day: null }
    state.teams = firstRead
    render(<Page />)
    if (firstRead === 'failed') {
      await screen.findByRole('button', { name: 'Try again' })
      state.teams = 'ok'
      retry()
    }
    await waitFor(() => expect(seen('Aldra')).toBe(true))
    const sent = vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/raid-events/ensure').map(([, init]) => JSON.parse(String(init?.body)))
    expect(sent).toHaveLength(1)
    expect(new Set(sent[0].dates.map((date: string) => parseDate(date).getDay()))).toEqual(new Set([WEDNESDAY]))
  })
})

describe('the weeks Attendance says it counts', () => {
  // In 4 weeks but not in 2, and in 8 weeks but not in 4, on any day of the week.
  const raids = [24, 42].map(days => ({
    id: `event-${days}`, raid_date: localDaysAgo(days), is_skipped: false, is_bonus: true, raid_team_id: null,
  }))
  beforeEach(() => {
    tables.raid_events = raids
    tables.guild_settings = settings
    // The page reads fewer weeks than this. With the older raids there too, the table shows where the weeks start.
    state.keepOlderRaids = true
  })

  /** Every number of weeks on the page: the credit, the tracked raids (desktop, then phone) and the table. */
  const weeksShown = () => [...document.body.textContent!.matchAll(/previous (\d+) weeks|Last (\d+) reset weeks|(\d+)wk window/g)]
    .map(match => Number(match[1] ?? match[2] ?? match[3]))
  /** Whether the raid 24 days ago, then the one 42 days ago, is marked as not counting. */
  const markedOutside = (raider: string) => within(screen.getByRole('rowheader', { name: raider }).closest('tr')!).getAllByRole('img')
    .map(cell => cell.getAttribute('aria-label')!)
    .filter(label => label !== 'Upcoming')
    .map(label => label.endsWith('outside the scoring window'))
  const row = (raider: string) => screen.findByRole('rowheader', { name: raider })
  const pick = (team: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Team' }), { target: { value: team } })

  it.each([
    ['more than the guild', 8, 8, [false, false]],
    ['fewer than the guild', 2, 2, [true, true]],
    ['none of its own', null, 4, [false, true]],
  ])('are the team\'s, on a link to a team with %s', async (_team, own, shown, outside) => {
    state.query = 'team=red'
    state.weeks.red = own
    render(<AttendanceContent />)
    await row('Aldra')
    expect(weeksShown()).toEqual([shown, shown, shown, shown])
    expect(markedOutside('Aldra')).toEqual(outside)
  })

  it('follow the team that is picked, and are each raider\'s own for All teams', async () => {
    state.weeks = { red: 8, blue: 2 }
    render(<AttendanceContent />)
    await row('Aldra')
    expect(weeksShown()).toEqual([8, 8, 8, 8])

    // Aldra is not on Blue, so only the table is left to say it.
    pick('blue')
    await row('Borin')
    expect(weeksShown()).toEqual([2])
    expect(markedOutside('Borin')).toEqual([true, true])

    // Aldra's own credit goes by Red's weeks. The table says whose weeks are not the guild's.
    pick('')
    await row('Aldra')
    expect(weeksShown()).toEqual([8, 8, 8, 4])
    expect(screen.getByText('Last 4 reset weeks (Red: 8, Blue: 2)')).toBeInTheDocument()
    expect(markedOutside('Aldra')).toEqual([false, false])
    expect(markedOutside('Borin')).toEqual([true, true])
  })

  it.each([
    ['has no teams with weeks of their own', 'pro', { red: null, blue: 4 }, false],
    ['left Premium', 'free', { red: 8, blue: 2 }, false],
    ['scores teams together', 'pro', { red: 8, blue: 2 }, true],
  ] as const)('are the guild\'s for everyone in All teams when the guild %s', async (_guild, tier, weeks, combined_team_attendance) => {
    state.tier = tier
    state.weeks = { ...weeks }
    state.query = 'team=all'
    tables.guild_settings = { ...settings, combined_team_attendance }
    render(<AttendanceContent />)
    await row('Aldra')
    expect(weeksShown()).toEqual([4, 4, 4, 4])
    expect(document.body.textContent).not.toMatch(/Red: 8|Blue: /)
    expect([markedOutside('Aldra'), markedOutside('Borin')]).toEqual([[false, true], [false, true]])
  })

  it('leave raids too old for a raider out of the list of which of theirs counted', async () => {
    state.weeks.red = 2
    state.weeks.blue = 8
    state.query = 'team=all'
    tables.raid_events = [...raids, { ...raids[0], id: 'event-10', raid_date: toDateString(new Date(Date.now() - 10 * 86_400_000)) }]
    render(<AttendanceContent />)
    await row('Aldra')
    const toggle = screen.getByRole('button', { name: 'Which raids counted?' })
    fireEvent.click(toggle)
    const listed = within(document.getElementById(toggle.getAttribute('aria-controls')!)!).getAllByRole('listitem')
    expect(listed.map(item => item.textContent)).toEqual([expect.stringContaining('No record · Counts')])
  })
})

describe('the first raid day Attendance creates and loads for an expansion', () => {
  it.each(['America/Los_Angeles', 'America/New_York', 'UTC', 'Pacific/Auckland'])('is the day the expansion starts, in %s', async zone => {
    vi.stubEnv('TZ', zone)
    const daysAgo = (days: number) => {
      const date = new Date()
      date.setDate(date.getDate() - days)
      return date
    }
    // The guild raids on the day the expansion starts and on the day before it.
    const start = toDateString(daysAgo(10))
    state.teams = 'none'
    tables.expansions = {
      ...expansion, raid_start_date: start,
      raid_days_per_week: 2, first_raid_day: daysAgo(11).getDay(), second_raid_day: daysAgo(10).getDay(),
    }
    render(<AttendanceContent />)
    await waitFor(() => expect(seen('Aldra')).toBe(true))
    const sent = vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/raid-events/ensure').map(([, init]) => JSON.parse(String(init?.body)).dates)
    expect(sent).toEqual([[start, toDateString(daysAgo(4)), toDateString(daysAgo(3))]])
    expect(state.raidsFrom).toEqual([start])
  })
})

describe('a raider on no team, who backs up both teams', () => {
  const daysAgo = localDaysAgo
  // Always inside the 4 weeks that count, on any day of the week. The teams share the first two nights.
  const raid = (team: string, days: number) => ({ id: `${team}-${days}`, raid_date: daysAgo(days), is_skipped: false, is_bonus: true, raid_team_id: team })
  const raids = [raid('red', 26), raid('blue', 26), raid('red', 20), raid('blue', 20), raid('red', 14), raid('red', 8)]
  const mark = (character: string, raid_event_id: string, over: Row = {}) => ({
    character_id: `char-${character}`, raid_event_id, signed_up: false, attended: true, no_call_no_show: false,
    was_late: false, was_benched: false, is_excused: false, points_override: null, ...over,
  })
  const scoring = { ...settings, attendance_type: 'linear', max_attendance_bonus: 4, use_signups: false, decimal_places: 2 }
  const before = { tables: { ...tables }, api: { ...api } }

  beforeEach(() => {
    tables.raid_events = raids
    tables.guild_settings = scoring
    // Cass raided with Red, stood by for Blue, raided with Red again, then missed the last night: 3 of 4.
    tables.attendance_records = [
      mark('c', 'red-26'), mark('c', 'blue-26', { attended: false, signed_up: true }),
      mark('c', 'blue-20', { attended: false, was_benched: true }),
      mark('c', 'red-14'),
      ...['red-26', 'red-20', 'red-14', 'red-8'].map(id => mark('a', id)),
      ...['blue-26', 'blue-20'].map(id => mark('b', id)),
    ]
    api['/api/guild-settings'] = { settings: scoring }
    api['/api/guild-members'] = { members: [member('a', 'Aldra'), member('b', 'Borin'), member('c', 'Cass')] }
    api['/api/master-sheet/visibility'] = {
      rankings: ['a', 'b', 'c'].map(id => ({ rank: 50, slot: 1, submission_id: `list-${id}`, loot_item_id: 'item-1' })),
      submissions: ['a', 'b', 'c'].map(id => ({ id: `list-${id}`, status: 'approved', character_id: `char-${id}` })),
      characters: [['a', 'Aldra'], ['b', 'Borin'], ['c', 'Cass']].map(([id, name]) => ({ id: `char-${id}`, user_id: `user-${id}`, name, class: mage, spec: null, spec_id: null })),
      memberships: ['a', 'b', 'c'].map(id => ({ character_id: `char-${id}`, role: 'Member', membership_status: 'full', joined_at: null })),
    }
  })
  afterEach(() => {
    for (const key of Object.keys(tables)) delete tables[key]
    Object.assign(tables, before.tables)
    Object.assign(api, before.api)
  })

  it('earns credit on Attendance for the raids they joined, one a night', async () => {
    render(<AttendanceContent />)
    await screen.findByRole('rowheader', { name: 'Aldra' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Team' }), { target: { value: '' } })
    const row = (await screen.findByRole('rowheader', { name: 'Cass' })).closest('tr')!
    expect(within(row).getByText('3.00')).toBeInTheDocument()
    // One missed night, and Red's raid on the night they stood by for Blue is not a second one.
    expect(within(row).getAllByRole('img').map(cell => cell.getAttribute('aria-label')).sort()).toEqual([
      'Attended', 'Attended', 'Benched', 'No record', "Other team's raid", 'Signed up only',
    ])
  })

  it.each([['Red', 'red'], ['Blue', 'blue'], ['All teams', '']])('has the same score on the Master Sheet with %s selected', async (_name, team) => {
    render(<MasterSheetContent />)
    await waitFor(() => expect(seen('Cass')).toBe(true), { timeout: 5000 })
    fireEvent.change(screen.getByRole('combobox', { name: 'Team' }), { target: { value: team } })
    // List rank 50 plus 3.00 for attendance, next to a raider who made every night.
    const [other, others] = team === 'blue' ? ['Borin', 'Aldra'] : ['Aldra', team && 'Borin']
    await waitFor(() => {
      expect(document.body.textContent).toMatch(new RegExp(`${other}54\\.00`))
      expect(document.body.textContent).toMatch(/Cass53\.00/)
      if (others) expect(seen(others)).toBe(false)
    }, { timeout: 5000 })
  }, 15_000)

  describe('when two raids a week are enough for full credit', () => {
    // Red raids three times in each of the 4 weeks that count. Aldra makes them all, Cass two a week.
    const firstDay = parseDate(getAttendanceWindowStart(undefined, 4))
    const weeks = [0, 7, 14, 21].map(week => [0, 2, 4].map(day => {
      const date = new Date(firstDay)
      date.setDate(date.getDate() + week + day)
      const raid_date = toDateString(date)
      return { id: `red-${raid_date}`, raid_date, is_skipped: false, is_bonus: true, raid_team_id: 'red' as string | null }
    }))
    const set = (minimum: number | null, teams: 'ok' | 'none') => {
      const twoIsEnough = { ...scoring, weekly_attendance_minimum: minimum }
      state.teams = teams
      tables.guild_settings = twoIsEnough
      api['/api/guild-settings'] = { settings: twoIsEnough }
      tables.raid_events = weeks.flat().map(event => ({ ...event, raid_team_id: teams === 'ok' ? 'red' : null }))
      if (teams === 'none') tables.raid_team_members = []
      tables.attendance_records = weeks.flatMap(week => [...week.map(event => mark('a', event.id)), ...week.slice(0, 2).map(event => mark('c', event.id))])
    }
    const places = [['with Red selected', 'ok', 'red'], ['with All teams selected', 'ok', ''], ['in a guild without teams', 'none', null]] as const
    const open = async (Page: () => ReactNode, team: string | null) => {
      render(<Page />)
      await waitFor(() => expect(seen('Aldra')).toBe(true), { timeout: 5000 })
      if (team !== null) fireEvent.change(screen.getByRole('combobox', { name: 'Team' }), { target: { value: team } })
    }

    it.each(places)('gives two raids a week full credit on the Master Sheet %s', async (_name, teams, team) => {
      set(2, teams)
      await open(MasterSheetContent, team)
      await waitFor(() => {
        expect(document.body.textContent).toMatch(/Aldra54\.00/)
        expect(document.body.textContent).toMatch(/Cass54\.00/)
      }, { timeout: 5000 })
    }, 15_000)

    it.each(places.slice(1))('gives two raids a week full credit on Attendance %s', async (_name, teams, team) => {
      set(2, teams)
      await open(AttendanceContent, team)
      const row = (await screen.findByRole('rowheader', { name: 'Cass' })).closest('tr')!
      expect(within(row).getByText('4.00')).toBeInTheDocument()
    })

    // Red raids two days a week, so the third raid is a bonus Cass did not need. Both score 12 if it is paid.
    const twoDays = { raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4 }
    const pointsPerRaid = () => {
      const row = { ...(tables.guild_settings as Row), attendance_type: 'points-per-raid', max_attendance_bonus: 12, signup_weight: 0 }
      tables.guild_settings = row
      api['/api/guild-settings'] = { settings: row }
      tables.expansions = { ...expansion, ...twoDays, raid_days_per_week: 3, third_raid_day: 6 }
      state.redDays = twoDays
      // Cass is on Red here, not a backup for both teams.
      tables.raid_team_members = [...(tables.raid_team_members as Row[]), { character_id: 'char-c', raid_team_id: 'red' }]
    }

    it.each(places.slice(0, 2))('gives a raider the same points on the Master Sheet %s', async (_name, teams, team) => {
      set(2, teams)
      pointsPerRaid()
      await open(MasterSheetContent, team)
      await waitFor(() => expect(document.body.textContent).toMatch(/Cass58\.00/), { timeout: 5000 })
    }, 15_000)

    it.each(places.slice(0, 2))('gives a raider the same points on Attendance %s', async (_name, teams, team) => {
      set(2, teams)
      pointsPerRaid()
      await open(AttendanceContent, team)
      const row = (await screen.findByRole('rowheader', { name: 'Cass' })).closest('tr')!
      await waitFor(() => expect(within(row).getByText('8.00')).toBeInTheDocument())
    }, 15_000)

    it('gives two of three raids two thirds of the credit when the setting is blank', async () => {
      set(null, 'none')
      await open(MasterSheetContent, null)
      await waitFor(() => {
        expect(document.body.textContent).toMatch(/Aldra54\.00/)
        expect(document.body.textContent).toMatch(/Cass52\.67/)
      }, { timeout: 5000 })
    }, 15_000)
  })

  // Red raids on the first and third day of each week, Blue on the fifth and
  // sixth. Aldra is on neither team here, so a week holds four raids they could
  // join, but no team asks for more than two.
  describe('when the teams raid on different nights', () => {
    const NIGHTS = [0, 2, 4, 5]
    const firstDay = parseDate(getAttendanceWindowStart(undefined, 4))
    const dateOf = (week: number, night: number) => {
      const date = new Date(firstDay)
      date.setDate(date.getDate() + week * 7 + night)
      return date
    }
    const [redOne, redTwo, blueOne, blueTwo] = NIGHTS.map(night => dateOf(0, night).getDay())
    const redNights = { raid_days_per_week: 2, first_raid_day: redOne, second_raid_day: redTwo }
    const blueNights = { raid_days_per_week: 2, first_raid_day: blueOne, second_raid_day: blueTwo }
    const raidId = (week: number, night: number) => `${night < 4 ? 'red' : 'blue'}-${toDateString(dateOf(week, night))}`
    const raidOn = (week: number, night: number) => ({
      id: raidId(week, night), guild_id: 'guild-1', raid_date: toDateString(dateOf(week, night)),
      is_skipped: false, is_bonus: false, raid_team_id: night < 4 ? 'red' : 'blue',
    })
    const WEEKS = [0, 1, 2, 3]

    /** Aldra makes these nights of every week. */
    const set = (made: number[], minimum: number | null, over: Row = {}) => {
      const row = {
        ...scoring, attendance_type: 'points-per-raid', max_attendance_bonus: 20, signup_weight: 0, weekly_attendance_minimum: minimum, ...over,
      }
      state.redDays = redNights
      state.blueDays = blueNights
      tables.guild_settings = row
      api['/api/guild-settings'] = { settings: row }
      tables.expansions = {
        ...expansion, raid_days_per_week: 4, first_raid_day: redOne, second_raid_day: redTwo, third_raid_day: blueOne, fourth_raid_day: blueTwo,
      }
      tables.raid_events = WEEKS.flatMap(week => NIGHTS.map(night => raidOn(week, night)))
      tables.attendance_records = WEEKS.flatMap(week => made.map(night => mark('a', raidId(week, night), { status: 'attended' })))
      tables.raid_team_members = [
        { guild_id: 'guild-1', character_id: 'char-b', raid_team_id: 'blue', raid_teams: { raid_days_override: blueNights } },
        { guild_id: 'guild-1', character_id: 'char-c', raid_team_id: 'red', raid_teams: { raid_days_override: redNights } },
      ]
      // What the bot and the addon read on top of that.
      tables.guilds = [{
        id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1', subscription_tier: state.tier, discord_server_id: 'discord-1', is_active: true,
      }]
      tables.characters = [{ id: 'char-a', name: 'Aldra', user_id: 'user-a', class: mage }]
      tables.character_guild_memberships = [{
        guild_id: 'guild-1', character_id: 'char-a', role: 'Member', is_active: true, joined_at: null,
        characters: { id: 'char-a', name: 'Aldra', wow_classes: mage, spec: null },
      }]
      tables.loot_submissions = [{ ...list('a', 'Aldra'), guild_id: 'guild-1', loot_submission_items: [] }]
      // Overview draws the score only for a raider with a list.
      tables.loot_submission_items = [{
        loot_item_id: 'item-1', rank: 50, slot: 1, submission: { id: 'list-a', character_id: 'char-a', guild_id: 'guild-1', status: 'approved' },
      }]
    }

    /** Aldra joined on this day. Overview, Loot Rankings, the bot and the addon read it from one place, Attendance from another. */
    const joinOn = (joined_at: string) => {
      tables.character_guild_memberships = (tables.character_guild_memberships as Row[]).map(row => ({ ...row, joined_at }))
      api['/api/guild-members'] = { members: [{ ...member('a', 'Aldra'), joined_at }, member('b', 'Borin'), member('c', 'Cass')] }
    }
    /** Aldra joined halfway through the 4 weeks, so none of the raids before that are marked. */
    const joinHalfway = () => {
      const day = dateOf(2, 0)
      tables.attendance_records = (tables.attendance_records as Row[]).filter(row => String(row.raid_event_id).slice(-10) >= toDateString(day))
      day.setHours(12)
      joinOn(day.toISOString())
    }
    const NEW_MEMBER_MODES = [
      ['Fair attendance', { new_member_mode: 'fair' }],
      ['Minimum raids required', { new_member_mode: 'minimum_gate', minimum_raid_days_enabled: true, minimum_raid_days: 2 }],
    ] as const
    const putOnRed = () => {
      tables.raid_team_members = [...tables.raid_team_members as Row[], {
        guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red', sort_order: 0, raid_days_override: redNights },
      }]
    }

    const request = (url: string, authorization = '') => ({
      url: `http://localhost${url}`, nextUrl: new URL(`http://localhost${url}`), headers: new Headers(authorization ? { authorization } : {}),
    }) as never
    /** What the addon works out from the raids it is sent. */
    const addonPoints = (attendance: Record<string, { records: Parameters<typeof calculateAttendanceScore>[0]; totalRaids: number }>) =>
      calculateAttendanceScore(attendance['char-a'].records, attendance['char-a'].totalRaids, tables.guild_settings as Parameters<typeof calculateAttendanceScore>[2])
    /** The page opens on this team, '' for All teams. A pick right after it opens can lose to its default team. */
    const openOnTeam = (team: string) => { state.query = `team=${team || 'all'}` }
    const readPage = async (Page: () => ReactNode, text: RegExp, team: string | null = null) => {
      if (team !== null) openOnTeam(team)
      const { container, unmount } = render(<Page />)
      await waitFor(() => expect(container.textContent).toMatch(text), { timeout: 5000 })
      // The first answer can be replaced when the teams arrive.
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
      const points = Number(container.textContent!.match(text)?.[1])
      unmount()
      return points
    }
    /** `zones` runs the routes on a server clock in one zone and the pages on a browser clock in another. */
    const scores = async (teams = ['red', 'blue'], zones?: { server: string; browser: string }) => {
      vi.stubEnv('BOT_API_KEY', 'key')
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const pro = state.tier === 'pro'
      if (zones) process.env.TZ = zones.server
      const bot = pro && await (await getBotScore(request('/api/bot/score?discord_guild_id=discord-1&character_name=Aldra', 'Bot key'))).json()
      const guildData = await (await getAddonGuildData(request('/api/addon/guild-data?guild_id=guild-1'))).json()
      const { exportString } = await (await getAddonExport(request('/api/addon/export-string?guild_id=guild-1'))).json()
      const exported = JSON.parse(inflateRawSync(Buffer.from(exportString.replace('LLP1:1:', ''), 'base64')).toString())
      if (zones) process.env.TZ = zones.browser
      const all: Record<string, number> = {
        overview: await readPage(DashboardContent, /Standing [\d.]+: attendance ([\d.]+) of 20/),
        ...Object.fromEntries(await (pro ? ['', ...teams] : [null]).reduce<Promise<[string, number][]>>(async (read, team) => [
          ...await read,
          // List rank 50 plus attendance.
          [`loot rankings ${team ?? ''}`.trim(), await readPage(MasterSheetContent, /Aldra(\d+\.\d\d)/, team) - 50],
        ], Promise.resolve([]))),
        attendance: await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, pro ? '' : null),
        ...(pro && { bot: bot.attendance.score }),
        'addon sync': addonPoints(guildData.attendance),
        'addon string': addonPoints(exported.attendance),
      }
      return Object.fromEntries(Object.entries(all).map(([place, points]) => [place, Math.round(points * 100) / 100]))
    }

    it.each([
      ['every Red raid', [0, 2], 2, 8],
      ['a raid from each team', [0, 4], 2, 8],
      ['three raids a week', [0, 2, 4], 2, 12],
      ['one raid a week', [0], 2, 4],
      ['every Red raid, with the setting blank', [0, 2], null, 8],
    ])('gives the same points everywhere for %s', async (_name, made, minimum, points) => {
      set(made, minimum)
      const all = await scores()
      expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
    }, 60_000)

    // Aldra signs up for and makes one of the four raids a week.
    it.each([
      ['signups are turned off', { attendance_type: 'linear', use_signups: false, signup_weight: 0.25 }, 5],
      ['signups count', { attendance_type: 'linear', use_signups: true, signup_weight: 0.25 }, 6.25],
      ['the lowest tier is not the usual 1 point', { attendance_type: 'breakpoint', bottom_attendance_bonus: 3 }, 3],
    ])('gives the same points everywhere when %s', async (_name, over, points) => {
      set([0], null, over)
      tables.attendance_records = (tables.attendance_records as Row[]).map(row => ({ ...row, signed_up: true }))
      const all = await scores()
      expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
    }, 60_000)

    // The raids that count are the ones in the guild's 4 weeks, however many there are.
    it.each([
      // Both teams raid all seven nights: 56 raids, two a night. Aldra makes the nights of the first two weeks.
      ['the guild holds more raids than there are days', [0, 1, 2, 3], [0, 1, 2, 3, 4, 5, 6], ['red', 'blue'], [0, 1], null, 10],
      // One raid a week for 12 weeks. Aldra makes the four that count.
      ['the guild raids once a week', [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3], [0], ['red'], [0, 1, 2, 3], null, 20],
      // The first week is from before the expansion.
      ['the expansion started a week into them', [0, 1, 2, 3], [0], ['red'], [1, 2, 3], 1, 20],
    ])('gives the same points everywhere when %s', async (_name, weeks, nights, teams, madeWeeks, startWeek, points) => {
      set([], null, { attendance_type: 'linear' })
      if (startWeek !== null) tables.expansions = { ...tables.expansions as Row, raid_start_date: toDateString(dateOf(startWeek, 0)) }
      const raids = weeks.flatMap(week => nights.flatMap(night => teams.map(team => ({
        ...raidOn(week, night), id: `${team}-${toDateString(dateOf(week, night))}`, raid_team_id: team, is_bonus: true,
      }))))
      const firstTeamMade = new Set(madeWeeks.flatMap(week => nights.map(night => `${teams[0]}-${toDateString(dateOf(week, night))}`)))
      tables.raid_events = raids
      tables.attendance_records = raids.filter(raid => firstTeamMade.has(raid.id)).map(raid => mark('a', raid.id, { status: 'attended' }))
      const all = await scores()
      expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
    }, 60_000)

    describe.each(NEW_MEMBER_MODES)('and Aldra joined two weeks ago, in a guild on %s', (_mode, over) => {
      it.each([
        ['on no team, for every raid since', false, [0, 2, 4, 5], [], 20],
        ['on one team, for every raid of it since', true, [0, 2], [], 20],
        // Imported marks from before they joined: the raids count from the first one.
        ['on no team, marked on a raid from before that', false, [0, 2, 4, 5], [[1, 0]], 15],
        ['on one team, marked on a raid from before that', true, [0, 2], [[1, 0]], 16.67],
      ])('gives the same points everywhere %s', async (_name, onRed, made, before, points) => {
        set(made, null, { attendance_type: 'linear', ...over })
        if (onRed) putOnRed()
        joinHalfway()
        tables.attendance_records = [...tables.attendance_records as Row[], ...before.map(([week, night]) => mark('a', raidId(week, night), { status: 'attended' }))]
        const all = await scores(['red'])
        if (onRed) all['attendance red'] = await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
      }, 60_000)
    })

    // The guild counts 4 weeks.
    describe('and a team counts its own number of weeks', () => {
      const EIGHT_WEEKS = [-4, -3, -2, -1, 0, 1, 2, 3]
      /** Eight weeks of raids. Aldra is on `teams`, and made `made` in the last so many weeks. */
      const setWeeks = (weeks: Partial<typeof state.weeks>, teams: ('red' | 'blue')[], made: number[], lastWeeks: number, over: Row = {}) => {
        set([], null, { attendance_type: 'linear', ...over })
        state.weeks = { red: null, blue: null, ...weeks }
        tables.raid_events = EIGHT_WEEKS.flatMap(week => NIGHTS.map(night => raidOn(week, night)))
        tables.attendance_records = EIGHT_WEEKS.slice(-lastWeeks)
          .flatMap(week => made.map(night => mark('a', raidId(week, night), { status: 'attended' })))
        const team = (id: 'red' | 'blue') => ({
          id, name: id === 'red' ? 'Red' : 'Blue', sort_order: id === 'red' ? 0 : 1,
          raid_days_override: id === 'red' ? redNights : blueNights, rolling_weeks_override: state.weeks[id],
        })
        tables.raid_team_members = [
          { guild_id: 'guild-1', character_id: 'char-b', raid_team_id: 'blue', raid_teams: team('blue') },
          { guild_id: 'guild-1', character_id: 'char-c', raid_team_id: 'red', raid_teams: team('red') },
          ...teams.map(id => ({ guild_id: 'guild-1', character_id: 'char-a', raid_team_id: id, raid_teams: team(id) })),
        ]
      }
      const everywhere = (all: object, points: number) => Object.fromEntries(Object.keys(all).map(place => [place, points]))

      it.each([
        ['fewer than the guild, for a raider who started raiding two weeks ago', { red: 2 }, 2, 20],
        ['more than the guild, for a raider who started raiding four weeks ago', { red: 8 }, 4, 10],
        // Another team's number changes nothing for Red.
        ['none of its own, next to a team that counts more', { blue: 8 }, 2, 10],
        ['none of its own, next to a team that counts fewer', { blue: 2 }, 2, 10],
      ])('gives a raider on one team the same points everywhere: %s', async (_name, weeks, lastWeeks, points) => {
        setWeeks(weeks, ['red'], [0, 2], lastWeeks)
        const all = await scores(['red'])
        all['attendance red'] = await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')
        expect(all).toEqual(everywhere(all, points))
      }, 60_000)

      it.each([
        // Red's two weeks are full. Blue counts 4, and the Red raids make up for half of its raids.
        ['the team that counts fewer weeks', { red: 2 }, [0, 2], 2, { best: 20, red: 20, blue: 10 }],
        // Blue is only second in the guild's order.
        ['the team that counts fewer weeks, listed second', { red: 8, blue: 2 }, [4, 5], 2, { best: 20, red: 5, blue: 20 }],
        ['either team, when both count more than the guild', { red: 8, blue: 8 }, [0, 2], 4, { best: 10, red: 10, blue: 10 }],
      ])('gives a raider on both teams the score of %s', async (_name, weeks, made, lastWeeks, points) => {
        setWeeks(weeks, ['red', 'blue'], made, lastWeeks)
        const { 'loot rankings red': rankedRed, 'loot rankings blue': rankedBlue, ...all } = await scores()
        expect(all).toEqual(everywhere(all, points.best))
        expect([rankedRed, await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')]).toEqual([points.red, points.red])
        expect([rankedBlue, await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'blue')]).toEqual([points.blue, points.blue])
      }, 60_000)

      it.each([
        ['on no team', 'pro', [], {}, [0, 2, 4, 5]],
        ['on Red in a Free guild that kept its teams', 'free', ['red'], {}, [0, 2]],
        ['on Red and Blue in a Free guild that kept its teams', 'free', ['red', 'blue'], {}, [0, 2]],
        ['on Red and Blue in a guild that scores teams together', 'pro', ['red', 'blue'], { combined_team_attendance: true }, [0, 2, 4, 5]],
      ] as const)("counts the guild's weeks everywhere for a raider %s", async (_name, tier, teams, over, made) => {
        // Two of the guild's four weeks: more by Red's number, and less by Blue's.
        state.tier = tier
        setWeeks({ red: 2, blue: 8 }, [...teams], [...made], 2, over)
        const all = await scores()
        expect(all).toEqual(everywhere(all, 10))
      }, 60_000)

      // Three weeks ago is in the guild's weeks but not Blue's 2, and seven weeks ago is in Red's 8 but not the guild's.
      it.each([
        ['nothing about a raid too old for its team', { blue: 2 }, 'blue', 1, false],
        ["about a raid in its team's own weeks", { red: 8 }, 'red', -3, true],
      ] as const)("warns %s being outside the raid days, the same in All teams as on the team's page", async (_name, weeks, team, week, warns) => {
        setWeeks(weeks, ['red', 'blue'], [0, 2], 2)
        const stray = { ...raidOn(week, 6), id: 'stray', raid_team_id: team }
        tables.raid_events = [...tables.raid_events as Row[], stray]
        tables.attendance_records = [...tables.attendance_records as Row[], mark('a', stray.id, { status: 'attended' })]
        for (const selected of ['', team]) {
          openOnTeam(selected)
          const { container, unmount } = render(<AttendanceContent />)
          await waitFor(() => expect(container.textContent).toMatch(/AldraMember\d/), { timeout: 5000 })
          expect(container.textContent!.includes('outside your raid schedule'), selected || 'All teams').toBe(warns)
          unmount()
        }
      }, 60_000)

      it('counts no raid from before the expansion started', async () => {
        setWeeks({ red: 8 }, ['red'], [0, 2], 2)
        tables.expansions = { ...tables.expansions as Row, raid_start_date: toDateString(dateOf(1, 0)) }
        const all = await scores(['red'])
        // 4 of 6 raids.
        expect(all).toEqual(everywhere(all, 13.33))
      }, 60_000)
    })

    // The servers keep UTC, so a Monday evening in the US is already Tuesday,
    // the reset day, there. Every place must still count the guild's weeks.
    describe("on the evening before the guild's reset", () => {
      const runZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone
      afterEach(() => {
        vi.useRealTimers()
        // Assigned, not deleted: on Windows, Node keeps a deleted zone.
        process.env.TZ = runZone
      })

      // Red raids Tuesday and Thursday. Aldra, on no team, missed the week of 17 November and made every Red raid after it.
      const NIGHTS = [
        '2026-11-17', '2026-11-19', '2026-11-24', '2026-11-26', '2026-12-01',
        '2026-12-03', '2026-12-08', '2026-12-10', '2026-12-15', '2026-12-17',
      ]
      const pacificGuild = () => {
        set([], 2)
        const redTueThu = { raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4 }
        state.redDays = redTueThu
        state.blueDays = { raid_days_per_week: 2, first_raid_day: 3, second_raid_day: 6 }
        tables.expansions = {
          ...expansion, raid_days_per_week: 4, first_raid_day: 2, second_raid_day: 4, third_raid_day: 3, fourth_raid_day: 6,
          timezone: 'America/Los_Angeles',
        }
        const raids = NIGHTS.map(date => ({
          id: `red-${date}`, guild_id: 'guild-1', raid_date: date, is_skipped: false, is_bonus: false, raid_team_id: 'red',
        }))
        tables.raid_events = raids
        tables.attendance_records = raids.slice(2).map(raid => mark('a', raid.id, { status: 'attended' }))
        tables.raid_team_members = [
          { guild_id: 'guild-1', character_id: 'char-b', raid_team_id: 'blue', raid_teams: { raid_days_override: state.blueDays } },
          { guild_id: 'guild-1', character_id: 'char-c', raid_team_id: 'red', raid_teams: { raid_days_override: redTueThu } },
        ]
      }

      it.each([
        // The week of 15 December is not over yet in Los Angeles: 3 weeks of 2 raids.
        ['at 20:00 on Monday in Los Angeles, with the server on UTC', '2026-12-22T04:00:00Z', 'UTC', 'America/Los_Angeles', 6],
        ['at 23:30 on Monday in New York, for a raider there', '2026-12-22T04:30:00Z', 'UTC', 'America/New_York', 6],
        ['at 20:00 on Monday in Los Angeles, for a raider in Auckland', '2026-12-22T04:00:00Z', 'UTC', 'Pacific/Auckland', 6],
        // Midnight in Los Angeles: that week counts, and the one of 17 November drops out.
        ['at 00:30 on Tuesday in Los Angeles', '2026-12-22T08:30:00Z', 'UTC', 'America/Los_Angeles', 8],
      ])('gives the same points everywhere %s', async (_when, now, server, browser, points) => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) })
        pacificGuild()
        const all = await scores(['red', 'blue'], { server, browser })
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
      }, 60_000)

      // At 20:00 on Thursday 3 December in Los Angeles, already Friday on the server. They missed that night's raid.
      it.each(['America/Los_Angeles', 'America/New_York'])('counts the raid on the night a new member joined, for a raider in %s', async browser => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T04:00:00Z') })
        pacificGuild()
        const row = { ...tables.guild_settings as Row, attendance_type: 'linear', weekly_attendance_minimum: null, new_member_mode: 'fair' }
        tables.guild_settings = row
        api['/api/guild-settings'] = { settings: row }
        tables.attendance_records = (tables.attendance_records as Row[]).filter(({ raid_event_id }) => String(raid_event_id) > 'red-2026-12-03')
        joinOn('2026-12-04T04:00:00+00:00')
        const all = await scores(['red', 'blue'], { server: 'UTC', browser })
        // 2 of 3: the week of 15 December is not over.
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 13.33])))
      }, 60_000)
    })

    // The weeks that count start on the reset day, Tuesday. This guild's raid week starts on Saturday.
    describe("when the guild's first raid day is not its reset day", () => {
      afterEach(() => { vi.useRealTimers() })

      const [WED_THU, SAT_SUN] = [[3, 4], [6, 0]].map(([first_raid_day, second_raid_day]) => ({ raid_days_per_week: 2, first_raid_day, second_raid_day }))
      // From 22 to 28 December, the weeks that count are 24 November to 21 December.
      const [FIRST_COUNTED, LAST_COUNTED] = ['2026-11-24', '2026-12-21']

      /** Red raids Wednesday and Thursday, Blue Saturday and Sunday. Aldra made every raid too old or too new to count, and `made` of the rest. */
      const saturdayGuild = (day: string, made: (date: string) => boolean) => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${day}T18:00:00Z`) })
        set([], null, { attendance_type: 'linear' })
        state.redDays = WED_THU
        state.blueDays = SAT_SUN
        tables.expansions = { ...expansion, raid_days_per_week: 4, first_raid_day: 6, second_raid_day: 0, third_raid_day: 3, fourth_raid_day: 4 }
        const raids = Array.from({ length: 42 }, (_, i) => toDateString(new Date(2026, 10, 16 + i)))
          .filter(date => [0, 3, 4, 6].includes(parseDate(date).getDay()))
          .map(date => {
            const raid_team_id = [3, 4].includes(parseDate(date).getDay()) ? 'red' : 'blue'
            return { id: `${raid_team_id}-${date}`, guild_id: 'guild-1', raid_date: date, is_skipped: false, is_bonus: false, raid_team_id }
          })
        tables.raid_events = raids
        tables.attendance_records = raids
          .filter(({ raid_date }) => raid_date < FIRST_COUNTED || raid_date > LAST_COUNTED || made(raid_date))
          .map(raid => mark('a', raid.id, { status: 'attended' }))
      }
      const isWednesday = (date: string) => parseDate(date).getDay() === 3

      // Aldra made the Wednesday raid, one of four a week.
      it.each([
        ['Tuesday', '2026-12-22'], ['Wednesday', '2026-12-23'], ['Thursday', '2026-12-24'], ['Friday', '2026-12-25'],
        ['Saturday', '2026-12-26'], ['Sunday', '2026-12-27'], ['Monday', '2026-12-28'],
      ])('gives the same points everywhere on a %s', async (_day, day) => {
        saturdayGuild(day, isWednesday)
        const all = await scores()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 5])))
      }, 60_000)

      it("counts a team's own number of weeks from the reset day too", async () => {
        // Red counts 2 weeks, from 8 December. Aldra, on Red, made one of its four raids in them.
        saturdayGuild('2026-12-26', date => date === '2026-12-16')
        state.weeks.red = 2
        tables.raid_team_members = [{
          guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red',
          raid_teams: { id: 'red', name: 'Red', sort_order: 0, raid_days_override: WED_THU, rolling_weeks_override: 2 },
        }]
        const { overview, bot, 'loot rankings red': rankings } = await scores(['red'])
        const attendance = await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')
        expect({ overview, bot, rankings, attendance }).toEqual({ overview: 5, bot: 5, rankings: 5, attendance: 5 })
      }, 60_000)

      // A raid Attendance creates is empty, so everyone would have missed it. It goes no further back
      // than the raid week it always has, whichever day the weeks that count start on.
      it.each([
        ['on a Saturday', '2026-12-26', null, FIRST_COUNTED, '2026-11-28'],
        ['on a Wednesday', '2026-12-23', null, FIRST_COUNTED, '2026-11-21'],
        ['when the expansion starts between the two', '2026-12-26', '2026-11-26', '2026-11-26', '2026-11-28'],
        ['when the expansion starts after both', '2026-12-26', '2026-12-10', '2026-12-10', '2026-12-10'],
      ])('reads the raids that count and creates no older ones than before, %s', async (_when, day, raid_start_date, readFrom, createdFrom) => {
        saturdayGuild(day, isWednesday)
        tables.expansions = { ...tables.expansions as Row, raid_start_date }
        openOnTeam('')
        render(<AttendanceContent />)
        await screen.findByRole('rowheader', { name: 'Aldra' }, { timeout: 5000 })
        expect(new Set(state.raidsFrom)).toEqual(new Set([readFrom]))
        const [{ dates }] = vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/raid-events/ensure').map(([, init]) => JSON.parse(String(init?.body)))
        expect(dates[0]).toBe(createdFrom)

        // The table has a column for each of those raids, and none for an older one.
        const columns = screen.getAllByRole('columnheader').flatMap(header => {
          const [, month, date] = header.textContent!.match(/^[A-Z][a-z]? (\d+)\/(\d+)$/) ?? []
          return month ? [`2026-${month.padStart(2, '0')}-${date.padStart(2, '0')}`] : []
        })
        const raids = (tables.raid_events as Row[]).map(raid => String(raid.raid_date))
        expect(columns.filter(date => date <= day).sort()).toEqual(raids.filter(date => date >= readFrom && date <= day))
      })

      it('reads the weeks of the team that counts the most in All teams, and creates no older raids for it', async () => {
        saturdayGuild('2026-12-26', isWednesday)
        state.weeks = { red: 8, blue: 2 }
        openOnTeam('')
        render(<AttendanceContent />)
        await screen.findByRole('rowheader', { name: 'Aldra' }, { timeout: 5000 })
        expect(new Set(state.raidsFrom)).toEqual(new Set(['2026-10-27']))
        const [{ dates }] = vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/raid-events/ensure').map(([, init]) => JSON.parse(String(init?.body)))
        expect(dates[0]).toBe('2026-11-28')
      })

      // The table groups raids by raid week, Saturday to Friday, so one group can hold raids on both sides of a reset.
      describe('the raids its table fades', () => {
        const isDate = /^[A-Z][a-z]? (\d+)\/(\d+)$/
        const faded = (element: Element, look: string) => element.classList.contains(look)
        /** A raider's mark and the date above it, for every raid in the table. */
        const columnsOf = async (name: string) => {
          const row = (await screen.findByRole('rowheader', { name }, { timeout: 5000 })).closest('tr')!
          const marks = within(row).getAllByRole('img')
          const columns = screen.getAllByRole('columnheader').filter(header => isDate.test(header.textContent!)).map((header, i) => {
            const [, month, date] = header.textContent!.match(isDate)!
            return { date: `2026-${month.padStart(2, '0')}-${date.padStart(2, '0')}`, header, mark: marks[i] }
          }).sort((a, b) => a.date.localeCompare(b.date))
          expect(columns).toHaveLength(marks.length)
          return columns
        }

        it.each([
          // 19 and 20 December count. 23 and 24 December, in the same group, wait for the reset.
          ['on the day before the reset', '2026-12-28', [], ['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'], ['Nov 14', 'Dec 26']],
          // Those now count, and so do 26 and 27 December. The rest of their group is still to come.
          ['on the day of the reset', '2026-12-29', ['2026-11-25', '2026-11-26', '2026-11-28', '2026-11-29'], [], ['Nov 14', 'Nov 21']],
        ])('are the ones outside the weeks that count, %s', async (_when, day, nowTooOld, tooNew, weeksFaded) => {
          saturdayGuild(day, isWednesday)
          // The page reads no raids from before the weeks that count. With them there too, the table shows where the weeks start.
          state.keepOlderRaids = true
          openOnTeam('')
          render(<AttendanceContent />)
          const columns = await columnsOf('Aldra')
          const headers = screen.getAllByRole('columnheader')
          const datesWhere = (keep: (column: typeof columns[number]) => boolean) => columns.filter(keep).map(({ date }) => date)

          // Everything the page draws for a raid agrees: its label, its mark and its date.
          const tooOld = ['2026-11-18', '2026-11-19', '2026-11-21', '2026-11-22', ...nowTooOld]
          const upcoming = ['2026-12-30', '2026-12-31']
          expect(datesWhere(({ mark }) => mark.getAttribute('aria-label')!.endsWith(', outside the scoring window'))).toEqual([...tooOld, ...tooNew])
          expect(datesWhere(({ mark }) => faded(mark, 'opacity-50'))).toEqual([...tooOld, ...tooNew])
          expect(datesWhere(({ header }) => faded(header, 'text-muted-foreground/30'))).toEqual([...tooOld, ...tooNew, ...upcoming])

          // A group fades only when none of its raids count.
          expect(headers.filter(header => header.textContent!.startsWith('Week of ') && faded(header, 'text-muted-foreground/50'))
            .map(header => header.textContent!.replace('Week of ', '')).reverse()).toEqual(weeksFaded)
        })

        it("are also the ones too old for a raider's own team in All teams", async () => {
          // Red counts 2 weeks, from 8 December. 5 and 6 December are too old for Aldra, and 9 and 10 December, in the same group, count.
          saturdayGuild('2026-12-28', isWednesday)
          state.weeks.red = 2
          tables.raid_team_members = [{
            guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red',
            raid_teams: { id: 'red', name: 'Red', sort_order: 0, raid_days_override: WED_THU, rolling_weeks_override: 2 },
          }]
          openOnTeam('')
          render(<AttendanceContent />)

          const tooNew = ['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27']
          const tooOldForRed = ['2026-11-25', '2026-11-26', '2026-11-28', '2026-11-29', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06']
          // Borin is on no team, so the guild's 4 weeks count for them.
          for (const [name, outside] of [['Aldra', [...tooOldForRed, ...tooNew]], ['Borin', tooNew]] as const) {
            const columns = await columnsOf(name)
            expect(columns.filter(({ mark }) => mark.getAttribute('aria-label')!.endsWith(', outside the scoring window')).map(({ date }) => date), name).toEqual(outside)
            // The date above a raid fades only when it counts for nobody. 30 and 31 December are still to come.
            expect(columns.filter(({ header }) => faded(header, 'text-muted-foreground/30')).map(({ date }) => date)).toEqual([...tooNew, '2026-12-30', '2026-12-31'])
          }
        })
      })
    })

    it('gives the same points everywhere in a Free guild that kept its teams', async () => {
      state.tier = 'free'
      set([0, 2], 2)
      const all = await scores()
      expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 8])))
    }, 60_000)

    it("goes by the busiest team's own raid days", async () => {
      set([0, 2], 2)
      state.blueDays = { raid_days_per_week: 3, first_raid_day: blueOne, second_raid_day: blueTwo, third_raid_day: redOne }
      const all = await scores()
      expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 12])))
    }, 60_000)

    // GH #619. Aldra is on Red and on Blue.
    describe('and Aldra is on both teams', () => {
      const setBoth = (made: number[], minimum: number | null, over: Row = {}, blueDays: RaidDaysOverride = blueNights) => {
        set(made, minimum, over)
        state.blueDays = blueDays
        tables.raid_team_members = [
          ...(tables.raid_team_members as Row[]),
          { guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red', sort_order: 0, raid_days_override: redNights } },
          { guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'blue', raid_teams: { id: 'blue', name: 'Blue', sort_order: 1, raid_days_override: blueDays } },
        ]
      }
      const scoresOnBoth = async (): Promise<Record<string, number>> => ({
        ...await scores(),
        ...(state.tier === 'pro' && {
          'attendance red': await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red'),
          'attendance blue': await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'blue'),
        }),
      })

      it.each([
        ['one raid with each team', [0, 4], null, 'points-per-raid', 8],
        ['only Red raids', [0, 2], null, 'points-per-raid', 8],
        ['more raids than either team holds', [0, 2, 4], null, 'points-per-raid', 8],
        ['one raid a week', [4], null, 'points-per-raid', 4],
        ['one raid a week, when one is enough', [4], 1, 'points-per-raid', 8],
        ['one raid with each team', [0, 4], null, 'linear', 20],
        ['one raid a week', [4], null, 'linear', 10],
        ['one raid with each team, when one is enough', [0, 4], 1, 'linear', 20],
      ])('gives the same points everywhere for %s a week (%#)', async (_name, made, minimum, attendance_type, points) => {
        setBoth(made, minimum, { attendance_type })
        const all = await scoresOnBoth()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
      }, 60_000)

      it('gives the same points everywhere in a Free guild that kept its teams', async () => {
        state.tier = 'free'
        setBoth([0, 4], null)
        const all = await scoresOnBoth()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 8])))
      }, 60_000)

      it("uses the better team's score where there is room for one, and each team's own on its page", async () => {
        // Blue raids once a week, so a Blue raid is all of its week and half of Red's.
        setBoth([4], null, { attendance_type: 'linear' }, { raid_days_per_week: 1, first_raid_day: blueOne })
        const { 'loot rankings red': rankedRed, 'attendance red': red, ...others } = await scoresOnBoth()
        expect([rankedRed, red]).toEqual([10, 10])
        expect(others).toEqual(Object.fromEntries(Object.keys(others).map(place => [place, 20])))
      }, 60_000)

      it('takes the team they made the minimum raids on, everywhere', async () => {
        // Seven of eight Red raids. They cover all four Blue raids, but four is under the minimum.
        setBoth([0, 2], null, {
          attendance_type: 'linear', new_member_mode: 'minimum_gate', minimum_raid_days_enabled: true, minimum_raid_days: 5,
        }, { raid_days_per_week: 1, first_raid_day: blueOne })
        tables.attendance_records = (tables.attendance_records as Row[]).slice(1)
        const all = await scores(['red'])
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 17.5])))
        expect(await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'blue')).toBe(20)
      }, 60_000)

      describe.each(NEW_MEMBER_MODES)('and joined two weeks ago, in a guild on %s', (_mode, over) => {
        it.each([
          ['for every Red raid since', [0, 2], {}, 20],
          ['for half of the Red raids since', [0], {}, 10],
          ['for every raid since, when the guild scores their teams together', [0, 2, 4, 5], { combined_team_attendance: true }, 20],
          ['for every Red raid since, when the guild scores their teams together', [0, 2], { combined_team_attendance: true }, 10],
        ])('gives the same points everywhere %s', async (_name, made, together, points) => {
          setBoth(made, null, { attendance_type: 'linear', ...over, ...together })
          joinHalfway()
          const all = await scoresOnBoth()
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
        }, 60_000)

        it("doesn't count a team's raids from the night of an older raid with the other team", async () => {
          setBoth([0, 2], null, { attendance_type: 'linear', ...over })
          joinHalfway()
          // An extra Blue raid in the first week, which Aldra is marked on. Red's raids still count from when they joined.
          const extra = { ...raidOn(0, 4), id: 'blue-extra', is_bonus: true }
          tables.raid_events = [...tables.raid_events as Row[], extra]
          tables.attendance_records = [...tables.attendance_records as Row[], mark('a', extra.id, { status: 'attended' })]
          const { 'loot rankings blue': rankedBlue, 'attendance blue': blue, ...all } = await scoresOnBoth()
          // Blue's count from the extra one: 1 of 8, and the 4 Red raids make up for 4 more.
          expect([rankedBlue, blue]).toEqual([12.5, 12.5])
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 20])))
        }, 60_000)
      })

      it('says which team the score is from, and which raids made up for a missed one', async () => {
        setBoth([4], null, { attendance_type: 'linear' }, { raid_days_per_week: 1, first_raid_day: blueOne })
        openOnTeam('')
        const allTeams = render(<AttendanceContent />)
        expect(await screen.findByText(/Your attendance with Blue, your best team/, undefined, { timeout: 5000 })).toBeInTheDocument()
        allTeams.unmount()

        const overview = render(<DashboardContent />)
        expect(await screen.findByText('With Blue, your best team', undefined, { timeout: 5000 })).toBeInTheDocument()
        expect(screen.queryByText('Missed raids')).not.toBeInTheDocument()
        overview.unmount()

        // On Red's page, each Blue raid makes up for one of the two Red raids they missed that week.
        openOnTeam('red')
        render(<AttendanceContent />)
        const toggle = await screen.findByRole('button', { name: 'Which raids counted?' }, { timeout: 5000 })
        expect(screen.queryByText(/your best team/)).not.toBeInTheDocument()
        fireEvent.click(toggle)
        const reasons = within(document.getElementById(toggle.getAttribute('aria-controls')!)!).getAllByRole('listitem')
          .map(item => item.textContent!.replace(/^.*\d · /, ''))
        expect(reasons.filter(reason => reason === 'Blue' + 'Attended · Counts')).toHaveLength(4)
        expect(reasons.filter(reason => reason === 'Red' + 'No record · Covered by another raid')).toHaveLength(4)
        expect(reasons.filter(reason => reason === 'Red' + 'No record · Counts')).toHaveLength(4)
      }, 60_000)

      describe('and the guild scores all their teams together', () => {
        const setTogether = (made: number[], minimum: number | null = null, over: Row = {}) =>
          setBoth(made, minimum, { combined_team_attendance: true, attendance_type: 'linear', ...over })

        it.each([
          ['every raid of both teams', [0, 2, 4, 5], null, 'linear', 20],
          // Their best team would hide this: 20 with Red.
          ['only Red raids', [0, 2], null, 'linear', 10],
          ['one raid with each team', [0, 4], null, 'linear', 10],
          ['one raid with each team, when two are enough', [0, 4], 2, 'linear', 20],
          ['only Red raids', [0, 2], null, 'points-per-raid', 8],
          ['every raid of both teams', [0, 2, 4, 5], null, 'points-per-raid', 16],
        ])('gives the same points everywhere for %s a week (%#)', async (_name, made, minimum, attendance_type, points) => {
          setTogether(made, minimum, { attendance_type })
          const all = await scoresOnBoth()
          expect(Object.keys(all)).toEqual(expect.arrayContaining(['loot rankings red', 'loot rankings blue', 'attendance red', 'attendance blue', 'bot', 'addon sync']))
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
        }, 60_000)

        it('gives the same points everywhere in a Free guild that kept its teams', async () => {
          state.tier = 'free'
          setTogether([0, 2])
          const all = await scoresOnBoth()
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 10])))
        }, 60_000)

        it("counts the guild's weeks everywhere, not a team's own", async () => {
          setTogether([0, 2])
          state.weeks.red = 2
          tables.raid_team_members = (tables.raid_team_members as Row[]).map(row => row.raid_team_id === 'red'
            ? { ...row, raid_teams: { ...row.raid_teams as Row, rolling_weeks_override: 2 } }
            : row)
          // Aldra made Red's raids only in the last two of the guild's four weeks: 4 of 16.
          const firstCounted = toDateString(dateOf(2, 0))
          tables.attendance_records = (tables.attendance_records as Row[]).filter(row => String(row.raid_event_id).slice(-10) >= firstCounted)
          const all = await scoresOnBoth()
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 5])))
        }, 60_000)

        it('lets a raid with a team they are not on cover a miss, the same everywhere', async () => {
          setTogether([0, 4])
          tables.raid_team_members = (tables.raid_team_members as Row[]).filter(row => row.character_id !== 'char-a' || row.raid_team_id === 'red')
          const all = await scores(['red'])
          expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 20])))
          expect(await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')).toBe(20)
        }, 60_000)

        it('says the score is from all their teams, and lists the raids missed with each', async () => {
          setTogether([0, 2])
          const overview = render(<DashboardContent />)
          expect(await screen.findByText('Across all your teams', undefined, { timeout: 5000 })).toBeInTheDocument()
          expect(screen.getByText('8 of 16 raids')).toBeInTheDocument()
          expect(screen.getByText('Missed raids')).toBeInTheDocument()
          expect(screen.queryByText(/your best team/)).not.toBeInTheDocument()
          overview.unmount()

          // Red's page shows Red's raiders and raids, and still explains the whole score.
          openOnTeam('red')
          render(<AttendanceContent />)
          const toggle = await screen.findByRole('button', { name: 'Which raids counted?' }, { timeout: 5000 })
          expect(screen.getByText(/Your attendance across all your teams/)).toBeInTheDocument()
          expect(screen.getByText(/Credit counts the raids of every team a raider is on\./)).toBeInTheDocument()
          expect(screen.queryByRole('rowheader', { name: 'Borin' })).not.toBeInTheDocument()
          const cells = within(screen.getByRole('rowheader', { name: 'Aldra' }).closest('tr')!).getAllByRole('img')
          expect(cells.filter(cell => cell.getAttribute('aria-label') === 'Attended')).toHaveLength(8)
          expect(cells.some(cell => cell.getAttribute('aria-label') === 'No record')).toBe(false)

          fireEvent.click(toggle)
          const reasons = within(document.getElementById(toggle.getAttribute('aria-controls')!)!).getAllByRole('listitem')
            .map(item => item.textContent!.replace(/^.*\d · /, ''))
          expect(reasons.filter(reason => reason === 'Red' + 'Attended · Counts')).toHaveLength(8)
          expect(reasons.filter(reason => reason === 'Blue' + 'No record · Counts')).toHaveLength(8)
        }, 60_000)
      })
    })

    // Blue raided on the guild's nights for two weeks, then moved to nights of its own.
    describe('and Aldra was on vacation in the third week', () => {
      const setAway = (made: number[], over: Row = {}) => {
        set(made, null, { vacation_weeks_enabled: true, ...over })
        const week = NIGHTS.map(night => raidId(2, night))
        tables.attendance_records = (tables.attendance_records as Row[]).filter(row => !week.includes(String(row.raid_event_id)))
        tables.raid_team_members = [
          ...(tables.raid_team_members as Row[]),
          { guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red', sort_order: 0, raid_days_override: redNights } },
        ]
        tables.vacation_weeks = [
          { id: 'off-1', guild_id: 'guild-1', character_id: 'char-a', week_start: toDateString(dateOf(2, 0)) },
          // Someone else's week off is no help to Aldra.
          { id: 'off-2', guild_id: 'guild-1', character_id: 'char-b', week_start: toDateString(dateOf(0, 0)) },
        ]
      }
      afterEach(() => { delete tables.vacation_weeks })

      it.each([
        ['every other raid', [0, 2], 'points-per-raid', {}, 8],
        ['every other raid', [0, 2], 'linear', {}, 20],
        ['every other raid', [0, 2], 'breakpoint', { max_attendance_threshold: 1, max_attendance_bonus: 20 }, 20],
        ['half of the others', [0], 'linear', {}, 12.5],
        ['every other raid, in a guild that turned vacation weeks off', [0, 2], 'points-per-raid', { vacation_weeks_enabled: false }, 6],
        ['every other raid, in a guild that turned vacation weeks off', [0, 2], 'linear', { vacation_weeks_enabled: false }, 15],
      ])('gives the same points everywhere for %s (%#)', async (_name, made, attendance_type, over, points) => {
        setAway(made, { attendance_type, ...over })
        const all = await scores(['red'])
        expect(Object.keys(all)).toEqual(expect.arrayContaining(['bot', 'addon sync']))
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
        expect(await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'red')).toBe(points)
      }, 60_000)

      it('shows the week as vacation, never as raids they missed', async () => {
        setAway([0, 2], { attendance_type: 'linear' })
        const overview = render(<DashboardContent />)
        expect(await screen.findByText('8 of 8 raids', undefined, { timeout: 5000 })).toBeInTheDocument()
        expect(screen.queryByText('Missed raids')).not.toBeInTheDocument()
        overview.unmount()

        openOnTeam('red')
        render(<AttendanceContent />)
        const toggle = await screen.findByRole('button', { name: 'Which raids counted?' }, { timeout: 5000 })
        const cells = within(screen.getByRole('rowheader', { name: 'Aldra' }).closest('tr')!).getAllByRole('img').map(cell => cell.getAttribute('aria-label'))
        expect(cells.filter(label => label === 'Vacation')).toHaveLength(2)
        expect(cells).not.toContain('No record')
        fireEvent.click(toggle)
        const reasons = within(document.getElementById(toggle.getAttribute('aria-controls')!)!).getAllByRole('listitem').map(item => item.textContent)
        expect(reasons.filter(reason => reason?.endsWith('Vacation · Counts as made'))).toHaveLength(2)
        expect(reasons.filter(reason => reason?.endsWith('Attended · Counts'))).toHaveLength(6)
      }, 60_000)

      it('leaves the feature off the page of a guild that does not use it', async () => {
        setAway([0, 2], { vacation_weeks_enabled: false })
        openOnTeam('red')
        render(<AttendanceContent />)
        await screen.findByRole('button', { name: 'Which raids counted?' }, { timeout: 5000 })
        expect(screen.queryByText(/vacation/i)).not.toBeInTheDocument()
        expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/api/attendance/vacations'))).toBe(false)
      }, 60_000)
    })

    describe('and Blue changed its nights after two weeks', () => {
      const THIRD_NIGHT = 3
      /** `missed` are the raids Aldra, on Blue, did not make. Borin made every raid but the empty ones. */
      const setBlueMoved = ({ before, missed = [], empty = [], minimum = null, over = {} }: {
        before: number[]; missed?: string[]; empty?: [number, number][]; minimum?: number | null; over?: Row
      }) => {
        set([], minimum, over)
        tables.expansions = { ...expansion, ...redNights }
        state.redDays = null
        state.blueDays = blueNights
        state.blueHistory = [
          { days: before.map(night => dateOf(0, night).getDay()), effective_from: '2020-01-01' },
          { days: [blueOne, blueTwo], effective_from: toDateString(dateOf(2, 0)) },
        ]
        const blueRaid = (week: number, night: number) => ({ ...raidOn(week, night), id: `${week}-${night}`, raid_team_id: 'blue' })
        const held = WEEKS.flatMap(week => (week < 2 ? before : [4, 5]).map(night => blueRaid(week, night)))
        tables.raid_events = [...held, ...empty.map(([week, night]) => blueRaid(week, night))]
        tables.attendance_records = held.flatMap(raid => [
          mark('b', raid.id, { status: 'attended' }),
          ...(missed.includes(raid.id) ? [] : [mark('a', raid.id, { status: 'attended' })]),
        ])
        const blueTeam = { id: 'blue', name: 'Blue', raid_days_override: blueNights, schedule_history: state.blueHistory }
        tables.raid_team_members = ['a', 'b'].map(id => ({
          guild_id: 'guild-1', character_id: `char-${id}`, raid_team_id: 'blue', raid_teams: blueTeam,
        }))
      }
      const scoresWithBlue = async () => ({
        ...await scores(['blue']),
        'attendance blue': await readPage(AttendanceContent, /AldraMember(\d+\.\d\d)/, 'blue'),
      })

      it.each([
        ['points-per-raid', null, 7],
        ['points-per-raid', 2, 7],
        ['linear', null, 17.5],
      ])('counts the raids on its old nights everywhere (%s, weekly minimum %s)', async (attendance_type, minimum, points) => {
        setBlueMoved({ before: [0, 2], missed: ['0-0'], minimum, over: { attendance_type } })
        const all = await scoresWithBlue()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, points])))
      }, 60_000)

      it('counts the raids on its old nights in a Free guild that kept its teams', async () => {
        state.tier = 'free'
        setBlueMoved({ before: [0, 2, THIRD_NIGHT], missed: ['0-0', '0-2', '0-3'], over: { attendance_type: 'linear' } })
        const all = await scores()
        // 7 of the 10 raids.
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 14])))
      }, 60_000)

      it('counts all three raids of a week from when it raided three nights', async () => {
        setBlueMoved({ before: [0, 2, THIRD_NIGHT] })
        const all = await scoresWithBlue()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 10])))
      }, 60_000)

      it('gives a full week from then to a raider who made the weekly minimum', async () => {
        setBlueMoved({ before: [0, 2, THIRD_NIGHT], missed: ['0-0', '1-0'], minimum: 2 })
        const all = await scoresWithBlue()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 10])))
      }, 60_000)

      it('never counts an empty raid on an old night', async () => {
        setBlueMoved({ before: [0], empty: [[0, 2], [1, 2]], over: { attendance_type: 'linear' } })
        state.blueHistory![0].days.push(redTwo)
        const all = await scoresWithBlue()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 20])))
      }, 60_000)

      it("goes by the guild's raid days now when Blue follows them, not by the saved history", async () => {
        setBlueMoved({ before: [4, 5] })
        tables.expansions = { ...expansion, ...blueNights }
        state.blueDays = null
        // Changing the guild's days adds nothing to the history of a team that follows them.
        state.blueHistory = [{ days: [redOne, redTwo], effective_from: '2020-01-01' }]
        tables.raid_team_members = (tables.raid_team_members as Row[]).map(member => ({
          ...member, raid_teams: { id: 'blue', name: 'Blue', raid_days_override: null, schedule_history: state.blueHistory },
        }))
        const all = await scoresWithBlue()
        expect(all).toEqual(Object.fromEntries(Object.keys(all).map(place => [place, 8])))
      }, 60_000)

      it("doesn't warn in Attendance that those raids don't count", async () => {
        setBlueMoved({ before: [2, THIRD_NIGHT] })
        for (const team of ['blue', '']) {
          openOnTeam(team)
          const { container, unmount } = render(<AttendanceContent />)
          await waitFor(() => expect(container.textContent).toMatch(/AldraMember\d/), { timeout: 5000 })
          expect(container.textContent).not.toContain('outside your raid schedule')
          unmount()
        }
      }, 60_000)
    })

    // The guild and Red raid on Red's two nights. Blue has three nights of its own, outside the guild's raid days.
    describe("and Blue's are outside the guild's raid days", () => {
      const setBlueOutside = (made: number[], team: 'blue' | null, minimum: number | null, over: Row = {}) => {
        set(made, minimum, { max_attendance_threshold: 0.9, middle_attendance_threshold: 0.5, middle_attendance_bonus: 10, ...over })
        const ownNights = { ...blueNights, raid_days_per_week: 3, third_raid_day: dateOf(0, 6).getDay() }
        tables.expansions = { ...expansion, ...redNights }
        state.redDays = null
        state.blueDays = ownNights
        const raidsOn = (nights: number[]) => WEEKS.flatMap(week => nights.map(night => raidOn(week, night)))
        // Borin and Cass are marked on their team's raids, but nobody is marked on Blue's last night.
        const marks = raidsOn(NIGHTS).map(raid => mark(raid.raid_team_id === 'blue' ? 'b' : 'c', raid.id, { status: 'attended' }))
        // A raid with no team on Red's first night, which a Blue raider does not owe.
        const noTeam = team ? WEEKS.map(week => ({ ...raidOn(week, 0), id: `none-${week}`, raid_team_id: null })) : []
        tables.raid_events = [...raidsOn([...NIGHTS, 6]), ...noTeam]
        tables.attendance_records = [
          ...(tables.attendance_records as Row[]), ...marks, ...noTeam.map(raid => mark('c', raid.id, { status: 'attended' })),
        ]
        tables.raid_team_members = [
          { guild_id: 'guild-1', character_id: 'char-b', raid_team_id: 'blue', raid_teams: { raid_days_override: ownNights } },
          { guild_id: 'guild-1', character_id: 'char-c', raid_team_id: 'red', raid_teams: { raid_days_override: null } },
          ...(team ? [{ guild_id: 'guild-1', character_id: 'char-a', raid_team_id: team, raid_teams: { id: team, name: 'Blue', raid_days_override: ownNights } }] : []),
        ]
      }
      const everywhere = (all: object, score: number) => Object.fromEntries(Object.keys(all).map(place => [place, score]))

      describe.each([
        ['points-per-raid', null, { backup: 8, blue: 8 }],
        ['points-per-raid', 2, { backup: 8, blue: 12 }],
        ['linear', null, { backup: 20, blue: 13.33 }],
        ['linear', 2, { backup: 20, blue: 20 }],
        ['breakpoint', null, { backup: 20, blue: 10 }],
        ['breakpoint', 2, { backup: 20, blue: 20 }],
      ])('%s, weekly minimum %s', (attendance_type, minimum, points) => {
        // A guild that leaves Premium keeps its teams, so the score stays the same.
        it.each(['pro', 'free'] as const)('gives a raider on no team who makes every Red raid the same score everywhere (%s guild)', async tier => {
          state.tier = tier
          setBlueOutside([0, 2], null, minimum, { attendance_type })
          const all = await scores()
          expect(all).toEqual(everywhere(all, points.backup))
        }, 60_000)

        it.each(['pro', 'free'] as const)('gives a Blue raider who makes two of three raids the same score everywhere (%s guild)', async tier => {
          state.tier = tier
          setBlueOutside([4, 5], 'blue', minimum, { attendance_type })
          const all = await scores(['blue'])
          expect(all).toEqual(everywhere(all, points.blue))
        }, 60_000)
      })

      it("counts the guild's weeks in a Free guild, not the kept team's own number", async () => {
        state.tier = 'free'
        setBlueOutside([4, 5, 6], 'blue', null, { attendance_type: 'linear' })
        state.weeks.blue = 2
        // Aldra made every Blue raid, but only in the last two of the guild's four weeks.
        const firstCounted = toDateString(dateOf(2, 0))
        tables.attendance_records = (tables.attendance_records as Row[])
          .filter(row => row.character_id !== 'char-a' || String(row.raid_event_id).slice(-10) >= firstCounted)
        const all = await scores()
        expect(all).toEqual(everywhere(all, 10))
      }, 60_000)

      it('shows no team picker or team names in a Free guild', async () => {
        state.tier = 'free'
        setBlueOutside([4, 5], 'blue', null)
        for (const [Page, text] of [
          [DashboardContent, /Standing [\d.]+: attendance/], [MasterSheetContent, /Aldra\d/], [AttendanceContent, /AldraMember\d/],
        ] as const) {
          const { container, unmount } = render(<Page />)
          await waitFor(() => expect(container.textContent).toMatch(text), { timeout: 5000 })
          expect(screen.queryByRole('combobox', { name: 'Team' })).not.toBeInTheDocument()
          expect(container.textContent).not.toMatch(/\b(Red|Blue)\b/)
          unmount()
        }
      }, 60_000)

      it.each(['pro', 'free'] as const)("warns in Attendance about Red's raids there, not about Blue's (%s guild)", async tier => {
        state.tier = tier
        const openAllTeams = async () => {
          openOnTeam('')
          const { container, unmount } = render(<AttendanceContent />)
          await waitFor(() => expect(container.textContent).toMatch(/AldraMember\d/), { timeout: 5000 })
          const text = container.textContent
          unmount()
          return text
        }
        setBlueOutside([4, 5], 'blue', null)
        expect(await openAllTeams()).not.toContain('outside your raid schedule')

        const stray = { ...raidOn(0, 4), id: 'red-stray', raid_team_id: 'red' }
        tables.raid_events = [...(tables.raid_events as Row[]), stray]
        tables.attendance_records = [...(tables.attendance_records as Row[]), mark('c', stray.id)]
        expect(await openAllTeams()).toContain('1 tracked raid fall outside your raid schedule')
      }, 60_000)
    })
  })
})
