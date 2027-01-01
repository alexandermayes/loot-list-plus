// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from '../route'
import { DELETE, PATCH } from '../[id]/route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { verifyPermission } from '@/utils/server-roles'
import { requirePro } from '@/utils/feature-gate'
import { logAudit } from '@/utils/audit/log'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/feature-gate', () => ({ requirePro: vi.fn() }))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))

const team = { id: 'team-a', guild_id: 'guild-1', name: 'Alpha' }
type Op = 'list' | 'insert' | 'update' | 'delete'
const databaseError = { code: '23503', message: 'update or delete on table "raid_teams" violates foreign key constraint' }

/** Fails only the one raid_teams call named by `failing`; every other read finds a row. */
function useClient(failing: Op, error: { code: string; message: string }) {
  vi.mocked(createServiceRoleClient).mockReturnValue({
    from(table: string) {
      let op: Op | 'read' = 'read'
      const answer = () => Promise.resolve(
        table === 'raid_teams' && op === failing ? { data: null, error } : { data: op === 'read' ? team : [team], error: null }
      )
      const builder = {
        select: (columns?: string) => { if (columns === '*') op = 'list'; return builder },
        insert: () => { op = 'insert'; return builder },
        update: () => { op = 'update'; return builder },
        delete: () => { op = 'delete'; return builder },
        eq: () => builder,
        in: () => builder,
        order: () => builder,
        limit: () => builder,
        single: answer,
        maybeSingle: answer,
        then: (resolve: (value: unknown) => unknown) =>
          (table === 'characters' ? Promise.resolve({ data: [{ id: 'character-1' }], error: null }) : answer()).then(resolve),
      }
      return builder
    },
  } as never)
}

const request = (method: string, body?: unknown) =>
  new NextRequest('http://localhost/api/raid-teams?guild_id=guild-1', { method, body: body ? JSON.stringify(body) : undefined })
const params = { params: Promise.resolve({ id: team.id }) }

const list = () => GET(request('GET'))
const create = () => POST(request('POST', { guild_id: 'guild-1', name: 'Bravo' }))
const update = () => PATCH(request('PATCH', { name: 'Bravo' }), params)
const remove = () => DELETE(request('DELETE'), params)

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'officer' }, error: null } as never)
  vi.mocked(requirePro).mockResolvedValue({ isPro: true } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
})

describe('raid team routes when the database refuses', () => {
  it.each([
    ['list', list, "Couldn't load raid teams. Try again."],
    ['insert', create, "Couldn't create the team. Try again."],
    ['update', update, "Couldn't update the team. Try again."],
    ['delete', remove, "Couldn't delete the team. Try again."],
  ] as const)('%s: answers with its own message and logs the real error', async (op, call, message) => {
    useClient(op, databaseError)
    const response = await call()
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: message })
    expect(console.error).toHaveBeenCalledWith(expect.any(String), databaseError)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it.each([
    ['insert', create],
    ['update', update],
  ] as const)('%s: still says when the team name is taken', async (op, call) => {
    useClient(op, { code: '23505', message: 'duplicate key value violates unique constraint' })
    const response = await call()
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'A team with that name already exists' })
  })
})
