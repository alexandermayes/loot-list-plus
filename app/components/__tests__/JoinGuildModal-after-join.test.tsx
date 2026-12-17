import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { JoinGuildModal, overviewAfterJoin } from '../JoinGuildModal'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/overview',
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({}) }))
vi.mock('../../contexts/GuildContext', () => ({ useGuildContext: () => ({ user: { id: 'user-1' } }) }))

describe('overviewAfterJoin', () => {
  it.each([
    [{}, '/overview'],
    [{ needs_character_creation: false, needs_character_setup: false }, '/overview'],
    [{ needs_character_creation: true }, '/overview?create_character=true'],
    [{ needs_character_setup: true }, '/overview?create_character=true'],
  ])('%j goes to %s', (data, path) => {
    expect(overviewAfterJoin(data)).toBe(path)
  })
})

describe('JoinGuildModal, joining with an invite code', () => {
  const realLocation = window.location
  let location: { href: string }

  beforeEach(() => {
    location = { href: 'http://localhost/overview' }
    Object.defineProperty(window, 'location', { configurable: true, value: location })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
    vi.unstubAllGlobals()
  })

  async function joinWith(body: Record<string, unknown>) {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => body })))
    render(<JoinGuildModal open onClose={() => {}} onError={() => {}} />)
    await userEvent.type(screen.getByPlaceholderText('ABC123DEF456'), 'CODE1')
    await userEvent.click(screen.getByRole('button', { name: /^join$/i }))
  }

  it('opens character setup when the join left the user without a character', async () => {
    await joinWith({ success: true, guild_id: 'g1', needs_character_creation: true })
    await waitFor(() => expect(location.href).toBe('/overview?create_character=true'))
  })

  it('goes to the overview when the user already has a character', async () => {
    await joinWith({ success: true, guild_id: 'g1' })
    await waitFor(() => expect(location.href).toBe('/overview'))
  })
})
