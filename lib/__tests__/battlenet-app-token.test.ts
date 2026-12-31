// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The token cache lives in the module, so each case loads a fresh copy.
// Synthetic token strings only: this repo is public.

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))

let fetchMock: ReturnType<typeof vi.fn>
let tokensIssued: number
let expiresIn: number

const tokenRequests = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/token'))
const apiRequests = () => fetchMock.mock.calls.filter(([url]) => !String(url).endsWith('/token'))

async function load() {
  vi.resetModules()
  return import('@/lib/battlenet')
}

/** apiStatuses answers the API calls in order; the last one repeats. */
function stubFetch(apiStatuses: number[] = [200], tokenStatus = 200) {
  let call = 0
  fetchMock = vi.fn(async (url: string | URL) => {
    if (String(url).endsWith('/token')) {
      if (tokenStatus !== 200) return new Response('no', { status: tokenStatus })
      tokensIssued += 1
      return new Response(JSON.stringify({ access_token: `app-token-${tokensIssued}`, expires_in: expiresIn }), { status: 200 })
    }
    const status = apiStatuses[Math.min(call, apiStatuses.length - 1)]
    call += 1
    return new Response('{}', { status })
  })
  vi.stubGlobal('fetch', fetchMock)
}

beforeEach(() => {
  tokensIssued = 0
  expiresIn = 86_399
})

afterEach(() => vi.unstubAllGlobals())

describe('getBattlenetAppToken', () => {
  it('asks for a client-credentials token once and reuses it', async () => {
    stubFetch()
    const { getBattlenetAppToken } = await load()

    expect(await getBattlenetAppToken()).toBe('app-token-1')
    expect(await getBattlenetAppToken()).toBe('app-token-1')
    expect(tokenRequests()).toHaveLength(1)
    expect(String(tokenRequests()[0][1].body)).toBe('grant_type=client_credentials')
  })

  it('asks again when the token is about to expire', async () => {
    expiresIn = 30
    stubFetch()
    const { getBattlenetAppToken } = await load()

    await getBattlenetAppToken()
    expect(await getBattlenetAppToken()).toBe('app-token-2')
  })

  it('throws when Blizzard refuses the app, and does not call it a player sign-in problem', async () => {
    stubFetch([200], 401)
    const { getBattlenetAppToken, needsBattlenetReauth } = await load()

    const error = await getBattlenetAppToken().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect(needsBattlenetReauth(error)).toBe(false)
  })
})

describe('battlenetAppFetch', () => {
  it('sends the app token and namespace to the region host', async () => {
    stubFetch()
    const { battlenetAppFetch } = await load()

    await battlenetAppFetch('eu', '/profile/wow/character/a/b/equipment', 'profile-classic-eu')

    const [url, init] = apiRequests()[0]
    expect(url).toBe('https://eu.api.blizzard.com/profile/wow/character/a/b/equipment')
    expect(init.headers).toEqual({ Authorization: 'Bearer app-token-1', 'Battlenet-Namespace': 'profile-classic-eu' })
  })

  it('gets a new token once when the cached one is refused', async () => {
    stubFetch([401, 200])
    const { battlenetAppFetch } = await load()

    const response = await battlenetAppFetch('us', '/x', 'ns')
    expect(response.status).toBe(200)
    expect(apiRequests()[1][1].headers.Authorization).toBe('Bearer app-token-2')
  })

  it('gives up after one retry', async () => {
    stubFetch([401])
    const { battlenetAppFetch } = await load()

    expect((await battlenetAppFetch('us', '/x', 'ns')).status).toBe(401)
    expect(apiRequests()).toHaveLength(2)
  })
})

describe('realmNameToSlug', () => {
  it.each([
    ['Pagle', 'pagle'],
    ['Zandalar Tribe', 'zandalar-tribe'],
    ["Jin'do", 'jindo'],
    ['Jin\u2019do', 'jindo'],
  ])('%s -> %s', async (name, slug) => {
    const { realmNameToSlug } = await load()
    expect(realmNameToSlug(name)).toBe(slug)
  })
})
