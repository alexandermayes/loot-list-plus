// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse, type NextRequest } from 'next/server'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/feature-gate', () => ({ requirePro: vi.fn() }))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))

import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { requirePro } from '@/utils/feature-gate'
import { logAudit } from '@/utils/audit/log'
import { DELETE, GET, POST } from '../route'

type Row = Record<string, string | boolean>
type Op = 'load' | 'add' | 'remove'
const databaseError = { code: '23503', message: 'insert or update on table "raid_team_members" violates foreign key constraint' }

/** In-memory raid_team_members with the unique rule the database keeps: one row per team and character. `failing` names the one call on it that the database refuses. */
function makeDb(members: Row[], failing?: Op) {
  const tables: Record<string, Row[]> = {
    raid_teams: [{ id: 'red', guild_id: 'guild-1', name: 'Red' }, { id: 'blue', guild_id: 'guild-1', name: 'Blue' }],
    character_guild_memberships: ['ana', 'bo'].map(character_id => ({ character_id, guild_id: 'guild-1', is_active: true })),
    characters: [{ id: 'ana', user_id: 'user-1' }],
    raid_team_members: members,
  }
  const client = {
    from(table: string) {
      const keep: Array<(row: Row) => boolean> = []
      let remove = false
      let added: Row[] | null = null
      const run = () => {
        const op: Op = added ? 'add' : remove ? 'remove' : 'load'
        if (table === 'raid_team_members' && op === failing) return { data: null, error: databaseError }
        if (added) return { data: added, error: null }
        const hit = tables[table].filter(row => keep.every(test => test(row)))
        if (remove) tables[table] = tables[table].filter(row => !hit.includes(row))
        return { data: hit, error: null }
      }
      const chain: Record<string, unknown> = {
        select: () => chain,
        delete: () => { remove = true; return chain },
        eq: (col: string, value: unknown) => { keep.push(row => row[col] === value); return chain },
        neq: (col: string, value: unknown) => { keep.push(row => row[col] !== value); return chain },
        in: (col: string, values: unknown[]) => { keep.push(row => values.includes(row[col])); return chain },
        upsert: (rows: Row[]) => {
          added = rows.filter(row => !tables[table].some(old => old.raid_team_id === row.raid_team_id && old.character_id === row.character_id))
          if (failing !== 'add') tables[table].push(...added)
          return chain
        },
        order: () => chain,
        limit: () => chain,
        single: async () => { const { data } = run(); return { data: data?.[0] ?? null, error: null } },
        maybeSingle: () => (chain.single as () => unknown)(),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve),
      }
      return chain
    },
  }
  vi.mocked(createServiceRoleClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceRoleClient>)
  return { teamsOf: (id: string) => tables.raid_team_members.filter(row => row.character_id === id).map(row => row.raid_team_id) }
}

const on = (raid_team_id: string, character_id: string): Row => ({ raid_team_id, character_id, guild_id: 'guild-1' })
const request = (character_ids: string[]) => ({ json: async () => ({ character_ids }) }) as unknown as NextRequest
const team = (id: string) => ({ params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(requirePro).mockResolvedValue({ isPro: true } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
})

describe('POST /api/raid-teams/[id]/members', () => {
  it('adds a character to a second team without taking them off the first (GH #619)', async () => {
    const db = makeDb([on('red', 'ana'), on('red', 'bo')])
    const res = await POST(request(['ana']), team('blue'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, added: 1 })
    expect(db.teamsOf('ana')).toEqual(['red', 'blue'])
    expect(db.teamsOf('bo')).toEqual(['red'])
  })

  it('does nothing for a character already on the team', async () => {
    const db = makeDb([on('red', 'ana')])
    expect(await (await POST(request(['ana']), team('red'))).json()).toEqual({ success: true, added: 0 })
    expect(db.teamsOf('ana')).toEqual(['red'])
  })

  it('refuses a member without the roster permission, and changes nothing', async () => {
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false } as never)
    const db = makeDb([on('red', 'ana')])
    expect((await POST(request(['ana']), team('blue'))).status).toBe(403)
    expect(db.teamsOf('ana')).toEqual(['red'])
  })

  it('refuses a guild without Premium', async () => {
    vi.mocked(requirePro).mockResolvedValue({ isPro: false, error: NextResponse.json({ error: 'Premium' }, { status: 403 }) } as never)
    const db = makeDb([on('red', 'ana')])
    expect((await POST(request(['ana']), team('blue'))).status).toBe(403)
    expect(db.teamsOf('ana')).toEqual(['red'])
  })

  it('keeps the first team when the write fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = makeDb([on('red', 'ana')], 'add')
    expect((await POST(request(['ana']), team('blue'))).status).toBe(500)
    expect(db.teamsOf('ana')).toEqual(['red'])
  })
})

describe('DELETE /api/raid-teams/[id]/members', () => {
  it('takes a character off that team only', async () => {
    const db = makeDb([on('red', 'ana'), on('blue', 'ana')])
    expect((await DELETE(request(['ana']), team('red'))).status).toBe(200)
    expect(db.teamsOf('ana')).toEqual(['blue'])
  })
})

describe('/api/raid-teams/[id]/members when the database refuses', () => {
  it.each([
    ['load', () => GET(request([]), team('red')), "Couldn't load the team's members. Try again."],
    ['add', () => POST(request(['bo']), team('red')), "Couldn't add members to Red. Try again."],
    ['remove', () => DELETE(request(['ana']), team('red')), "Couldn't remove members from Red. Try again."],
  ] as const)('%s: answers with its own message and logs the real error', async (op, call, message) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = makeDb([on('red', 'ana')], op)
    const res = await call()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: message })
    expect(log).toHaveBeenCalledWith(expect.any(String), databaseError)
    expect(logAudit).not.toHaveBeenCalled()
    expect([db.teamsOf('ana'), db.teamsOf('bo')]).toEqual([['red'], []])
  })
})
