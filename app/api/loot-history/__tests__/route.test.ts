// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn() }))
vi.mock('@/utils/batch-display-names', () => ({ batchGetDisplayNames: async () => new Map() }))

type Row = Record<string, unknown>
type Answer = { data: Row[] | null; error: { message: string } | null; count?: number }

/** What each table holds; the fake ignores filters, so a table answers what a test puts in it. */
let tables: Record<string, Row[]>
let failing: string | null
let asked: string[]

function client() {
  return {
    from(table: string) {
      asked.push(table)
      const answer = (): Answer => table === failing
        ? { data: null, error: { message: 'boom' } }
        : { data: tables[table], error: null, count: tables[table].length }
      const chain: Record<string, unknown> = {}
      for (const method of ['select', 'eq', 'in', 'ilike', 'gte', 'lte', 'order', 'limit', 'range']) chain[method] = () => chain
      chain.then = (resolve: (answer: Answer) => unknown) => Promise.resolve(answer()).then(resolve)
      return chain
    },
  }
}

const get = async (filters: Record<string, string> = {}) => {
  const response = await GET(new NextRequest(`http://localhost/api/loot-history?${new URLSearchParams({ guild_id: 'guild-1', ...filters })}`))
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(createServiceRoleClient).mockImplementation(client as never)
  tables = {
    characters: [{ id: 'char-1' }],
    character_guild_memberships: [{ id: 'membership-1' }],
    expansions: [{ id: 'exp-1' }],
    raid_tiers: [{ id: 'tier-1' }],
    loot_items: [{ id: 'item-1' }],
    raid_team_members: [{ character_id: 'char-1' }],
    loot_history: [{ id: 'loot-1', awarded_date: '2026-12-01', character_name: 'Aldra', loot_items: { name: 'Test Blade' } }],
  }
  failing = null
  asked = []
})
afterEach(() => { vi.restoreAllMocks() })

// The table each filter looks up before it can read the history.
const LOOKUPS: [string, Record<string, string>][] = [
  ['expansions', { phase: '1' }],
  ['raid_tiers', { phase: '1' }],
  ['loot_items', { item: 'Blade' }],
  ['raid_team_members', { raid_team_id: 'red' }],
]

describe('GET /api/loot-history', () => {
  it.each(LOOKUPS)('answers 500, not an empty history, when the %s lookup fails', async (table, filters) => {
    failing = table
    const { status, body } = await get(filters)
    expect(status).toBe(500)
    expect(body.data).toBeUndefined()

    failing = null
    expect((await get(filters)).body.data).toMatchObject([{ id: 'loot-1', item_name: 'Test Blade' }])
  })

  it.each(LOOKUPS)('answers an empty history when the %s lookup finds nothing', async (table, filters) => {
    tables[table] = []
    expect(await get(filters)).toEqual({
      status: 200,
      body: { data: [], pagination: { total: 0, limit: 50, offset: 0, filtered_count: 0 } },
    })
  })

  it('answers an empty history for a guild with no loot', async () => {
    tables.loot_history = []
    const { status, body } = await get()
    expect(status).toBe(200)
    expect(body).toMatchObject({ data: [], pagination: { total: 0 } })
  })

  it.each(['characters', 'character_guild_memberships'])('answers 500, not "not a member", when the %s lookup fails', async table => {
    failing = table
    expect((await get()).status).toBe(500)
    expect(asked).not.toContain('loot_history')
  })

  it.each(['characters', 'character_guild_memberships'])('answers 403 and reads no loot for someone with no %s row', async table => {
    tables[table] = []
    expect(await get()).toEqual({ status: 403, body: { error: 'Not a member of this guild' } })
    expect(asked).not.toContain('loot_history')
  })
})
