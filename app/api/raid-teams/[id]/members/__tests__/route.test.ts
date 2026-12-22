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
import { DELETE, POST } from '../route'

type Row = Record<string, string | boolean>

/** In-memory raid_team_members with the unique rule the database keeps: one row per team and character. */
function makeDb(members: Row[], upsertError?: string) {
  const tables: Record<string, Row[]> = {
    raid_teams: [{ id: 'red', guild_id: 'guild-1', name: 'Red' }, { id: 'blue', guild_id: 'guild-1', name: 'Blue' }],
    character_guild_memberships: ['ana', 'bo'].map(character_id => ({ character_id, guild_id: 'guild-1', is_active: true })),
    raid_team_members: members,
  }
  const client = {
    from(table: string) {
      const keep: Array<(row: Row) => boolean> = []
      let remove = false
      let added: Row[] | null = null
      const run = () => {
        if (added) return upsertError ? { data: null, error: { message: upsertError } } : { data: added, error: null }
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
          if (!upsertError) tables[table].push(...added)
          return chain
        },
        single: async () => { const { data } = run(); return { data: data?.[0] ?? null, error: null } },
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
    const db = makeDb([on('red', 'ana')], 'boom')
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
