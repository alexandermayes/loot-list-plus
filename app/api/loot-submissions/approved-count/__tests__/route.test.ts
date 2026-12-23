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

const filters: unknown[][] = []
let answer: { count: number | null; error: { message: string } | null }
const from = vi.fn(() => {
  const chain: Record<string, unknown> = {}
  chain.select = () => chain
  chain.eq = (...filter: unknown[]) => { filters.push(filter); return chain }
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve)
  return chain
})
const get = (query = '?guild_id=guild-1') => GET(new NextRequest(`http://localhost/api/loot-submissions/approved-count${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  filters.length = 0
  answer = { count: 3, error: null }
  vi.mocked(createServiceRoleClient).mockReturnValue({ from } as never)
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true })
})

describe('GET /api/loot-submissions/approved-count', () => {
  it("counts the guild's approved lists for someone with Manage settings", async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ count: 3 })
    expect(verifyPermission).toHaveBeenCalledWith(expect.anything(), 'user-1', 'guild-1', 'manage_settings')
    expect(filters).toEqual([['guild_id', 'guild-1'], ['status', 'approved']])
  })

  it('reads nothing without a session, a guild or the permission', async () => {
    expect((await get('')).status).toBe(400)
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false })
    expect((await get()).status).toBe(403)
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await get()).status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('answers 500 when the read fails, never 0', async () => {
    answer = { count: null, error: { message: 'down' } }
    const res = await get()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Internal server error' })
  })
})
