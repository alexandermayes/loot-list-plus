// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { verifyPermission } from '@/utils/server-roles'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn() }))

type Row = { submission_id: string; note: string }
type Page = { data: Row[] | null; error: { message: string } | null }

/** Answers each .range() with the next page and records every call made on the query. */
function useClient(pages: Page[]) {
  const ops: Array<[string, ...unknown[]]> = []
  let page = 0
  const builder: Record<string, unknown> = {}
  for (const method of ['from', 'select', 'eq', 'neq', 'order']) {
    builder[method] = (...args: unknown[]) => { ops.push([method, ...args]); return builder }
  }
  builder.range = (...args: unknown[]) => { ops.push(['range', ...args]); return Promise.resolve(pages[page++]) }
  vi.mocked(createServiceRoleClient).mockReturnValue(builder as never)
  return ops
}

const get = (query = '?guild_id=guild-1') => GET(new NextRequest(`http://localhost/api/loot-submissions/notes${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true })
})

describe('GET /api/loot-submissions/notes', () => {
  it('answers 401 without a user and 400 without a guild, reading nothing', async () => {
    const ops = useClient([])
    expect((await get('')).status).toBe(400)
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await get()).status).toBe(401)
    expect(ops).toEqual([])
  })

  it('answers 403 and reads no note without Manage submissions', async () => {
    const ops = useClient([])
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false, error: 'Insufficient permissions' })
    const res = await get()
    expect(res.status).toBe(403)
    expect(verifyPermission).toHaveBeenCalledWith(expect.anything(), 'user-1', 'guild-1', 'manage_submissions')
    expect(ops).toEqual([])
  })

  it("returns every page of the guild's notes by list id, without drafts or caching", async () => {
    const full = Array.from({ length: 1000 }, (_, i) => ({ submission_id: `s-${i}`, note: `n-${i}` }))
    const ops = useClient([{ data: full, error: null }, { data: [{ submission_id: 'last', note: 'Swapped my ring' }], error: null }])
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    const { notes } = await res.json()
    expect(Object.keys(notes)).toHaveLength(1001)
    expect(notes.last).toBe('Swapped my ring')
    expect(ops).toContainEqual(['eq', 'loot_submissions.guild_id', 'guild-1'])
    expect(ops).toContainEqual(['neq', 'loot_submissions.status', 'draft'])
    expect(ops.filter(([method]) => method === 'range')).toEqual([['range', 0, 999], ['range', 1000, 1999]])
  })

  it('answers 500 when the read fails, never an empty set', async () => {
    useClient([{ data: null, error: { message: 'down' } }])
    const res = await get()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Internal server error' })
  })
})
