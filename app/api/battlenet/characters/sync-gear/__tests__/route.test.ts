// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '../route'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { battlenetAppFetch, battlenetFetch, getBattlenetAccount, getBattlenetAppToken } from '@/lib/battlenet'
import { resolveBaseItemLevels } from '@/lib/battlenet-item-levels'
import { trackApiError } from '@/utils/analytics/server'

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(), getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/lib/battlenet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/battlenet')>()),
  getBattlenetAccount: vi.fn(),
  battlenetFetch: vi.fn(),
  battlenetAppFetch: vi.fn(),
  getBattlenetAppToken: vi.fn(),
}))
vi.mock('@/lib/battlenet-item-levels', () => ({ resolveBaseItemLevels: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))

// Battle.net's shape: the name sits beside `item`, which holds only an id and a link.
const EQUIPMENT = {
  equipped_items: [
    { slot: { type: 'HEAD', name: 'Head' }, item: { key: { href: '' }, id: 101 }, name: 'Test Helm' },
    { slot: { type: 'CHEST', name: 'Chest' }, item: { key: { href: '' }, id: 102 }, name: { en_US: 'Test Chest', es_MX: 'Pechera' } },
  ],
}

type Row = Record<string, unknown>
let character: Row | null
let writes: { table: string; op: 'insert' | 'delete' | 'update'; payload?: unknown }[]
let filters: [string, unknown][]

function serviceClient() {
  return {
    from(table: string) {
      const write = (op: 'insert' | 'delete' | 'update') => (payload?: unknown) => {
        writes.push({ table, op, payload })
        return builder
      }
      const result = () => ({ data: table === 'characters' ? character : null, error: null })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: () => builder,
        insert: write('insert'),
        update: write('update'),
        delete: write('delete'),
        eq: (column: string, value: unknown) => {
          if (table === 'characters') filters.push([column, value])
          return builder
        },
        single: async () => result(),
        maybeSingle: async () => result(),
        then: (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, fail),
      }
      return builder
    },
  }
}

const sync = (body: Row = {}) =>
  POST(new Request('http://localhost/api/battlenet/characters/sync-gear', {
    method: 'POST',
    body: JSON.stringify({ characterId: 'char-1', version: 'cata-classic', ...body }),
  }) as never)

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  character = { id: 'char-1', name: 'Thrall', realm: "Jin'do", battle_net_id: 123, user_id: 'user-1' }
  writes = []
  filters = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(createServiceRoleClient).mockReturnValue(serviceClient() as never)
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  // The player's own sign-in ran out long ago and cannot be refreshed.
  vi.mocked(getBattlenetAccount).mockResolvedValue({
    region: 'us', access_token: 'expired-user-token', refresh_token: null, token_expires_at: '2020-01-01T00:00:00Z',
  } as never)
  vi.mocked(battlenetFetch).mockRejectedValue(new Error('No refresh token available. User needs to re-authenticate.'))
  vi.mocked(getBattlenetAppToken).mockResolvedValue('app-token')
  vi.mocked(battlenetAppFetch).mockImplementation(async () => json(EQUIPMENT))
  vi.mocked(resolveBaseItemLevels).mockResolvedValue(new Map([[101, 372], [102, 378]]))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('POST /api/battlenet/characters/sync-gear', () => {
  it("syncs gear and item levels after the player's Battle.net sign-in has expired", async () => {
    const response = await sync()

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ gear_synced: 2 })
    expect(battlenetFetch).not.toHaveBeenCalled()
    expect(vi.mocked(resolveBaseItemLevels).mock.calls[0].slice(1)).toEqual(['us', 'app-token', [101, 102], 'cata-classic', 'profile-classic-us'])
    expect(writes.filter(w => w.table === 'character_equipped_items').map(w => w.op)).toEqual(['delete', 'insert'])
    expect(writes.find(w => w.op === 'insert')?.payload).toEqual([
      expect.objectContaining({ wowhead_id: 101, item_name: 'Test Helm', item_level: 372 }),
      expect.objectContaining({ wowhead_id: 102, item_name: 'Test Chest', item_level: 378 }),
    ])
  })

  it.each([
    ['tbc-anniversary', 'profile-classicann-us'],
    ['classic-era', 'profile-classic1x-us'],
    ['classic-era', 'profile-classic-us'],
  ])('a %s character found in %s has its item levels looked up for that game', async (version, foundIn) => {
    vi.mocked(battlenetAppFetch).mockImplementation(async (_region, _path, namespace) =>
      namespace === foundIn ? json(EQUIPMENT) : json({}, 404))

    expect((await sync({ version })).status).toBe(200)
    expect(vi.mocked(resolveBaseItemLevels).mock.calls[0].slice(4)).toEqual([version, foundIn])
  })

  it('drops the apostrophe from the realm in the Battle.net address', async () => {
    await sync()
    expect(vi.mocked(battlenetAppFetch).mock.calls[0].slice(0, 2)).toEqual([
      'us', '/profile/wow/character/jindo/thrall/equipment',
    ])
  })

  it('tells the player to relink a character with no realm, and keeps its gear', async () => {
    character!.realm = null
    const response = await sync()

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      error: 'This character has no realm saved. Relink it to Battle.net, then sync again.',
    })
    expect(battlenetAppFetch).not.toHaveBeenCalled()
    expect(writes).toEqual([])
  })

  it.each([
    ['the app token is refused', () => vi.mocked(getBattlenetAppToken).mockRejectedValue(new Error('app token request failed: 401'))],
    ['the network fails', () => vi.mocked(battlenetAppFetch).mockRejectedValue(new TypeError('fetch failed'))],
  ])('says it could not connect when %s, and keeps the saved gear', async (_label, fail) => {
    fail()
    const response = await sync()

    expect(response.status).toBe(502)
    expect((await response.json()).error).toMatch(/^Couldn't connect to Battle\.net\. Your saved gear hasn't changed\./)
    expect(writes).toEqual([])
  })

  it('keeps the saved gear when Battle.net does not know the character', async () => {
    vi.mocked(battlenetAppFetch).mockImplementation(async () => json({}, 404))
    expect((await sync()).status).toBe(502)
    expect(writes).toEqual([])
  })

  it('keeps the saved gear when Battle.net sends something unexpected', async () => {
    vi.mocked(battlenetAppFetch).mockImplementation(async () => json({ equipped_items: [{ name: 'No slot or item' }] }))
    expect((await sync()).status).toBe(500)
    expect(trackApiError).toHaveBeenCalled()
    expect(writes).toEqual([])
  })

  it('refuses a signed-out request', async () => {
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await sync()).status).toBe(401)
    expect(writes).toEqual([])
  })

  it("refuses another player's character", async () => {
    character = null
    expect((await sync()).status).toBe(404)
    expect(filters).toContainEqual(['user_id', 'user-1'])
    expect(battlenetAppFetch).not.toHaveBeenCalled()
    expect(writes).toEqual([])
  })
})
