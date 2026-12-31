// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
//
// #638: WoW Forever characters have a first and a last name, and creating or
// renaming one was refused with "must be 12 characters or less".
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { POST } from '../route'
import { PUT } from '../[id]/route'
import { createClient, getAuthenticatedUser } from '@/utils/supabase/server'

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(), getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/cache', () => ({
  getCached: vi.fn(),
  invalidateCache: vi.fn(),
  cacheKeys: { userCharacters: (id: string) => id },
}))
vi.mock('@/lib/cache/user-bundle', () => ({ revalidateUserBundle: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn(), trackEvent: vi.fn() }))

type Write = { kind: 'insert' | 'update'; payload: { name?: string; realm?: string } }

function makeClient() {
  const writes: Write[] = []
  const client = {
    from() {
      let written: Write['payload'] | null = null
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        insert: (payload: Write['payload']) => { written = payload; writes.push({ kind: 'insert', payload }); return builder },
        update: (payload: Write['payload']) => { written = payload; writes.push({ kind: 'update', payload }); return builder },
        maybeSingle: async () => ({ data: null, error: null }),
        single: async () => ({ data: { id: 'char-1', ...written }, error: null }),
      }
      return builder
    },
  }
  return { client, writes }
}

let writes: Write[]

beforeEach(() => {
  const fake = makeClient()
  writes = fake.writes
  vi.mocked(createClient).mockResolvedValue(fake.client as never)
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
})

const create = (name: string) => POST(new Request('http://localhost/api/characters', {
  method: 'POST',
  body: JSON.stringify({ name, class_id: 'class-1' }),
}))

const rename = (name: string) => PUT(
  new Request('http://localhost/api/characters/char-1', { method: 'PUT', body: JSON.stringify({ name }) }),
  { params: Promise.resolve({ id: 'char-1' }) },
)

const edit = (body: Record<string, unknown>) => PUT(
  new Request('http://localhost/api/characters/char-1', { method: 'PUT', body: JSON.stringify(body) }),
  { params: Promise.resolve({ id: 'char-1' }) },
)

describe('realm on edit', () => {
  // An open tab from before the fix still sends realm: null on every save.
  it.each([null, ''])('never erases the saved realm when sent %j', async (realm) => {
    expect((await edit({ name: 'Asha', realm })).status).toBe(200)
    expect(writes).toHaveLength(1)
    expect(writes[0].payload).not.toHaveProperty('realm')
  })

  it('saves a realm that is given', async () => {
    expect((await edit({ realm: 'Pagle' })).status).toBe(200)
    expect(writes[0].payload.realm).toBe('Pagle')
  })
})

describe('character names on create and edit', () => {
  it('creates a character with a first and last name', async () => {
    const response = await create('asha  brightvale')
    expect(response.status).toBe(201)
    expect(writes).toEqual([{ kind: 'insert', payload: expect.objectContaining({ name: 'Asha Brightvale' }) }])
  })

  it('lets a raider add a last name to an existing character', async () => {
    const response = await rename('Asha Brightvale')
    expect(response.status).toBe(200)
    expect(writes).toEqual([{ kind: 'update', payload: expect.objectContaining({ name: 'Asha Brightvale' }) }])
  })

  it.each([['create', create], ['edit', rename]])('refuses a last name over 12 letters on %s, and writes nothing', async (_label, send) => {
    const response = await send('Asha Abcdefghijklm')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'First and last name must each be 12 letters or less' })
    expect(writes).toEqual([])
  })

  it('refuses a signed-out request', async () => {
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await create('Asha Brightvale')).status).toBe(401)
    expect((await rename('Asha Brightvale')).status).toBe(401)
    expect(writes).toEqual([])
  })
})
