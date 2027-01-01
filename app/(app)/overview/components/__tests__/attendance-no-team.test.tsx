import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

import { getAttendanceWindowStart } from '@/domain/scoring'
import { parseDate, toDateString } from '@/utils/date'
import DashboardContent from '../DashboardContent'

// The real Overview, for one raider in a guild with two teams. Red and Blue
// share the first two nights; the last two are Red's alone.

type Row = Record<string, unknown>

const guild = vi.hoisted(() => ({ id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1', subscription_tier: 'pro', created_at: '2026-01-01' }))
vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    user: { id: 'user-a' },
    isOfficer: false,
    activeGuild: guild,
    activeCharacter: { id: 'char-a', name: 'Aldra', class: null },
    currentExpansion: { expansion_id: 'exp-1', expansion_name: 'Classic', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4 },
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
vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn(), usePagePerf: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  const query = new URLSearchParams()
  return { useRouter: () => router, usePathname: () => '/overview', useSearchParams: () => query }
})

const daysAgo = (days: number) => toDateString(new Date(Date.now() - days * 86_400_000))
// Always inside the 4 weeks that count, on any day of the week.
const raid = (team: string, days: number) => ({ id: `${team}-${days}`, raid_date: daysAgo(days), is_skipped: false, is_bonus: true, raid_team_id: team })
const mark = (raid_event_id: string, over: Row = {}) => ({
  character_id: 'char-a', raid_event_id, signed_up: false, attended: true, no_call_no_show: false,
  was_late: false, was_benched: false, is_excused: false, points_override: null, ...over,
})
const tables: Record<string, Row | Row[]> = {
  guild_settings: {
    guild_id: 'guild-1', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4, rolling_attendance_weeks: 4,
    attendance_type: 'linear', max_attendance_bonus: 4, use_signups: false, decimal_places: 2,
  },
  character_guild_memberships: { role: 'Member', joined_at: null, membership_status: 'full' },
  expansions: { id: 'exp-1', name: 'Classic', current_phase: 1, raid_start_date: null, raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4 },
  raid_tiers: [{ id: 'tier-1', name: 'Molten Core', phase: 1, is_active: true, list_mode: 'ranked' }],
  raid_events: [raid('red', 26), raid('blue', 26), raid('red', 20), raid('blue', 20), raid('red', 14), raid('red', 8)],
  attendance_records: [
    mark('red-26'), mark('blue-26', { attended: false, signed_up: true }),
    mark('blue-20', { attended: false, was_benched: true }),
    mark('red-14'),
  ],
}

const db = vi.hoisted(() => ({
  /** Each read of the raider's team waits for this. */
  teamRead: Promise.resolve() as Promise<void>,
  teamReadFails: false,
  /** How often the raider's marks were read: once for each time the page was scored. */
  timesScored: 0,
}))
vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    if (table === 'attendance_records') db.timesScored++
    let rows: unknown = tables[table] ?? []
    const filter = (keep: (row: Row) => boolean) => { if (Array.isArray(rows)) rows = rows.filter(keep) }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'neq', 'gte', 'lte', 'is', 'not', 'order', 'range', 'limit', 'single']) chain[method] = () => chain
    chain.maybeSingle = () => { if (Array.isArray(rows)) rows = rows[0] ?? null; return chain }
    chain.eq = (column: string, value: unknown) => { filter(row => !(column in row) || row[column] === value); return chain }
    chain.in = (column: string, values: unknown[]) => { filter(row => !(column in row) || values.includes(row[column])); return chain }
    chain.or = (either: string) => { if (table === 'raid_events') filter(row => either.includes(`raid_team_id.eq.${row.raid_team_id},`)); return chain }
    const isTeamRead = table === 'raid_team_members'
    const answer = () => isTeamRead && db.teamReadFails ? { data: null, error: { message: 'boom' } } : { data: rows, error: null, count: 0 }
    chain.then = (resolve: (value: unknown) => unknown) => (isTeamRead ? db.teamRead : Promise.resolve()).then(answer).then(resolve)
    return chain
  }
  const client = { from, rpc: async () => ({ data: [], error: null }) }
  return { createClient: () => client }
})

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [] }) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  guild.subscription_tier = 'pro'
  db.teamRead = Promise.resolve()
  db.teamReadFails = false
  db.timesScored = 0
})

describe('Attendance on Overview', () => {
  const day = (days: number) => new Date(Date.now() - days * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  it.each([
    ['counts any team\'s raids for a raider on no team, and lists the night they missed', [], '75%3 of 4 raids', [[8, 'No record'], [20, 'Benched']]],
    ['counts only their team\'s raids for a raider on a team', [{ character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red' } }],
      '50%2 of 4 raids', [[8, 'No record'], [20, 'No record']]],
  ] as [string, Row[], string, [number, string][]][])('%s', async (_name, teams, credit, missed) => {
    tables.raid_team_members = teams
    render(<DashboardContent />)
    await screen.findByText('Missed raids', undefined, { timeout: 5000 })
    const card = screen.getByText('Missed raids').closest('.p-5')!
    expect(card.textContent).toContain(credit)
    const listed = missed.map(([days, label]) => `${day(days)}${label}`)
    expect(card.textContent).toMatch(new RegExp(`Missed raids.*${listed.join('.*')}$`))
  }, 10_000)

  it.each([
    [2, '100%8 of 8 raids'],
    [null, '67%8 of 12 raids'],
  ])('gives two of three raids a week full credit when the weekly minimum is %s', async (minimum, credit) => {
    const firstDay = parseDate(getAttendanceWindowStart(undefined, 4))
    const weeks = [0, 7, 14, 21].map(week => [0, 2, 4].map(offset => {
      const date = new Date(firstDay)
      date.setDate(date.getDate() + week + offset)
      return { id: toDateString(date), raid_date: toDateString(date), is_skipped: false, is_bonus: true, raid_team_id: null }
    }))
    const before = { ...tables }
    Object.assign(tables, {
      raid_team_members: [],
      guild_settings: { ...tables.guild_settings, weekly_attendance_minimum: minimum },
      raid_events: weeks.flat(),
      attendance_records: weeks.flatMap(week => week.slice(0, 2)).map(event => mark(event.id)),
    })
    try {
      render(<DashboardContent />)
      await screen.findByText('Missed raids', undefined, { timeout: 5000 })
      expect(screen.getByText('Missed raids').closest('.p-5')!.textContent).toContain(credit)
    } finally {
      Object.assign(tables, before)
    }
  }, 10_000)

  // A guild that leaves Premium keeps its raiders' teams, and Loot Rankings and
  // Attendance still score by them.
  it.each([
    ['Premium', 'pro', 2],
    ['Premium', 'pro', null],
    ['Free', 'free', 2],
    ['Free', 'free', null],
  ])('pays a two-day team for two raids a week in a %s guild (%s), with a weekly minimum of %s', async (_plan, tier, minimum) => {
    guild.subscription_tier = tier
    const firstDay = parseDate(getAttendanceWindowStart(undefined, 4))
    const weeks = [0, 7, 14, 21].map(week => [0, 2, 4].map(offset => {
      const date = new Date(firstDay)
      date.setDate(date.getDate() + week + offset)
      return { id: toDateString(date), raid_date: toDateString(date), is_skipped: false, is_bonus: true, raid_team_id: 'red' }
    }))
    const before = { ...tables }
    Object.assign(tables, {
      raid_team_members: [{ guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red' } }],
      guild_settings: { ...tables.guild_settings, attendance_type: 'points-per-raid', max_attendance_bonus: 12, signup_weight: 0, weekly_attendance_minimum: minimum },
      raid_events: weeks.flat(),
      attendance_records: weeks.flatMap(week => week.slice(0, 2)).map(event => mark(event.id)),
      // The score card is only drawn for a raider with a list.
      loot_submission_items: [{ loot_item_id: 'item-a', rank: 50, slot: 1, submission: { id: 'list-1', character_id: 'char-a', guild_id: 'guild-1', status: 'approved' } }],
      raid_tiers: [{ id: 'tier-1', name: 'Onyxia', phase: 1, is_active: true, list_mode: 'ranked', master_sheet_visible: true, sort_order: 1 }],
      loot_items: [{ id: 'item-a', name: 'Item a', wowhead_id: 100, kind: 'item', need_key: null, boss_name: 'Onyxia', classification: 'Unlimited', raid_tier_id: 'tier-1', is_loot_council: false }],
    })
    try {
      render(<DashboardContent />)
      await screen.findByText(/Standing \d+: attendance/, undefined, { timeout: 5000 })
      expect(screen.getByText(/Standing \d+: attendance/).textContent).toContain('attendance 8 of 12')
    } finally {
      Object.assign(tables, before)
    }
  }, 10_000)

  it('counts only the raids of a team kept from Premium in a Free guild', async () => {
    guild.subscription_tier = 'free'
    tables.raid_team_members = [{ guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red' }]
    render(<DashboardContent />)
    await screen.findByText('Missed raids', undefined, { timeout: 5000 })
    const card = screen.getByText('Missed raids').closest('.p-5')!
    expect(card.textContent).toContain('50%2 of 4 raids')
  }, 10_000)

  const onRed = { guild_id: 'guild-1', character_id: 'char-a', raid_team_id: 'red', raid_teams: { id: 'red', name: 'Red' } }
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })

  it("shows no attendance until the raider's team is known", async () => {
    tables.raid_team_members = [onRed]
    let teamArrives = () => {}
    db.teamRead = new Promise(resolve => { teamArrives = resolve })
    const { container } = render(<DashboardContent />)
    await settle()
    expect(container.textContent).not.toMatch(/\d+ of \d+ raids/)
    teamArrives()
    await screen.findByText('Missed raids', undefined, { timeout: 5000 })
    expect(container.textContent).toContain('50%2 of 4 raids')
  }, 10_000)

  // A second load could finish first and leave the first one's score on the page.
  it.each([
    ['on a team', 'pro', [onRed]],
    ['on no team', 'pro', []],
    ['in a Free guild', 'free', [onRed]],
  ])('scores a raider %s once', async (_name, tier, teams) => {
    guild.subscription_tier = tier
    tables.raid_team_members = teams
    render(<DashboardContent />)
    await screen.findByText('Missed raids', undefined, { timeout: 5000 })
    await settle()
    expect(db.timesScored).toBe(1)
  }, 10_000)

  it("still loads when the raider's team can't be read", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.teamReadFails = true
    const { container } = render(<DashboardContent />)
    await waitFor(() => expect(container.textContent).toMatch(/\d+ of \d+ raids/), { timeout: 5000 })
    expect(screen.queryByText('Missed raids')).not.toBeInTheDocument()
  }, 10_000)
})
