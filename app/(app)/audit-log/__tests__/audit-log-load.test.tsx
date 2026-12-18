import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AuditLogPage from '../_client'

vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => ({ activeGuild: { id: 'guild-1' }, hasPermission: () => true }),
}))
vi.mock('@/domain/guild/feature-flags', () => ({ hasFeature: () => true }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

it('shows a failed read as an error with a retry, not as an empty log', async () => {
  let ok = false
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => ({ logs: [], total: 0 }) })))
  render(<AuditLogPage />)
  const retry = await screen.findByRole('button', { name: 'Try again' })
  expect(screen.queryByText('All quiet on the logs')).not.toBeInTheDocument()

  ok = true
  await userEvent.click(retry)
  expect(await screen.findByText('All quiet on the logs')).toBeInTheDocument()
})
