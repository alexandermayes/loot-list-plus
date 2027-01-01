// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'

// The gate itself runs for real: only the database and the session are made up.
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))

type Row = Record<string, unknown>
const USERS = ['raider', 'other', 'viewer', 'looter', 'officer', 'former']
// The membership check only accepts real ids; the answers below read by name.
const character = (user: string) => `00000000-0000-4000-8000-00000000000${USERS.indexOf(user)}`
const tier = (id: string, phase: number, over: Row = {}) => ({ id, phase, expansion_id: 'exp', master_sheet_visible: true, ...over })
const member = (user: string, role = 'Member', over: Row = {}) => ({ character_id: character(user), guild_id: 'guild', role, is_active: true, ...over })
const passed = (user: string, loot_item_id: string, times_passed: number) => ({ guild_id: 'guild', character_id: character(user), loot_item_id, times_passed })

let tables: Record<string, Row[]>
let failing: string | null

function client() {
  return {
    from(table: string) {
      let rows = tables[table] ?? []
      const answer = () => failing === table ? { data: null, error: { message: 'down' } } : { data: rows, error: null }
      const chain: Record<string, unknown> = {}
      for (const method of ['select', 'order', 'range']) chain[method] = () => chain
      chain.eq = (column: string, value: unknown) => { rows = rows.filter(row => row[column] === value); return chain }
      chain.in = (column: string, values: unknown[]) => { rows = rows.filter(row => values.includes(row[column])); return chain }
      chain.single = async () => ({ data: rows[0] ?? null, error: null })
      chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve)
      return chain
    },
  }
}

const read = async (query = '') => {
  const res = await GET(new NextRequest(`http://localhost/api/blp?guild_id=guild${query}`))
  const { data } = await res.json()
  const byName = (key: string) => USERS.reduce((name, user) => name.replace(character(user), user), key)
  return { status: res.status, data: data && Object.fromEntries(Object.entries(data).map(([key, value]) => [byName(key), value])) }
}
const as = (user: string | null) =>
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: user ? { id: user } : null, error: null } as never)

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(createServiceRoleClient).mockImplementation(() => client() as never)
  as('raider')
  failing = null
  tables = {
    characters: USERS.map(user => ({ id: character(user), user_id: user })),
    character_guild_memberships: [
      member('raider'), member('other'), member('viewer', 'Viewer'), member('looter', 'Looter'),
      member('officer', 'Officer'), member('former', 'Member', { is_active: false }),
    ],
    guilds: [{ id: 'guild', created_by: 'owner' }],
    guild_roles: [
      { guild_id: 'guild', name: 'Member', position: 10, permissions: [] },
      { guild_id: 'guild', name: 'Viewer', position: 20, permissions: ['view_master_sheet'] },
      { guild_id: 'guild', name: 'Looter', position: 20, permissions: ['manage_loot'] },
      { guild_id: 'guild', name: 'Officer', position: 50, permissions: [] },
    ],
    loot_items: [
      { id: 'open', raid_tier_id: 't1' }, { id: 'later', raid_tier_id: 't2' }, { id: 'ranks-off', raid_tier_id: 't1-off' },
    ],
    raid_tiers: [tier('t1', 1), tier('t2', 2), tier('t1-off', 1, { master_sheet_visible: false })],
    expansions: [{ id: 'exp', phase_groups: null, phase_deadlines: null, deadline_hidden_phases: null }],
    loot_submissions: [{ guild_id: 'guild', character_id: character('raider'), expansion_id: 'exp', phase: 1, status: 'approved' }],
    blp_tracking: [
      passed('raider', 'open', 1), passed('raider', 'later', 2), passed('raider', 'ranks-off', 3),
      passed('other', 'open', 4), passed('other', 'later', 5), passed('other', 'ranks-off', 6),
    ],
  }
})

const OWN = { 'raider-open': 1, 'raider-later': 2, 'raider-ranks-off': 3 }
const EVERYTHING = { ...OWN, 'other-open': 4, 'other-later': 5, 'other-ranks-off': 6 }

describe('GET /api/blp', () => {
  it("gives a raider their own rows, and others' only where they may see the rankings", async () => {
    // Not the phase they have no approved list for, nor the raid with Ranks off.
    expect((await read()).data).toEqual({ ...OWN, 'other-open': 4 })
    expect((await read('&item_ids=open,later')).data).toEqual({ 'raider-open': 1, 'raider-later': 2, 'other-open': 4 })
  })

  it('gives a raider only their own rows while the phase is hidden until its deadline', async () => {
    tables.expansions[0].deadline_hidden_phases = [1]
    tables.expansions[0].phase_deadlines = { '1': '2099-01-01T00:00:00.000Z' }
    expect((await read()).data).toEqual(OWN)
  })

  it('gives a raider without an approved list only their own rows', async () => {
    as('other')
    expect((await read()).data).toEqual({ 'other-open': 4, 'other-later': 5, 'other-ranks-off': 6 })
  })

  it.each(['officer', 'looter', 'viewer', 'owner'])('gives everything to the %s', async user => {
    as(user)
    expect((await read()).data).toEqual(EVERYTHING)
  })

  it.each([['former', 403], ['stranger', 403], [null, 401]])('refuses %s', async (user, status) => {
    as(user)
    expect((await read()).status).toBe(status)
  })

  it.each(['blp_tracking', 'raid_tiers', 'loot_submissions', 'guild_roles'])('answers 500, not a shorter map, when reading %s fails', async table => {
    failing = table
    const { status, data } = await read()
    expect(status).toBe(500)
    expect(data).toBeUndefined()
  })
})
