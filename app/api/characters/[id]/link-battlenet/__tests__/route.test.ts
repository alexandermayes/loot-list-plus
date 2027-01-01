// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '../route'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { battlenetFetch, getBattlenetAccount } from '@/lib/battlenet'
import { resolveBaseItemLevels } from '@/lib/battlenet-item-levels'

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(), getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/lib/battlenet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/battlenet')>()),
  getBattlenetAccount: vi.fn(),
  battlenetFetch: vi.fn(),
}))
vi.mock('@/lib/battlenet-item-levels', () => ({ resolveBaseItemLevels: vi.fn(async () => new Map()) }))
vi.mock('@/lib/cache/user-bundle', () => ({ revalidateUserBundle: vi.fn() }))
vi.mock('@/utils/cache', () => ({ invalidateCache: vi.fn(), cacheKeys: { userCharacters: (id: string) => id } }))

const PROFILE = {
  id: 123,
  name: 'Thrall',
  level: 85,
  character_class: { name: 'Warrior', id: 1 },
  active_spec: { name: 'Arms', id: 71 },
  realm: { name: 'Pagle', slug: 'pagle' },
  faction: { type: 'HORDE', name: 'Horde' },
}

type Row = Record<string, unknown>
let characters: Row[]
let updates: Row[]
let gear: Row[]

/** characters answers from the rows above, honouring eq and neq; the rest is one class and one spec. */
function serviceClient() {
  return {
    from(table: string) {
      const tests: ((row: Row) => boolean)[] = []
      let update: Row | null = null
      const result = () => {
        if (table === 'wow_classes') return { data: { id: 'class-bnet' }, error: null }
        if (table === 'class_specs') return { data: [{ id: 'spec-bnet', name: 'Arms' }], error: null }
        if (table !== 'characters') return { data: null, error: null }
        const row = characters.find(r => tests.every(test => test(r))) ?? null
        return { data: row && update ? { ...row, ...update } : row, error: null }
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: () => builder,
        update: (payload: Row) => { update = payload; updates.push(payload); return builder },
        delete: () => builder,
        insert: (rows: Row[]) => { if (table === 'character_equipped_items') gear = rows; return builder },
        eq: (column: string, value: unknown) => { tests.push(row => row[column] === value); return builder },
        neq: (column: string, value: unknown) => { tests.push(row => row[column] !== value); return builder },
        single: async () => result(),
        maybeSingle: async () => result(),
        then: (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, fail),
      }
      return builder
    },
  }
}

const link = (body: Row = {}) =>
  POST(
    new Request('http://localhost/api/characters/char-1/link-battlenet', {
      method: 'POST',
      body: JSON.stringify({ realmSlug: 'pagle', characterName: 'Thrall', version: 'cata-classic', importGear: false, ...body }),
    }) as never,
    { params: Promise.resolve({ id: 'char-1' }) },
  )

const own = (overrides: Row = {}): Row => ({
  id: 'char-1', user_id: 'user-1', name: 'Thrall', realm: null, battle_net_id: 123, class_id: 'class-saved', ...overrides,
})

beforeEach(() => {
  characters = [own()]
  updates = []
  gear = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(createServiceRoleClient).mockReturnValue(serviceClient() as never)
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(getBattlenetAccount).mockResolvedValue({ region: 'us', access_token: 'test-token' } as never)
  vi.mocked(battlenetFetch).mockImplementation(async () => new Response(JSON.stringify(PROFILE), { status: 200 }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('POST /api/characters/[id]/link-battlenet', () => {
  it('gives a linked character its realm back and keeps the class and spec the player saved', async () => {
    const response = await link()

    expect(response.status).toBe(200)
    expect(updates).toEqual([
      { battle_net_id: 123, realm: 'Pagle', game_version: 'cata-classic', level: 85, class_id: 'class-saved' },
    ])
  })

  it('brings the gear in with its names', async () => {
    const equipment = { equipped_items: [{ slot: { type: 'HEAD', name: 'Head' }, item: { id: 101 }, name: 'Test Helm' }] }
    vi.mocked(battlenetFetch).mockImplementation(async (_account, path) =>
      new Response(JSON.stringify(path.endsWith('/equipment') ? equipment : PROFILE), { status: 200 }))

    const response = await link({ importGear: true, version: 'tbc-anniversary' })

    expect(await response.json()).toMatchObject({ gear_imported: 1 })
    expect(vi.mocked(resolveBaseItemLevels).mock.calls[0].slice(1)).toEqual(['us', 'test-token', [101], 'tbc-anniversary', 'profile-classicann-us'])
    expect(gear).toEqual([expect.objectContaining({ slot: 'Head', wowhead_id: 101, item_name: 'Test Helm' })])
  })

  it('still takes class and spec from Battle.net on a first link', async () => {
    characters = [own({ battle_net_id: null })]
    expect((await link()).status).toBe(200)
    expect(updates[0]).toMatchObject({ realm: 'Pagle', class_id: 'class-bnet', spec_id: 'spec-bnet' })
  })

  it('refuses a character that is linked and has its realm', async () => {
    characters = [own({ realm: 'Pagle' })]
    expect((await link()).status).toBe(409)
    expect(battlenetFetch).not.toHaveBeenCalled()
    expect(updates).toEqual([])
  })

  it('refuses when another of their characters holds that Battle.net character', async () => {
    characters = [own({ battle_net_id: 999 }), own({ id: 'char-2' })]
    expect((await link()).status).toBe(409)
    expect(updates).toEqual([])
  })

  it('asks the player to reconnect when their sign-in has expired', async () => {
    vi.mocked(battlenetFetch).mockRejectedValue(new Error('No refresh token available. User needs to re-authenticate.'))
    const response = await link()

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      error: 'Battle.net session expired. Reconnect your account in profile settings.',
    })
    expect(updates).toEqual([])
  })

  it("refuses another player's character", async () => {
    characters = [own({ user_id: 'user-2' })]
    expect((await link()).status).toBe(404)
    expect(updates).toEqual([])
  })
})
