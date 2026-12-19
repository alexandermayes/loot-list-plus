import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }))

import { createClient } from '@/utils/supabase/server'
import { GET } from '../route'

const EXPIRED = {
  error: 'Discord connection expired. Please log in again to reconnect.',
  code: 'discord_token_expired',
}

function signedIn(session: unknown) {
  vi.mocked(createClient).mockResolvedValue({
    auth: { getSession: async () => ({ data: { session }, error: null }) },
  } as unknown as Awaited<ReturnType<typeof createClient>>)
}

const discord = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', discord)
  signedIn({ user: { id: 'user-1' }, provider_token: 'token' })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GET /api/discord-servers', () => {
  it('returns 401 without a session', async () => {
    signedIn(null)
    const res = await GET()
    expect(res.status).toBe(401)
    expect(discord).not.toHaveBeenCalled()
  })

  it('says the Discord connection expired when the session has no Discord token', async () => {
    signedIn({ user: { id: 'user-1' } })
    const res = await GET()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual(EXPIRED)
    expect(discord).not.toHaveBeenCalled()
  })

  it.each([401, 403])('says the same when Discord refuses the token with %i', async (status) => {
    discord.mockResolvedValue(new Response('{}', { status }))
    const res = await GET()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual(EXPIRED)
  })

  it('does not ask for a new sign-in when Discord itself fails', async () => {
    discord.mockResolvedValue(new Response('down', { status: 503 }))
    const res = await GET()
    expect(res.status).toBe(500)
    expect((await res.json()).code).toBeUndefined()
  })

  it('returns only the servers the user can manage', async () => {
    const owned = { id: '1', name: 'Owned', icon: null, owner: true, permissions: '0' }
    const member = { id: '2', name: 'Member', icon: null, owner: false, permissions: '0' }
    discord.mockResolvedValue(new Response(JSON.stringify([owned, member]), { status: 200 }))
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ guilds: [owned] })
  })
})
