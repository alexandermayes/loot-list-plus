import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import RaidTeamsPage from '../_client'

const push = vi.hoisted(() => vi.fn())
vi.mock('@/app/contexts/GuildContext', () => {
  const value = { activeGuild: { id: 'guild-1', name: 'Guild', subscription_tier: 'free' }, hasPermission: () => true, loading: false }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: vi.fn() }) }))
vi.mock('next/navigation', () => {
  const router = { push }
  return { useRouter: () => router }
})
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/app/components/UpgradeModal', () => ({
  default: ({ open }: { open: boolean }) => (open ? <p>upgrade dialog</p> : null),
}))

beforeEach(() => vi.stubGlobal('fetch', vi.fn()))
afterEach(() => vi.unstubAllGlobals())

describe('RaidTeamsPage on a free guild', () => {
  it('stays in the dashboard and opens the upgrade dialog there', async () => {
    render(<RaidTeamsPage />)
    await userEvent.click(screen.getByRole('button', { name: 'See Premium' }))
    expect(screen.getByText('upgrade dialog')).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
})
