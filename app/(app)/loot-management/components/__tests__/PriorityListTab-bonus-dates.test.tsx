import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import PriorityListTab from '../PriorityListTab'

// Scores count a raider bonus by the guild's date, so the officer who adds or
// tidies one must work with that date too, whatever zone their browser is in.

const RAIDER = '11111111-1111-4111-8111-111111111111'

const state = vi.hoisted(() => ({
  timezone: null as string | null,
  zoneFails: false,
  modifiers: {} as Record<string, unknown>,
  saved: [] as Record<string, { expires_at: string | null }[]>[],
  notify: vi.fn(),
}))

vi.mock('@/app/contexts/GuildContext', () => {
  const value = { activeGuild: { id: 'guild-1', name: 'Guild', active_expansion_id: 'exp-1' }, loading: false }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: state.notify }) }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/utils/supabase/client', () => {
  const from = (table: string) => {
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'eq', 'in', 'order', 'range', 'single']) chain[method] = () => chain
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(
      table === 'raid_tiers' ? { data: [{ id: 'tier-1', name: 'Molten Core', is_active: true, phase: 1 }], error: null }
        : table !== 'expansions' ? { data: [], error: null }
        : state.zoneFails ? { data: null, error: { message: 'boom' } } : { data: { timezone: state.timezone }, error: null },
    ).then(resolve)
    return chain
  }
  return { createClient: () => ({ from }) }
})

const runZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone
const clock = (now: string, zone: string) => {
  process.env.TZ = zone
  // Only Date is faked so Testing Library timers stay real.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(now))
}

beforeEach(() => {
  state.timezone = 'America/New_York'
  state.zoneFails = false
  state.modifiers = {}
  state.saved = []
  state.notify.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') state.saved.push(JSON.parse(String(init.body)).settings.single_raider_modifiers)
    const body = url.startsWith('/api/guild-members')
      ? { members: [{ characters: [{ id: RAIDER, name: 'Aldra', class: null }] }] }
      : { settings: { single_raider_overall_bonus: true, week_reset_day: 2, single_raider_modifiers: state.modifiers } }
    return { ok: true, status: 200, json: async () => body }
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  // Assigned, not deleted: on Windows, Node keeps a deleted zone.
  process.env.TZ = runZone
})

const addBonus = async (duration: 'permanent' | 'week') => {
  fireEvent.change(await screen.findByRole('combobox', { name: 'Raider' }), { target: { value: RAIDER } })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '5' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Duration' }), { target: { value: duration } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(state.saved).toHaveLength(1))
  return state.saved[0][RAIDER]
}

describe('PriorityListTab raider bonus dates', () => {
  it("ends a \"This week\" bonus with the guild's week, not the officer's", async () => {
    // 22:00 on Monday in Los Angeles; the guild is on Tuesday, a new week.
    clock('2026-12-22T06:00:00Z', 'America/Los_Angeles')
    render(<PriorityListTab />)
    expect(await addBonus('week')).toEqual([{ amount: 5, expires_at: '2026-12-28' }])
  })

  it('keeps a bonus that still counts for the guild when an officer ahead of it saves', async () => {
    // 03:00 on Tuesday in Paris; Monday evening for the guild.
    clock('2026-12-22T02:00:00Z', 'Europe/Paris')
    state.modifiers = { [RAIDER]: [{ amount: 2, expires_at: '2026-12-21' }, { amount: 1, expires_at: '2026-12-20' }] }
    render(<PriorityListTab />)
    expect(await addBonus('permanent')).toEqual([{ amount: 2, expires_at: '2026-12-21' }, { amount: 5, expires_at: null }])
  })

  it('shows an error and no bonus panel when the time zone could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    state.zoneFails = true
    render(<PriorityListTab />)
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith('error', expect.stringContaining("Couldn't load priority list data")))
    expect(await screen.findByText('Guild Raiders')).toBeInTheDocument()
    expect(screen.queryByText('Raider bonuses')).not.toBeInTheDocument()
  })
})
