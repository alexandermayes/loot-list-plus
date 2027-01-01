import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CreateGuildModal } from '../CreateGuildModal'

const signInWithOAuth = vi.fn((_args: { provider: string; options: { redirectTo: string; scopes: string } }) =>
  Promise.resolve({ data: null, error: null }),
)

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/app/components/ForeverRulesetSelector', () => ({
  default: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange('PvP (US)')}>
      Pick ruleset
    </button>
  ),
}))
vi.mock('@/app/components/RealmSelector', () => ({ default: () => null }))

// A verified user, and no guild with the chosen name yet.
vi.mock('@/utils/supabase/client', () => {
  function from(table: string) {
    const result =
      table === 'user_preferences'
        ? { data: { discord_verified: true }, error: null }
        : { data: [], error: null }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      ilike: () => chain,
      limit: () => Promise.resolve(result),
      single: () => Promise.resolve(result),
    }
    return chain
  }
  return {
    createClient: () => ({
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }),
        signInWithOAuth: (args: Parameters<typeof signInWithOAuth>[0]) => signInWithOAuth(args),
      },
      from,
    }),
  }
})

const EXPIRED = {
  error: 'Discord connection expired. Please log in again to reconnect.',
  code: 'discord_token_expired',
}
const SERVERS = {
  guilds: [{ id: 'server-1', name: 'Test Server', icon: null, owner: true, permissions: '8' }],
}

function reply(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

let serverReplies: Array<ReturnType<typeof reply>>
let createReply: ReturnType<typeof reply>
const realLocation = window.location

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  serverReplies = [reply(200, SERVERS)]
  createReply = reply(200, { guild: { id: 'guild-1' } })
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { href: 'http://localhost/overview', origin: 'http://localhost' },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/discord-servers') return serverReplies.length > 1 ? serverReplies.shift() : serverReplies[0]
      if (url.startsWith('/api/discord/check-bot')) return reply(200, { installed: true })
      if (url === '/api/guilds') return createReply
      return reply(200, {})
    }),
  )
})

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  vi.unstubAllGlobals()
  // jsdom has none of its own; the last test adds one.
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('CreateGuildModal, Discord sign-in expired', () => {
  it('offers to reconnect, and comes back to this dialog on the same game', async () => {
    serverReplies = [reply(403, EXPIRED)]
    const user = userEvent.setup()
    render(<CreateGuildModal isOpen onClose={vi.fn()} initialGame="classic" />)

    expect(await screen.findByText(EXPIRED.error)).toBeInTheDocument()
    // The old text sent people to a manual entry that is not on the screen.
    expect(screen.queryByText(/manual entry/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reconnect Discord' }))
    expect(signInWithOAuth).toHaveBeenCalledTimes(1)
    const { provider, options } = signInWithOAuth.mock.calls[0][0]
    expect(provider).toBe('discord')
    expect(options.scopes).toBe('identify guilds')
    expect(new URL(options.redirectTo).searchParams.get('next')).toBe('/overview?openGuildModal=create&game=classic')
  })

  it('offers a retry, not a new sign-in, when Discord cannot be reached', async () => {
    serverReplies = [reply(500, { error: 'Failed to fetch Discord servers' }), reply(200, SERVERS)]
    const user = userEvent.setup()
    render(<CreateGuildModal isOpen onClose={vi.fn()} />)

    expect(await screen.findByText('Failed to fetch Discord servers')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reconnect Discord' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /Test Server/ })).toBeInTheDocument()
    expect(screen.queryByText('Failed to fetch Discord servers')).not.toBeInTheDocument()
  })

  it('offers to reconnect when the sign-in runs out before Create guild', async () => {
    createReply = reply(403, EXPIRED)
    const scrolledTo: Element[] = []
    Element.prototype.scrollIntoView = function () { scrolledTo.push(this) }
    const user = userEvent.setup()
    render(<CreateGuildModal isOpen onClose={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /Test Server/ }))
    for (let step = 0; step < 2; step++) {
      const next = screen.getByRole('button', { name: /Continue/ })
      await waitFor(() => expect(next).toBeEnabled(), { timeout: 3000 })
      await user.click(next)
    }
    await user.click(await screen.findByRole('button', { name: 'Pick ruleset' }))
    await user.click(screen.getByRole('button', { name: 'Create guild' }))

    expect(await screen.findByText(EXPIRED.error)).toBeInTheDocument()
    // It sits below the fold on this step, so the dialog has to bring it into view.
    expect(scrolledTo).toContain(screen.getByRole('alert'))
    // The stored server list would otherwise hide the problem until the last step again.
    expect(localStorage.getItem('discord_servers_user-1')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reconnect Discord' }))
    expect(signInWithOAuth).toHaveBeenCalledTimes(1)
  })
})
