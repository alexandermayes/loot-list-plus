// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeFakeQueryDb, type FakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'
import { generateGuildApiKey } from '@/lib/guild-api/keys'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { GET } from '../route'

// A key must open its own guild's loot history and nothing else, only while
// the guild has Premium, and a failed read must never look like an empty one.

const afterTasks: Array<() => Promise<void>> = []
vi.mock('next/server', async importOriginal => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => Promise<void>) => { afterTasks.push(task) },
}))
vi.mock('@/utils/supabase/typed-service-role', () => ({ createTypedServiceRoleClient: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn() }))

const ours = generateGuildApiKey()
const theirs = generateGuildApiKey()
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`

const award = (n: number, guild: string, date: string, more: Row = {}): Row => ({
  id: ID(n), guild_id: guild, awarded_date: date, created_at: `${date}T23:00:00+00:00`,
  character_id: null, character_name: null, notes: 'officers only', awarded_by: 'officer-1',
  loot_items: { name: `Item ${n}`, wowhead_id: 100 + n, item_slot: 'Head', boss_name: 'Ragnaros', kind: 'item' },
  raid_tiers: { name: 'Molten Core' }, raid_events: null, ...more,
})

function setup(options: { tier?: string; failOn?: string[]; lastUsed?: string | null } = {}): FakeQueryDb {
  const db = makeFakeQueryDb({
    guilds: [{ id: 'g1', subscription_tier: options.tier ?? 'pro' }, { id: 'g2', subscription_tier: 'pro' }],
    guild_api_keys: [
      { id: 'k1', guild_id: 'g1', key_hash: ours.keyHash, last_used_at: options.lastUsed ?? null, guilds: { name: 'Ours' } },
      { id: 'k2', guild_id: 'g2', key_hash: theirs.keyHash, last_used_at: null, guilds: { name: 'Theirs' } },
    ],
    characters: [{ id: 'c1', name: 'Renamed', wow_classes: { name: 'Shaman' } }],
    loot_history: [
      award(1, 'g1', '2027-01-05', { character_id: 'c1', character_name: 'Oldname', raid_events: { raid_teams: { name: 'Main raid' } } }),
      award(2, 'g1', '2027-01-12', { character_name: 'Pug' }),
      award(3, 'g1', '2027-01-12', {
        character_name: 'Pug',
        loot_items: { name: 'Plate helm', wowhead_id: null, item_slot: null, boss_name: 'Needs', kind: 'need' },
      }),
      award(4, 'g2', '2027-01-12', { character_name: 'Stranger' }),
    ],
  }, { failOn: options.failOn })
  vi.mocked(createTypedServiceRoleClient).mockReturnValue(db.client)
  return db
}

const get = (query = '', authorization: string | null = `Bearer ${ours.key}`) =>
  GET(new Request(`http://localhost/api/v1/loot-history${query}`, { headers: authorization ? { authorization } : {} }))

beforeEach(() => {
  afterTasks.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('GET /api/v1/loot-history', () => {
  it("answers with the key's own guild, newest first, without officers' notes", async () => {
    setup()
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.guild).toEqual({ id: 'g1', name: 'Ours' })
    expect(body.next_cursor).toBeNull()
    expect(body.data.map((a: Row) => a.id)).toEqual([ID(3), ID(2), ID(1)])
    expect(body.data[2]).toEqual({
      id: ID(1), awarded_on: '2027-01-05', recorded_at: '2027-01-05T23:00:00+00:00',
      character: { name: 'Renamed', class: 'Shaman' },
      item: { name: 'Item 1', wowhead_id: 101, slot: 'Head', boss: 'Ragnaros', raid: 'Molten Core' },
      raid_team: 'Main raid',
    })
    expect(JSON.stringify(body)).not.toMatch(/officers only|officer-1|Stranger/)
  })

  it('names a need without a Wowhead id or a made-up boss, and someone who is not in LootList+ without a class', async () => {
    setup()
    const { data } = await (await get()).json()
    expect(data[0]).toMatchObject({
      character: { name: 'Pug', class: null }, item: { name: 'Plate helm', wowhead_id: null, boss: null }, raid_team: null,
    })
  })

  it('keeps to the dates asked for', async () => {
    setup()
    const { data } = await (await get('?from=2027-01-05&to=2027-01-11')).json()
    expect(data.map((a: Row) => a.id)).toEqual([ID(1)])
  })

  it('pages through every award once, two of them on the same night, and then stops', async () => {
    setup()
    const pages: string[][] = []
    let cursor: string | null = null
    do {
      const body = await (await get(`?limit=1${cursor ? `&cursor=${cursor}` : ''}`)).json()
      pages.push(body.data.map((a: Row) => a.id))
      cursor = body.next_cursor
    } while (cursor && pages.length < 10)
    expect(pages).toEqual([[ID(3)], [ID(2)], [ID(1)]])
  })

  it('gives no cursor when the page holds exactly what is left', async () => {
    setup()
    expect((await (await get('?limit=3')).json()).next_cursor).toBeNull()
  })

  it.each([
    ['no key', null], ['a key we never made', `Bearer ${generateGuildApiKey().key}`], ['something else', 'Bearer abc'],
  ])('answers 401 to %s and reads no loot', async (_name, authorization) => {
    const db = setup()
    const res = await get('', authorization)
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe('invalid_key')
    expect(db.calls.some(call => call.table === 'loot_history')).toBe(false)
  })

  it('answers 403 to a guild without Premium before it reads any loot', async () => {
    const db = setup({ tier: 'free' })
    const res = await get()
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('premium_required')
    expect(db.calls.some(call => call.table === 'loot_history')).toBe(false)
  })

  it('answers 400 to an option it cannot use', async () => {
    setup()
    const res = await get('?limit=9999')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ code: 'invalid_request', error: expect.stringContaining('limit') })
  })

  it.each(['guild_api_keys', 'guilds', 'loot_history', 'characters'])('answers 500, not an empty list, when %s cannot be read', async (table) => {
    setup({ failOn: [table] })
    const res = await get()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Internal server error', code: 'server_error' })
  })

  it('saves when a key was last used, once an hour at most', async () => {
    const db = setup({ lastUsed: new Date(Date.now() - 2 * 3600_000).toISOString() })
    await get()
    await Promise.all(afterTasks.map(task => task()))
    expect(Date.parse(db.tables.guild_api_keys[0].last_used_at)).toBeGreaterThan(Date.now() - 60_000)
    expect(db.tables.guild_api_keys[1].last_used_at).toBeNull()

    afterTasks.length = 0
    await get()
    expect(afterTasks).toHaveLength(0)
  })
})
