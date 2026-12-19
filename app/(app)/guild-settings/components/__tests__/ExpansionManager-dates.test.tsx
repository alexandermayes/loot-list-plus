import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ExpansionManager from '../ExpansionManager'

const guild = vi.hoisted(() => ({ activeGuild: { id: 'guild-1', name: 'Ashfall' }, refreshExpansions: () => {} }))
const notification = vi.hoisted(() => ({ showNotification: () => {} }))
vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => guild }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => notification }))
vi.mock('@/utils/supabase/client', () => {
  const expansion = {
    expansion_id: 'exp-1', expansion_name: 'Classic', raid_start_date: '2026-12-01', is_current: true,
    created_at: '2026-11-20T18:00:00Z', raid_days_per_week: 1, first_raid_day: 2, second_raid_day: null,
    third_raid_day: null, fourth_raid_day: null, fifth_raid_day: null, timezone: 'America/New_York',
  }
  const query = () => {
    const chain: Record<string, unknown> = {}
    for (const step of ['select', 'eq', 'in', 'is', 'lte', 'order', 'single']) chain[step] = () => chain
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve)
    return chain
  }
  const client = { rpc: async () => ({ data: [expansion], error: null }), from: query }
  return { createClient: () => client }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the day an expansion started', () => {
  it.each(['America/Los_Angeles', 'America/New_York', 'UTC', 'Pacific/Auckland'])('is the day the officer picked, in %s', async zone => {
    vi.stubEnv('TZ', zone)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({}) })))
    render(<ExpansionManager />)
    const started = await screen.findByText(/^Started/)
    expect(started).toHaveTextContent(`Started ${new Date(2026, 11, 1).toLocaleDateString()}`)

    // The date field under it has always had the right day; the two must agree.
    fireEvent.click(screen.getByRole('button', { name: /Raid Schedule/ }))
    expect(screen.getByDisplayValue('2026-12-01')).toBeInTheDocument()
  })
})
