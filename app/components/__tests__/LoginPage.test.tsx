import { afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LoginPage from '../LoginPage'

// Isolate the rendered copy from real OAuth/analytics side effects.
// createBrowserClient throws without NEXT_PUBLIC_SUPABASE_* env vars in this
// test environment, so createClient is mocked to a no-op stub.
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signInWithOAuth: () => Promise.resolve({ data: null, error: null }),
    },
  }),
}))

vi.mock('@/utils/analytics/client', () => ({
  trackClientEvent: () => {},
  getFirstTouchLandingPage: () => null,
}))

// Approved copy from 02-COPY-DRAFT.md, Section A, "Approved" subsection.
// Copied verbatim (byte for byte) at execution time, do not reword here.
const APPROVED = {
  h1: 'Fair loot decisions, out of the spreadsheet.',
  body: 'Connect with Discord to create your guild or join one you have already been invited to. Core features are free.',
  cta: 'Continue with Discord',
  secondaryText: 'See how it works',
  secondaryHref: 'https://www.getlootlist.com/#how-it-works',
}

describe('LoginPage, approved signup copy (COPY-01)', () => {
  it('renders the approved H1', () => {
    render(<LoginPage />)
    expect(screen.getByRole('heading', { level: 1, name: APPROVED.h1 })).toBeInTheDocument()
  })

  it('renders the approved body copy', () => {
    render(<LoginPage />)
    expect(screen.getByText(APPROVED.body)).toBeInTheDocument()
  })

  it('renders the approved primary CTA', () => {
    render(<LoginPage />)
    expect(screen.getByRole('button', { name: new RegExp(APPROVED.cta) })).toBeInTheDocument()
  })

  it('renders the approved secondary link text pointing at the absolute cross-domain href', () => {
    render(<LoginPage />)
    const link = screen.getByRole('link', { name: APPROVED.secondaryText })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', APPROVED.secondaryHref)
  })

  it('never regresses the secondary link to a relative path (D-08)', () => {
    render(<LoginPage />)
    const link = screen.getByRole('link', { name: APPROVED.secondaryText })
    expect(link.getAttribute('href')).toMatch(/^https:\/\//)
  })
})

describe('LoginPage, an invite that cannot be used', () => {
  afterEach(() => vi.unstubAllGlobals())
  const next = '/guild-select/join?code=ABC123'

  it('says why the invite no longer works', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: 'This invite code has expired' }) })))
    render(<LoginPage nextParam={next} isAuthenticated />)
    expect(await screen.findByText(/This invite code has expired/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to overview' })).toHaveAttribute('href', '/overview')
  })

  it('does not blame the invite when the check itself failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Internal server error' }) })))
    render(<LoginPage nextParam={next} />)
    expect(await screen.findByText(/Couldn't check this invite/)).toBeInTheDocument()
    expect(screen.queryByText(/Internal server error/)).not.toBeInTheDocument()
  })
})

describe('LoginPage, a working invite', () => {
  afterEach(() => vi.unstubAllGlobals())
  const next = '/guild-select/join?code=ABC123'
  const guild = { name: 'Big Yikes', realm: 'Whitemane', faction: 'Horde' }
  const stub = (post: { ok: boolean; body: unknown }) =>
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? { ok: post.ok, status: post.ok ? 200 : 400, json: async () => post.body }
        : { ok: true, status: 200, json: async () => ({ guild }) }))

  it('names the guild and asks a signed-out raider to sign in', async () => {
    stub({ ok: true, body: {} })
    render(<LoginPage nextParam={next} />)
    const dialog = await screen.findByRole('dialog', { name: "You're invited to Big Yikes" })
    expect(dialog).toHaveTextContent('Whitemane · Horde')
    expect(screen.getByRole('button', { name: /Sign in with Discord to join/ })).toBeInTheDocument()
  })

  it('welcomes the raider once the join worked', async () => {
    stub({ ok: true, body: {} })
    render(<LoginPage nextParam={next} isAuthenticated />)
    await userEvent.click(await screen.findByRole('button', { name: 'Join guild' }))
    expect(await screen.findByRole('dialog', { name: 'Welcome to Big Yikes' })).toBeInTheDocument()
  })

  it('keeps the invite open with the reason when the join failed', async () => {
    stub({ ok: false, body: { error: 'This invite is used up' } })
    render(<LoginPage nextParam={next} isAuthenticated />)
    await userEvent.click(await screen.findByRole('button', { name: 'Join guild' }))
    expect(await screen.findByText('This invite is used up')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: "You're invited to Big Yikes" })).toBeInTheDocument()
  })
})
