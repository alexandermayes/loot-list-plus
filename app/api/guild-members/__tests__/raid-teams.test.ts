// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '../route'

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, teamsFail: false }))

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(), getAuthenticatedUser: async () => ({ user: { id: 'user-1' }, error: null }) }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))
vi.mock('@/utils/batch-display-names', () => ({ batchGetDisplayNames: async () => new Map() }))
vi.mock('@/lib/cache/user-bundle', () => ({ revalidateUserBundle: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      let rows = state.tables[table] ?? []
      const failed = table === 'raid_team_members' && state.teamsFail
      const chain: Record<string, unknown> = {}
      for (const method of ['select', 'order', 'limit']) chain[method] = () => chain
      chain.eq = (column: string, value: unknown) => { rows = rows.filter(row => !(column in row) || row[column] === value); return chain }
      chain.in = (column: string, values: unknown[]) => { rows = rows.filter(row => values.includes(row[column])); return chain }
      chain.range = (start: number, end: number) => { rows = rows.slice(start, end + 1); return chain }
      chain.single = async () => ({ data: rows[0] ?? null, error: null })
      chain.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(failed ? { data: null, error: { message: 'boom' } } : { data: rows, error: null }).then(resolve)
      return chain
    },
  }),
}))

const onTeam = (character_id: string, id: string, sort_order: number, guild_id = 'guild-1') =>
  ({ guild_id, character_id, raid_team: { id, name: id, color_hex: '#123456', sort_order } })
const get = async () => {
  const res = await GET(new NextRequest('http://localhost/api/guild-members?guild_id=guild-1&include_stats=true'))
  expect(res.status).toBe(200)
  return (await res.json()).members[0].characters.map((c: { name: string; raid_teams?: { id: string }[] }) => [c.name, c.raid_teams?.map(team => team.id)])
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  state.teamsFail = false
  state.tables = {
    characters: [{ id: 'aldra', user_id: 'user-1' }],
    character_guild_memberships: [['aldra', 'Aldra', true], ['alt', 'Zalt', false]].map(([id, name, is_main]) => ({
      guild_id: 'guild-1', character_id: id, role: 'Member', is_active: true, joined_at: null, joined_via: null, membership_status: 'full',
      character: { id, user_id: 'user-1', name, is_main, class: null, spec: null },
    })),
    raid_team_members: [onTeam('aldra', 'blue', 1), onTeam('aldra', 'red', 0), onTeam('aldra', 'elsewhere', 0, 'guild-2')],
  }
})

describe('GET /api/guild-members with raid teams', () => {
  it("lists every team a character is on in this guild, in the guild's order", async () => {
    expect(await get()).toEqual([['Aldra', ['red', 'blue']], ['Zalt', []]])
  })

  it('leaves the teams out, and still lists the members, when the teams cannot be read', async () => {
    state.teamsFail = true
    expect(await get()).toEqual([['Aldra', undefined], ['Zalt', undefined]])
  })
})
