import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useSyncExternalStore } from 'react'

import { BillingSection } from '../BillingSection'

const showNotification = vi.fn()
const refreshGuilds = vi.fn(async () => {})
/** What the page has loaded, and what the database says. */
const tier = { loaded: 'free', stored: 'free' }
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
let canManage = true

vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => {
    const subscription_tier = useSyncExternalStore(subscribe, () => tier.loaded)
    return { activeGuild: { id: 'guild-1', name: 'Big Yikes', subscription_tier }, hasPermission: () => canManage, refreshGuilds }
  },
}))
vi.mock('@/app/components/UpgradeModal', () => ({ default: () => null }))
vi.mock('@/utils/supabase/client', () => {
  const build = (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: () => Promise.resolve({ data: table === 'guilds' ? { subscription_tier: tier.stored } : null }),
    }
    return query
  }
  const client = { from: build }
  return { createClient: () => client }
})

beforeEach(() => {
  showNotification.mockClear()
  refreshGuilds.mockClear()
  tier.loaded = 'free'
  tier.stored = 'free'
  canManage = true
})

describe('BillingSection, back from Stripe checkout', () => {
  it('says the checkout was cancelled once and drops the param', () => {
    window.history.replaceState(null, '', '/guild-settings?tab=billing&billing=cancelled#premium')
    render(<BillingSection />)
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith('info', "Checkout cancelled. You weren't charged.")
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/guild-settings?tab=billing#premium')
  })

  it('says nothing when there was no checkout', () => {
    window.history.replaceState(null, '', '/guild-settings')
    render(<BillingSection />)
    expect(showNotification).not.toHaveBeenCalled()
    expect(window.location.pathname + window.location.search).toBe('/guild-settings')
  })
})

describe('BillingSection, after a finished checkout', () => {
  const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  beforeEach(() => {
    vi.useFakeTimers()
    window.history.replaceState(null, '', '/guild-settings?tab=billing&billing=success#premium')
  })
  afterEach(() => vi.useRealTimers())

  it('waits for Stripe, then welcomes the guild once Premium is really on', async () => {
    refreshGuilds.mockImplementationOnce(async () => {
      tier.loaded = 'pro'
      listeners.forEach((listener) => listener())
    })
    render(<BillingSection />)
    await tick(0)
    expect(screen.getByRole('status')).toHaveTextContent('Turning Premium on')
    expect(screen.queryByRole('button', { name: "See what's in Premium" })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()

    tier.stored = 'pro'
    await tick(2000)
    expect(refreshGuilds).toHaveBeenCalledTimes(1)
    await tick(50)
    expect(screen.getByRole('dialog')).toHaveTextContent('Welcome to Premium')
    expect(screen.getByRole('dialog')).toHaveTextContent('Big Yikes')
    expect(showNotification).not.toHaveBeenCalled()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/guild-settings?tab=billing#premium')
  })

  it.each(['free', 'pro'])('stops waiting and says so when the page never turns Premium (stored: %s)', async (stored) => {
    tier.stored = stored
    render(<BillingSection />)
    await tick(60_000)
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith('info', expect.stringContaining("Premium isn't on yet"))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: "See what's in Premium" })).toBeInTheDocument()
    expect(window.location.search).toBe('?tab=billing')
  })

  it('shows nothing to a member who cannot manage the guild', async () => {
    canManage = false
    tier.loaded = 'pro'
    render(<BillingSection />)
    await tick(60_000)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(showNotification).not.toHaveBeenCalled()
  })
})
