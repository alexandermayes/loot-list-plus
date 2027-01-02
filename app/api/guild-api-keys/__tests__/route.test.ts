// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeFakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'
import { hashGuildApiKey } from '@/lib/guild-api/keys'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { verifyPermission } from '@/utils/server-roles'
import { logAudit } from '@/utils/audit/log'
import { DELETE, GET, POST } from '../route'

vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/typed-service-role', () => ({ createTypedServiceRoleClient: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn() }))

const storedKey = (n: number, guild = 'g1'): Row => ({
  id: `k${n}`, guild_id: guild, name: `Key ${n}`, key_hint: 'ab12', key_hash: 'secret-hash', created_at: `2027-01-0${n}T00:00:00Z`, last_used_at: null,
})

/** The fake answers whole rows and no count, so both are added here the way PostgREST does it. */
function setup({ tier = 'pro', keys = [storedKey(1)], failOn }: { tier?: string; keys?: Row[]; failOn?: string[] } = {}) {
  const db = makeFakeQueryDb({ guilds: [{ id: 'g1', subscription_tier: tier }], guild_api_keys: keys }, { failOn })
  const client = {
    from(table: string) {
      const builder = db.client.from(table)
      const select = builder.select
      builder.select = (columns: string, options?: { count?: string }) => {
        select(columns)
        if (!options?.count) return builder
        return { eq: async (col: string, val: unknown) => {
          const { data, error } = await builder.eq(col, val)
          return { count: data?.length ?? null, error }
        } }
      }
      return builder
    },
  }
  vi.mocked(createTypedServiceRoleClient).mockReturnValue(client as never)
  return db
}

const url = (query = '?guild_id=g1') => `http://localhost/api/guild-api-keys${query}`
const post = (body: unknown) => POST(new NextRequest(url(''), { method: 'POST', body: JSON.stringify(body) }))
const del = (query: string) => DELETE(new NextRequest(url(query), { method: 'DELETE' }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'officer-1' }, error: null } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
})

describe('/api/guild-api-keys', () => {
  it('asks for the Manage settings permission on every method, and does nothing without it', async () => {
    const db = setup()
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false } as never)
    const answers = await Promise.all([
      GET(new NextRequest(url())), post({ guild_id: 'g1', name: 'Site' }), del('?guild_id=g1&id=k1'),
    ])
    expect(answers.map(res => res.status)).toEqual([403, 403, 403])
    expect(vi.mocked(verifyPermission).mock.calls.map(call => call.slice(1))).toEqual(Array(3).fill(['officer-1', 'g1', 'manage_settings']))
    expect(db.calls).toHaveLength(0)
  })

  it('answers 401 to someone who is signed out', async () => {
    setup()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await GET(new NextRequest(url()))).status).toBe(401)
  })

  it('lists without asking for the hash', async () => {
    const db = setup()
    const res = await GET(new NextRequest(url()))
    expect(res.status).toBe(200)
    expect(db.calls.at(-1)?.columns).not.toContain('key_hash')
  })

  it('answers 500, not an empty list, when the keys cannot be read', async () => {
    setup({ failOn: ['guild_api_keys'] })
    expect((await GET(new NextRequest(url()))).status).toBe(500)
  })

  it('sends a new key once and stores only its hash', async () => {
    const db = setup({ keys: [] })
    const res = await post({ guild_id: 'g1', name: '  Guild website ' })
    expect(res.status).toBe(201)
    const { key } = await res.json()
    const [row] = db.tables.guild_api_keys
    expect(row).toMatchObject({ guild_id: 'g1', name: 'Guild website', key_hash: hashGuildApiKey(key), key_hint: key.slice(-4), created_by: 'officer-1' })
    expect(JSON.stringify(row)).not.toContain(key)
    const logged = vi.mocked(logAudit).mock.calls[0][0]
    expect(logged).toMatchObject({ action: 'INSERT', tableName: 'guild_api_keys' })
    expect(JSON.stringify(logged.newData)).not.toContain(key)
  })

  it('makes no key for a guild without Premium, which can still delete the ones it has', async () => {
    const db = setup({ tier: 'free' })
    const res = await post({ guild_id: 'g1', name: 'Site' })
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('premium_required')
    expect(db.tables.guild_api_keys).toHaveLength(1)

    expect((await del('?guild_id=g1&id=k1')).status).toBe(200)
    expect(db.tables.guild_api_keys).toHaveLength(0)
  })

  it.each([[''], ['   '], ['x'.repeat(61)], [7]])('refuses the name %j', async (name) => {
    const db = setup()
    expect((await post({ guild_id: 'g1', name })).status).toBe(400)
    expect(db.tables.guild_api_keys).toHaveLength(1)
  })

  it('stops at five keys', async () => {
    const db = setup({ keys: [1, 2, 3, 4, 5].map(n => storedKey(n)) })
    expect((await post({ guild_id: 'g1', name: 'Sixth' })).status).toBe(409)
    expect(db.tables.guild_api_keys).toHaveLength(5)
  })

  it("never deletes another guild's key", async () => {
    const db = setup({ keys: [storedKey(1, 'g2')] })
    expect((await del('?guild_id=g1&id=k1')).status).toBe(200)
    expect(db.tables.guild_api_keys).toHaveLength(1)
    expect(logAudit).not.toHaveBeenCalled()
  })
})
