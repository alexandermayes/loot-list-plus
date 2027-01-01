import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

import DashboardContent from '../DashboardContent'
import { formatMoment } from '@/utils/date'

// The real Overview: what "Recently received" says about the raider's own list.

type Row = Record<string, unknown>

const context = vi.hoisted(() => {
  const guild = { id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1', subscription_tier: 'free', created_at: '2026-01-01' }
  const raider = (id: string, name: string) => ({
    user: { id: 'user-a' },
    isOfficer: false,
    activeGuild: guild,
    activeCharacter: { id, name, class: null },
    currentExpansion: { expansion_id: 'exp-1', expansion_name: 'Classic', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 4 },
    loading: false,
    hasPermission: () => true,
  })
  return { withList: raider('char-a', 'Aldra'), withoutList: raider('char-b', 'Borin'), value: null as unknown }
})

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => context.value }))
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

const onList = (id: string, rank: number) => ({
  loot_item_id: id, rank, slot: 1,
  'submission.character_id': 'char-a',
  submission: { id: 'list-1', character_id: 'char-a', guild_id: 'guild-1', status: 'approved' },
})
const item = (id: string, wowhead_id: number) => ({
  id, name: `Item ${id}`, wowhead_id, kind: 'item', need_key: null, boss_name: 'Onyxia',
  classification: 'Unlimited', raid_tier_id: 'tier-1', is_loot_council: false,
})
const award = (id: string, loot_item: Row) => ({ id, character_id: 'char-a', awarded_date: '2026-12-19', loot_item, raid_tier: { name: 'Onyxia' } })

const tables: Record<string, Row | Row[]> = {
  guild_settings: { guild_id: 'guild-1', rolling_attendance_weeks: 4, attendance_type: 'linear', max_attendance_bonus: 4, decimal_places: 2 },
  character_guild_memberships: { role: 'Member', joined_at: null, membership_status: 'full' },
  expansions: { id: 'exp-1', name: 'Classic', current_phase: 1, raid_start_date: null },
  raid_tiers: [{ id: 'tier-1', name: 'Onyxia', phase: 1, is_active: true, list_mode: 'known', master_sheet_visible: true, sort_order: 1 }],
  loot_submission_items: [onList('a', 50), onList('b', 49)],
  loot_items: [item('a', 100), item('b', 200)],
}
let awardsFail = false
/** The filters of each read of a list table, to see whose rows it asked for. */
const listReads: unknown[][][] = []

vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    const filters: unknown[][] = []
    if (['loot_submissions', 'loot_submission_items', 'blp_tracking'].includes(table)) listReads.push(filters)
    let rows: unknown = tables[table] ?? []
    const filter = (keep: (row: Row) => boolean) => { if (Array.isArray(rows)) rows = rows.filter(keep) }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'neq', 'gte', 'lte', 'is', 'not', 'or', 'order', 'range', 'limit', 'single', 'maybeSingle']) chain[method] = () => chain
    chain.eq = (column: string, value: unknown) => { filters.push([column, value]); filter(row => !(column in row) || row[column] === value); return chain }
    chain.in = (column: string, values: unknown[]) => { filter(row => !(column in row) || values.includes(row[column])); return chain }
    chain.then = (resolve: (value: unknown) => unknown) => {
      const failed = table === 'loot_history' && awardsFail
      return Promise.resolve({ data: failed ? null : rows, error: failed ? { message: 'down' } : null, count: 0 }).then(resolve)
    }
    return chain
  }
  const client = { from, rpc: async () => ({ data: [], error: null }) }
  return { createClient: () => client }
})

beforeEach(() => {
  awardsFail = false
  context.value = context.withList
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [] }) })))
  tables.loot_history = [
    award('won-ring', { id: 'b', name: 'Item b', wowhead_id: 200, kind: 'item' }),
    // Awarded before the guild switched to ranked items, so not on the list any more.
    award('won-need', { id: 'need-1', name: 'Chest, Leather, Tank', wowhead_id: null, kind: 'need' }),
  ]
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Recently received on Overview', () => {
  it('counts only won items that are on the list', async () => {
    render(<DashboardContent />)
    expect(await screen.findByText('Won 1 of 2 items', undefined, { timeout: 5000 })).toBeInTheDocument()
    // Both awards are still listed below the count.
    expect(screen.getByText('Chest, Leather, Tank')).toBeInTheDocument()
  }, 10_000)

  it('does not claim "Won 0" when the awards cannot be read', async () => {
    awardsFail = true
    render(<DashboardContent />)
    await screen.findByText('Next in line', undefined, { timeout: 5000 })
    await waitFor(() => expect(screen.getAllByText(/Item a/).length).toBeGreaterThan(0), { timeout: 5000 })
    expect(screen.getByText('Your recent loot awards')).toBeInTheDocument()
    expect(screen.queryByText(/^Won /)).not.toBeInTheDocument()
  }, 10_000)

  it('drops the count when the raider switches to a character without a list', async () => {
    const { rerender } = render(<DashboardContent />)
    await screen.findByText('Won 1 of 2 items', undefined, { timeout: 5000 })
    context.value = context.withoutList
    rerender(<DashboardContent />)
    await waitFor(() => expect(screen.queryByText(/^Won /)).not.toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByText('Your recent loot awards')).toBeInTheDocument()
  }, 10_000)
})

describe('Next in line while rankings are hidden until the deadline (GH #626)', () => {
  const expansion = tables.expansions as Row
  afterEach(() => { tables.expansions = expansion })

  it('says when the raider can see where they rank, not to submit a list they already have', async () => {
    const deadline = '2099-12-30T20:00:00.000Z'
    tables.expansions = { ...expansion, deadline_hidden_phases: [1], phase_deadlines: { '1': deadline } }
    render(<DashboardContent />)
    expect(await screen.findByText('Rankings are hidden until the deadline', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText(`Your list is approved. See where you rank after ${formatMoment(deadline)}.`)).toBeInTheDocument()
    expect(screen.queryByText('No priority items yet')).not.toBeInTheDocument()
    expect(screen.queryByText(/by list rank/)).not.toBeInTheDocument()
  }, 10_000)

  it('shows the ranks again once it has passed', async () => {
    tables.expansions = { ...expansion, deadline_hidden_phases: [1], phase_deadlines: { '1': '2020-01-01T00:00:00.000Z' } }
    render(<DashboardContent />)
    await waitFor(() => expect(screen.getAllByText(/Item a/).length).toBeGreaterThan(0), { timeout: 5000 })
    expect(screen.queryByText('Rankings are hidden until the deadline')).not.toBeInTheDocument()
  }, 10_000)
})

describe('Where the raider stands on Next in line', () => {
  const raider = (id: string, name: string) => ({ id, name, class: { name: 'Mage', color_hex: '#3FC7EB' } })
  const answerRankings = (answer: { ok: boolean; body?: unknown }) => vi.stubGlobal('fetch', vi.fn(async (url: string) => (
    url === '/api/master-sheet/visibility'
      ? { ok: answer.ok, status: answer.ok ? 200 : 500, json: async () => answer.body }
      : { ok: true, json: async () => ({ data: [] }) }
  )))
  const showItems = async () => {
    listReads.length = 0
    tables.loot_history = []
    render(<DashboardContent />)
    await waitFor(() => expect(screen.getAllByText(/Item b/).length).toBeGreaterThan(0), { timeout: 5000 })
  }

  it('shows their position and who ties with them, as the server answers it', async () => {
    answerRankings({ ok: true, body: {
      rankings: [
        { submission_id: 'list-1', loot_item_id: 'a', rank: 50, slot: 1 }, { submission_id: 'list-1', loot_item_id: 'b', rank: 49, slot: 1 },
        { submission_id: 'list-2', loot_item_id: 'a', rank: 50, slot: 1 }, { submission_id: 'list-2', loot_item_id: 'b', rank: 50, slot: 1 },
      ],
      submissions: [{ id: 'list-1', status: 'approved', character_id: 'char-a' }, { id: 'list-2', status: 'approved', character_id: 'char-z' }],
      characters: [raider('char-a', 'Aldra'), raider('char-z', 'Zorin')],
      memberships: [],
    } })
    await showItems()
    expect(screen.getByText("you're #1 by list rank")).toBeInTheDocument()
    expect(screen.getByText("you're #2 by list rank")).toBeInTheDocument()
    // Zorin has Item a at the same rank, and Item b higher.
    expect(screen.getAllByText('Zorin')).toHaveLength(1)
    const call = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/master-sheet/visibility')!
    expect(JSON.parse(call[1]!.body as string)).toEqual({ guild_id: 'guild-1', item_ids: ['a', 'b'] })
  }, 10_000)

  it.each([
    ['hidden', { ok: true, body: { rankings: [], submissions: [], characters: [], memberships: [] } }],
    ['not readable', { ok: false }],
  ])('claims no position while the rankings are %s', async (_case, answer) => {
    answerRankings(answer)
    await showItems()
    expect(screen.queryByText(/by list rank/)).not.toBeInTheDocument()
    expect(screen.queryByText('No competition')).not.toBeInTheDocument()
  }, 10_000)

  it("reads only the raider's own lists from the database", async () => {
    answerRankings({ ok: false })
    await showItems()
    expect(listReads.length).toBeGreaterThan(0)
    for (const filters of listReads) {
      expect(filters).toContainEqual([expect.stringMatching(/^(submission\.)?character_id$/), 'char-a'])
    }
  }, 10_000)
})
