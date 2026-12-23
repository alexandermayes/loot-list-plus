import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'

import MasterSheetContent from '../MasterSheetContent'
import { formatMoment } from '@/utils/date'

// What the sheet shows must belong to the phase on screen, and a read that
// failed must never be scored, or shown, as if it came back empty.

const state = vi.hoisted(() => ({
  query: '',
  /** The table or API path that cannot be read. */
  failing: '',
  /** Tables that answer with nothing in them. */
  empty: [] as string[],
  /** Null grants everything, as an officer has. */
  permissions: null as string[] | null,
  settings: {} as Record<string, unknown>,
  /** Extra columns on the expansion, e.g. a rankings hold. */
  expansion: {} as Record<string, unknown>,
  ranksOn: true,
  raids: [] as { id: string; raid_date: string }[],
  /** The guild's loot history. */
  awards: [] as unknown[],
  notify: vi.fn(),
  summary: vi.fn(),
}))

vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    activeGuild: { id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1' },
    activeCharacter: { id: 'officer', name: 'Officer', class: null },
    loading: false,
    hasPermission: (permission: string) => state.permissions === null || state.permissions.includes(permission),
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: state.notify }) }))
vi.mock('@/app/hooks/useRaidTeam', () => ({
  useRaidTeam: () => ({ activeTeamId: null, activeTeam: null, teams: [], hasTeams: false, setTeam: vi.fn() }),
}))
vi.mock('@/app/components/ExpansionGuard', () => ({ ExpansionGuard: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
// Only the Summary matters here; the award dialog is reduced to the refresh it asks for.
vi.mock('next/dynamic', () => {
  const Summary = ({ items, loading }: { items: { item_name: string }[]; loading: boolean }) =>
    loading ? null : <div>{items.length === 0 ? 'No ranked items' : items.map(i => i.item_name).join(', ')}</div>
  const AwardDialog = ({ onAwardComplete, mostRecentRaidEventId, asOfDate }: {
    onAwardComplete: () => void; mostRecentRaidEventId: string | null; asOfDate?: string
  }) => <button onClick={onAwardComplete} data-raid={mostRecentRaidEventId} data-scored-on={asOfDate}>Record award</button>
  const Nothing = () => null
  return {
    default: (loader: () => Promise<unknown>) => {
      const source = String(loader)
      if (source.includes('LootListSummaryView')) return Summary
      return source.includes('ItemCandidateModal') ? AwardDialog : Nothing
    },
  }
})
vi.mock('@/lib/loot/master-sheet-summary', () => ({ loadMasterSheetSummary: state.summary }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  let params = new URLSearchParams()
  return {
    useRouter: () => router,
    useSearchParams: () => {
      if (params.toString() !== state.query) params = new URLSearchParams(state.query)
      return params
    },
  }
})
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn(), usePagePerf: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/lib/loot/tier-need-rows', () => ({ fetchTierNeedRows: async () => [] }))

const tier = (n: number) => ({
  id: `tier-${n}`, name: n === 1 ? 'Molten Core' : 'Blackwing Lair', phase: n,
  is_active: n === 1, is_guild_active: true, master_sheet_visible: state.ranksOn, expansion: { id: 'exp-1', name: 'Classic' },
})

vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    let tierIds: string[] = []
    const rows = (): unknown => {
      if (state.empty.includes(table)) return []
      if (table === 'guild_settings') return { guild_id: 'guild-1', raid_days_per_week: 2, rolling_attendance_weeks: 4, ...state.settings }
      if (table === 'loot_submissions') return [{ phase: 1 }]
      if (table === 'expansions') return { current_phase: 2, phase_groups: null, ...state.expansion }
      if (table === 'raid_tiers') return [tier(1), tier(2)]
      if (table === 'loot_items') {
        return tierIds.map(id => ({ id: `item-${id}`, name: `Relic of ${id}`, boss_name: 'Boss', item_slot: 'Neck', wowhead_id: 1, raid_tier_id: id, kind: 'item' }))
      }
      if (table === 'loot_history') return state.awards
      if (table === 'raid_events') return state.raids.map(raid => ({ ...raid, is_bonus: false, raid_team_id: null }))
      return []
    }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'lte', 'gte', 'order', 'range', 'single', 'or']) chain[method] = () => chain
    chain.in = (column: string, ids: string[]) => {
      if (column === 'raid_tier_id') tierIds = ids
      return chain
    }
    chain.eq = (column: string, value: string) => {
      if (column === 'raid_tier_id') tierIds = [value]
      return chain
    }
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(
      state.failing === table ? { data: null, error: { message: 'boom' } } : { data: rows(), error: null },
    ).then(resolve)
    return chain
  }
  return { createClient: () => ({ from }) }
})

/** Answers for the rankings read, held back per tier until a test lets them go. */
let held: Record<string, () => void> = {}
let holding: string[] = []

beforeEach(() => {
  state.query = ''
  state.failing = ''
  state.empty = []
  state.permissions = null
  state.settings = {}
  state.expansion = {}
  state.ranksOn = true
  state.awards = []
  state.raids = [{ id: 'raid-1', raid_date: '2026-01-01' }]
  state.notify.mockClear()
  state.summary.mockReset()
  state.summary.mockImplementation(async () => {
    if (state.failing === 'summary') throw new Error('boom')
    return state.empty.includes('summary') ? [] : [{ item_id: 'item-tier-1', item_name: 'Wanted relic', boss_name: 'Boss' }]
  })
  held = {}
  holding = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (state.failing && url.startsWith(state.failing)) return { ok: false, status: 500, json: async () => ({ error: 'boom' }) }
    if (url !== '/api/master-sheet/visibility') return { ok: true, json: async () => ({ data: {}, priorities: [] }) }
    const itemId: string = JSON.parse(String(init?.body)).item_ids[0]
    if (holding.includes(itemId)) await new Promise<void>(resolve => { held[itemId] = resolve })
    return {
      ok: true,
      json: async () => ({
        rankings: [{ rank: 50, slot: 1, submission_id: 'sub-1', loot_item_id: itemId }],
        submissions: [{ id: 'sub-1', status: 'approved', character_id: 'char-1' }],
        characters: [{ id: 'char-1', user_id: 'user-1', name: 'Aldra', class: { name: 'Mage', color_hex: '#69CCF0' }, spec: null, spec_id: null }],
        memberships: [{ character_id: 'char-1', role: 'Member', membership_status: 'full', joined_at: null }],
      }),
    }
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const phaseTab = async (label: string) => screen.findByRole('button', { name: new RegExp(label) })

describe('MasterSheetContent', () => {
  it('keeps the chosen phase when an earlier one answers late', async () => {
    holding = ['item-tier-1']
    render(<MasterSheetContent />)
    await waitFor(() => expect(held['item-tier-1']).toBeDefined())
    fireEvent.click(await phaseTab('BWL'))
    expect((await screen.findAllByText('Relic of tier-2')).length).toBeGreaterThan(0)

    await act(async () => {
      held['item-tier-1']()
      await new Promise(resolve => setTimeout(resolve, 100))
    })
    expect(screen.queryByText('Relic of tier-1')).not.toBeInTheDocument()
    expect(screen.getAllByText('Relic of tier-2').length).toBeGreaterThan(0)
  })

  it('says an item is gone once its only raider won it, not that no one ranked it', async () => {
    state.awards = [{ character_id: 'char-1', loot_item: { id: 'item-tier-1', wowhead_id: 1, kind: 'item' } }]
    render(<MasterSheetContent />)
    expect(await screen.findByText('Everyone who ranked this item has already received it')).toBeInTheDocument()
    expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
    expect(screen.queryByText('No one has ranked this item')).not.toBeInTheDocument()
  })

  it('opens the linked phase, then lets the officer choose another', async () => {
    state.query = 'phase=2'
    render(<MasterSheetContent />)
    expect((await screen.findAllByText('Relic of tier-2')).length).toBeGreaterThan(0)
    fireEvent.click(await phaseTab('MC'))
    expect((await screen.findAllByText('Relic of tier-1')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Relic of tier-2')).not.toBeInTheDocument()
  })

})

const LOAD_ERROR = "Couldn't load master sheet data. Check your connection and try again."
/** Every way the page says "there is nothing here". */
const EMPTY_WORDS = /No rankings yet|No raids yet|No raids turned on|No items available|No candidates|No ranked items|Submit your loot list first|Master sheet not available/

const expectFailed = async () => {
  expect(await screen.findByText(LOAD_ERROR)).toBeInTheDocument()
  expect(screen.queryByText(EMPTY_WORDS)).not.toBeInTheDocument()
  expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
}
const tryAgain = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
const chooseView = (label: string) => fireEvent.change(screen.getByRole('combobox', { name: 'View' }), {
  target: { value: { Rankings: 'rankings', Summary: 'aggregate', 'Raid mode': 'raid' }[label] },
})

describe('MasterSheetContent: failed is not empty (MS-17)', () => {
  it.each([
    // Read once for the page
    'guild_settings', 'expansions', 'raid_tiers',
    // Read for the phase on screen. Scoring on without one would show a wrong leader.
    'loot_items', 'loot_history', 'attendance_records', 'raid_events', 'donation_records',
    '/api/master-sheet/visibility', '/api/prio-list', '/api/blp',
  ])('shows an error when %s could not be read, and the sheet after a retry', async source => {
    state.settings = { blp_enabled: true, donation_bonuses_enabled: true }
    state.failing = source
    render(<MasterSheetContent />)
    await expectFailed()

    state.failing = ''
    tryAgain()
    expect((await screen.findAllByText('Relic of tier-1')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Aldra').length).toBeGreaterThan(0)
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
  })

  it('keeps the error when the retry fails too', async () => {
    state.failing = '/api/master-sheet/visibility'
    render(<MasterSheetContent />)
    await expectFailed()
    tryAgain()
    await waitFor(() => expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument())
    await expectFailed()
  })

  it('does not carry the error into the next phase', async () => {
    state.failing = 'loot_history'
    render(<MasterSheetContent />)
    await expectFailed()
    state.failing = ''
    fireEvent.click(await phaseTab('BWL'))
    expect((await screen.findAllByText('Relic of tier-2')).length).toBeGreaterThan(0)
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
  })

  it.each([
    ['loot_items', 'No rankings yet'],
    ['raid_tiers', 'No raids yet'],
  ])('still says it is empty when %s was read and holds nothing', async (table, words) => {
    state.empty = [table]
    render(<MasterSheetContent />)
    expect(await screen.findByText(words)).toBeInTheDocument()
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
  })

  it('tells a raider the load failed, not to submit a list they already have', async () => {
    state.permissions = []
    state.failing = 'loot_submissions'
    render(<MasterSheetContent />)
    await expectFailed()
    state.failing = ''
    tryAgain()
    expect((await screen.findAllByText('Relic of tier-1')).length).toBeGreaterThan(0)
  })

  it('still asks a raider with no approved list to submit one', async () => {
    state.permissions = []
    state.empty = ['loot_submissions']
    render(<MasterSheetContent />)
    expect(await screen.findByText('Submit your loot list first')).toBeInTheDocument()
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
  })

  it('Raid mode shows the error and the retry too', async () => {
    state.failing = '/api/master-sheet/visibility'
    render(<MasterSheetContent />)
    await expectFailed()
    chooseView('Raid mode')
    await expectFailed()
    state.failing = ''
    tryAgain()
    expect(await screen.findByText('Aldra')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Search items/)).toBeInTheDocument()
  })

  it('Summary shows its own failure and retries only itself', async () => {
    render(<MasterSheetContent />)
    await screen.findAllByText('Relic of tier-1')
    state.failing = 'summary'
    chooseView('Summary')
    await expectFailed()

    state.failing = ''
    const sheetReads = vi.mocked(fetch).mock.calls.length
    tryAgain()
    expect(await screen.findByText('Wanted relic')).toBeInTheDocument()
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls.length).toBe(sheetReads)
  })

  it('Summary still says it is empty when it was read and holds nothing', async () => {
    state.empty = ['summary']
    render(<MasterSheetContent />)
    await screen.findAllByText('Relic of tier-1')
    chooseView('Summary')
    expect(await screen.findByText('No ranked items')).toBeInTheDocument()
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
  })

  it('keeps the sheet on screen when only the refresh after an award fails', async () => {
    render(<MasterSheetContent />)
    await screen.findAllByText('Aldra')
    state.failing = '/api/master-sheet/visibility'
    fireEvent.click(screen.getByRole('button', { name: 'Record award' }))
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith('error', LOAD_ERROR))
    expect(screen.getAllByText('Aldra').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it.each([
    '', 'loot_items', 'loot_history', '/api/master-sheet/visibility', '/api/prio-list', '/api/blp',
  ])('the Gargul export copies nothing when a read fails (failing: "%s")', async source => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    state.settings = { blp_enabled: true }
    render(<MasterSheetContent />)
    await screen.findAllByText('Aldra')
    state.failing = source
    fireEvent.click(screen.getByRole('button', { name: /Export/ }))
    await waitFor(() => expect(state.notify).toHaveBeenCalledTimes(1))
    if (source) expect(state.notify).toHaveBeenCalledWith('error', "Couldn't export data. Try again.")
    else expect(state.notify).toHaveBeenCalledWith('success', expect.stringContaining('Copied'))
    expect(writeText).toHaveBeenCalledTimes(source ? 0 : 1)
  })
})

describe("MasterSheetContent: the guild's date", () => {
  const runZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const clock = (now: string, zone: string) => {
    process.env.TZ = zone
    // Only Date is faked so Testing Library timers stay real.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))
  }
  afterEach(() => {
    vi.useRealTimers()
    // Assigned, not deleted: on Windows, Node keeps a deleted zone.
    process.env.TZ = runZone
  })

  it("saves a Monday night award to Monday's raid when New York is already on Tuesday", async () => {
    // 21:30 in a Pacific guild still on the New York default, with Tuesday's raid already created.
    clock('2026-12-22T05:30:00Z', 'America/Los_Angeles')
    state.raids = [{ id: 'raid-tue', raid_date: '2026-12-22' }, { id: 'raid-mon', raid_date: '2026-12-21' }, { id: 'raid-old', raid_date: '2026-12-15' }]
    render(<MasterSheetContent />)
    await screen.findAllByText('Aldra')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Record award' })).toHaveAttribute('data-raid', 'raid-mon'))
  })

  it('gives the reason for a bonus the score counts, to an officer already on the next day', async () => {
    // 21:00 on Monday in New York; Tuesday in Paris. The bonus ends on Monday.
    clock('2026-12-22T02:00:00Z', 'Europe/Paris')
    state.expansion = { timezone: 'America/New_York' }
    state.settings = {
      single_raider_overall_bonus: true,
      single_raider_modifiers: { 'char-1': [{ amount: 5, expires_at: '2026-12-21', label: 'Full enchants' }] },
    }
    const { container } = render(<MasterSheetContent />)
    await waitFor(() => expect(container.querySelector('table')).toHaveTextContent('55.00'))
    fireEvent.mouseEnter(within(container.querySelector('table')!).getByText('Aldra').parentElement!)
    expect(await screen.findByText('Full enchants: +5 until Dec 21')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record award' })).toHaveAttribute('data-scored-on', '2026-12-21')
  })
})

describe('MasterSheetContent: rankings hidden until the deadline (GH #626)', () => {
  const hold = (deadline: string | null) => ({ deadline_hidden_phases: [1], phase_deadlines: { '1': deadline } })
  const FUTURE = '2099-12-30T20:00:00.000Z'
  const rankingsAsked = () => vi.mocked(fetch).mock.calls.some(([url]) => url === '/api/master-sheet/visibility')

  it('tells a raider when they open and asks for no rankings before then', async () => {
    state.permissions = []
    state.expansion = hold(FUTURE)
    render(<MasterSheetContent />)
    expect(await screen.findByText('Rankings are hidden until the deadline')).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`after ${formatMoment(FUTURE)}`))).toBeInTheDocument()
    expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
    expect(rankingsAsked()).toBe(false)
  })

  it('says so when no deadline is set', async () => {
    state.permissions = []
    state.expansion = hold(null)
    render(<MasterSheetContent />)
    expect(await screen.findByText(/They haven't set a deadline yet/)).toBeInTheDocument()
  })

  it('shows the raider the sheet once the deadline has passed', async () => {
    state.permissions = []
    state.expansion = hold('2020-01-01T00:00:00.000Z')
    render(<MasterSheetContent />)
    expect((await screen.findAllByText('Aldra')).length).toBeGreaterThan(0)
  })

  it('promises no opening time while Ranks is off', async () => {
    state.permissions = []
    state.ranksOn = false
    state.expansion = hold(FUTURE)
    render(<MasterSheetContent />)
    expect(await screen.findByText('Master sheet not available')).toBeInTheDocument()
  })

  it.each(['manage_loot', 'view_master_sheet'])('shows the sheet and the opening time to a role with %s', async permission => {
    state.permissions = [permission]
    state.expansion = hold(FUTURE)
    render(<MasterSheetContent />)
    expect((await screen.findAllByText('Aldra')).length).toBeGreaterThan(0)
    expect(screen.getByText(new RegExp(`hidden from raiders until ${formatMoment(FUTURE)}`))).toBeInTheDocument()
  })
})
