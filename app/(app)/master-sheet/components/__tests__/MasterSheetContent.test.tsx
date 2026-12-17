import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

import MasterSheetContent from '../MasterSheetContent'

// What the sheet shows must belong to the phase on screen, and a read that
// failed must never be scored as if it came back empty.

const state = vi.hoisted(() => ({ query: '', failing: '', notify: vi.fn() }))

vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    activeGuild: { id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1' },
    activeCharacter: { id: 'officer', name: 'Officer', class: null },
    loading: false,
    hasPermission: () => true,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: state.notify }) }))
vi.mock('@/app/hooks/useRaidTeam', () => ({
  useRaidTeam: () => ({ activeTeamId: null, activeTeam: null, teams: [], hasTeams: false, setTeam: vi.fn() }),
}))
vi.mock('@/app/components/ExpansionGuard', () => ({ ExpansionGuard: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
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
vi.mock('@/lib/donations/batch', () => ({ calculateDonationsBatch: async () => ({}) }))
vi.mock('@/lib/loot/tier-need-rows', () => ({ fetchTierNeedRows: async () => [] }))

const tier = (n: number) => ({
  id: `tier-${n}`, name: n === 1 ? 'Molten Core' : 'Blackwing Lair', phase: n,
  is_active: n === 1, is_guild_active: true, master_sheet_visible: true, expansion: { id: 'exp-1', name: 'Classic' },
})

vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    let tierIds: string[] = []
    const rows = (): unknown => {
      if (table === 'guild_settings') return { guild_id: 'guild-1', raid_days_per_week: 2, rolling_attendance_weeks: 4 }
      if (table === 'expansions') return { current_phase: 2, phase_groups: null }
      if (table === 'raid_tiers') return [tier(1), tier(2)]
      if (table === 'loot_items') {
        return tierIds.map(id => ({ id: `item-${id}`, name: `Relic of ${id}`, boss_name: 'Boss', item_slot: 'Neck', wowhead_id: 1, raid_tier_id: id, kind: 'item' }))
      }
      if (table === 'raid_events') return [{ id: 'raid-1', raid_date: '2026-01-01', is_bonus: false, raid_team_id: null }]
      return []
    }
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'eq', 'lte', 'gte', 'order', 'range', 'single', 'or']) chain[method] = () => chain
    chain.in = (column: string, ids: string[]) => {
      if (column === 'raid_tier_id') tierIds = ids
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
  state.notify.mockClear()
  held = {}
  holding = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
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

  it('opens the linked phase, then lets the officer choose another', async () => {
    state.query = 'phase=2'
    render(<MasterSheetContent />)
    expect((await screen.findAllByText('Relic of tier-2')).length).toBeGreaterThan(0)
    fireEvent.click(await phaseTab('MC'))
    expect((await screen.findAllByText('Relic of tier-1')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Relic of tier-2')).not.toBeInTheDocument()
  })

  it.each(['attendance_records', 'raid_events', 'loot_history', 'loot_items'])('shows no scores when %s could not be read', async table => {
    state.failing = table
    render(<MasterSheetContent />)
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith('error', "Couldn't load master sheet data. Check your connection and try again."))
    expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
  })
})
