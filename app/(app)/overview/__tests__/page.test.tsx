import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import Dashboard from '../page'

const session = vi.hoisted(() => ({ user: { id: 'user-1' } as { id: string } | null }))

vi.mock('../components/DashboardContent', () => ({ default: () => null }))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({ auth: { getSession: async () => ({ data: { session: session.user ? { user: session.user } : null } }) } }),
}))
vi.mock('@/lib/cache/user-bundle', () => ({
  getCachedUserBundle: async () => ({
    characters: [{ id: 'char-1', name: 'Aldra', class: { color_hex: '#FF7C0A' } }],
    activePreferences: { active_character_id: 'char-1', active_guild_id: 'guild-1' },
  }),
}))

afterEach(() => {
  cleanup()
  session.user = { id: 'user-1' }
})

const heading = async () => {
  const page = await Dashboard() as ReactElement<{ serverHeading: ReactNode }>
  // The page hands Overview its heading and nothing else.
  expect(Object.keys(page.props)).toEqual(['serverHeading'])
  render(<>{page.props.serverHeading}</>)
  return screen.getByRole('heading', { level: 1 })
}

it('greets the active character by name, in their class colour', async () => {
  const title = await heading()
  expect(title.textContent).toBe('Hey, Aldra')
  expect(screen.getByText('Aldra').style.color).toBe('rgb(255, 124, 10)')
})

it('says welcome back when nobody is signed in', async () => {
  session.user = null
  expect((await heading()).textContent).toBe('Welcome back!')
})
