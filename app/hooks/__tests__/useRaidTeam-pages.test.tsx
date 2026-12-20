import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'

import { getAttendanceWindowStart } from '@/domain/scoring'
import { parseDate, toDateString } from '@/utils/date'
import AttendanceContent from '../../(app)/attendance/components/AttendanceContent'
import LootSubmissionsContent from '../../(app)/loot-submissions/components/LootSubmissionsContent'
import MasterSheetContent from '../../(app)/master-sheet/components/MasterSheetContent'
import RaidTrackingPage from '../../(app)/raid-tracking/_client'

// The pages that scope by raid team, with the real hook. When the teams could
// not be read, none of them may act as if the guild had no teams.
//
// Aldra raids with Red, the default team. Borin raids with Blue.

type Row = Record<string, unknown>

const state = vi.hoisted(() => ({
  teams: 'ok' as 'ok' | 'failed' | 'none',
  /** Red's own raid days; null follows the guild's Tuesday and Thursday. */
  redDays: null as { raid_days_per_week: number; first_raid_day: number; second_raid_day: number | null } | null,
  /** Each team's own number of attendance weeks; null follows the guild's 4. */
  weeks: { red: null, blue: null } as Record<'red' | 'blue', number | null>,
  query: '',
  /** The earliest raid day each read of the raids asked for. */
  raidsFrom: [] as unknown[],
  listeners: new Set<() => void>(),
}))

vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    user: { id: 'user-a' },
    isOfficer: true,
    activeGuild: { id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1', subscription_tier: 'pro', created_at: '2026-01-01' },
    activeCharacter: { id: 'char-a', name: 'Aldra', class: null },
    currentExpansion: {
      expansion_id: 'exp-1', expansion_name: 'Classic', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4,
      raid_start_date: new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10),
    },
    loading: false,
    hasPermission: () => true,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/ExpansionContext', () => {
  const value = { guildExpansions: [] }
  return { useExpansionData: () => value }
})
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

const WEDNESDAY = 3
const today = toDateString(new Date())
const mage = { name: 'Mage', color_hex: '#3FC7EB' }
const list = (id: string, name: string) => ({
  id: `list-${id}`, status: 'pending', resubmission_count: 0, submitted_at: '2026-12-01T00:00:00Z', review_notes: null,
  character_id: `char-${id}`, expansion_id: 'exp-1', phase: 1, character: { name, class: mage },
})
const settings = { guild_id: 'guild-1', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4, rolling_attendance_weeks: 4 }
const events = [
  { id: 'event-red', raid_date: today, is_skipped: false, is_bonus: true, raid_team_id: 'red' },
  { id: 'event-blue', raid_date: today, is_skipped: false, is_bonus: true, raid_team_id: 'blue' },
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
    const read = () => {
      if (table !== 'raid_teams') return { data: rows, error: null }
      if (state.teams === 'failed') return { data: null, error: { message: 'boom' } }
      return { data: state.teams === 'none' ? [] : [{ id: 'red', name: 'Red', is_default: true, raid_days_override: state.redDays, rolling_weeks_override: state.weeks.red }, { id: 'blue', name: 'Blue', is_default: false, rolling_weeks_override: state.weeks.blue }], error: null }
    }
    rows = tables[table] ?? []
    const filter = (keep: (row: Row) => boolean) => { if (Array.isArray(rows)) rows = rows.filter(keep) }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'neq', 'gte', 'lte', 'lt', 'is', 'not', 'or', 'order', 'range', 'limit', 'single', 'maybeSingle']) chain[method] = () => chain
    if (table === 'raid_events') chain.gte = (_column: string, value: unknown) => { state.raidsFrom.push(value); return chain }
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
  const client = { from }
  return { createClient: () => client }
})

const member = (id: string, name: string) => ({ user_id: `user-${id}`, role: 'Member', joined_at: null, characters: [{ id: `char-${id}`, name, class: mage }] })
const api: Record<string, unknown> = {
  '/api/guild-settings': { settings },
  '/api/guild-members': { members: [member('a', 'Aldra'), member('b', 'Borin')] },
  '/api/raid-events/ensure': { events },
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
  state.redDays = null
  state.weeks = { red: null, blue: null }
  tables.raid_events = events
  tables.expansions = expansion
  state.query = ''
  state.raidsFrom = []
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
    id: `event-${days}`, raid_date: toDateString(new Date(Date.now() - days * 86_400_000)), is_skipped: false, is_bonus: true, raid_team_id: null,
  }))
  beforeEach(() => { tables.raid_events = raids })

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

  it('follow the team that is picked, and are the guild\'s for All teams', async () => {
    state.weeks = { red: 8, blue: 2 }
    render(<AttendanceContent />)
    await row('Aldra')
    expect(weeksShown()).toEqual([8, 8, 8, 8])

    // Aldra is not on Blue, so only the table is left to say it.
    pick('blue')
    await row('Borin')
    expect(weeksShown()).toEqual([2])
    expect(markedOutside('Borin')).toEqual([true, true])

    pick('')
    await row('Aldra')
    expect(weeksShown()).toEqual([4, 4, 4, 4])
    expect(markedOutside('Aldra')).toEqual([false, true])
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
  const daysAgo = (days: number) => toDateString(new Date(Date.now() - days * 86_400_000))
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
})
