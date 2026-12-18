import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

import { BillingSection } from '../BillingSection'

const showNotification = vi.fn()

vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => ({ activeGuild: { id: 'guild-1' }, hasPermission: () => true }),
}))
vi.mock('@/app/components/UpgradeModal', () => ({ default: () => null }))
vi.mock('@/utils/supabase/client', () => {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: () => Promise.resolve({ data: null }),
  }
  const client = { from: () => query }
  return { createClient: () => client }
})

beforeEach(() => {
  showNotification.mockClear()
})

describe('BillingSection, back from Stripe checkout', () => {
  it('says the checkout was cancelled once and drops the param', () => {
    window.history.replaceState(null, '', '/guild-settings?tab=billing&billing=cancelled#premium')
    render(<BillingSection />)
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith('info', "Checkout cancelled. You weren't charged.")
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/guild-settings?tab=billing#premium')
  })

  it.each(['/guild-settings', '/guild-settings?billing=success'])('says nothing for %s', (url) => {
    window.history.replaceState(null, '', url)
    render(<BillingSection />)
    expect(showNotification).not.toHaveBeenCalled()
    expect(window.location.pathname + window.location.search).toBe(url)
  })
})
