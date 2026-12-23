// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { verifyPermission } from '@/utils/server-roles'
import { requirePro } from '@/utils/feature-gate'
import { logAudit } from '@/utils/audit/log'

// What moves and what stays is decided in SQL: see
// app/services/__tests__/move-raids-to-team-pglite.test.ts.

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/feature-gate', () => ({ requirePro: vi.fn() }))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/cache/dashboard-attendance', () => ({ revalidateGuildRaidEvents: vi.fn() }))

const team = { id: 'team-a', guild_id: 'guild-1', name: 'Alpha' }
const rpc = vi.fn()

async function post(body: unknown) {
  const request = new NextRequest('http://localhost/api/raid-teams/team-a/assign-events', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  const response = await POST(request, { params: Promise.resolve({ id: team.id }) })
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  rpc.mockResolvedValue({ data: { moved: 6, kept_dates: ['2026-12-08'] }, error: null })
  const single = async () => ({ data: team, error: null })
  vi.mocked(createServiceRoleClient).mockReturnValue({
    from: () => ({ select: () => ({ eq: () => ({ single }) }) }),
    rpc,
  } as never)
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'officer' }, error: null } as never)
  vi.mocked(requirePro).mockResolvedValue({ isPro: true } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
})

describe('POST /api/raid-teams/[id]/assign-events', () => {
  it.each([
    [{ mode: 'all_unassigned' }, { p_from_team_id: null, p_event_ids: null, p_days: null }],
    [{ mode: 'all_unassigned', days: [2] }, { p_from_team_id: null, p_event_ids: null, p_days: [2] }],
    [{ mode: 'from_team', from_team_id: 'team-b' }, { p_from_team_id: 'team-b', p_event_ids: null, p_days: null }],
    [{ event_ids: ['raid-1'] }, { p_from_team_id: null, p_event_ids: ['raid-1'], p_days: null }],
  ])('moves %j and returns the count and the dates that stayed', async (body, args) => {
    expect(await post(body)).toEqual({ status: 200, body: { success: true, assigned: 6, kept_dates: ['2026-12-08'] } })
    expect(rpc).toHaveBeenCalledWith('move_raids_to_team', { p_team_id: 'team-a', ...args })
    expect(vi.mocked(logAudit).mock.calls[0][0].newData).toMatchObject({ events_assigned: 6, events_kept: 1 })
  })

  it.each([
    ['a refused write', () => rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "raid_events_guild_date_team_key"' } })],
    ['a lost connection', () => rpc.mockRejectedValue(new Error('fetch failed'))],
  ])('hides the database message of %s', async (_name, fail) => {
    fail()
    expect(await post({ mode: 'all_unassigned' })).toEqual({ status: 500, body: { error: "Couldn't move the events. Try again." } })
    expect(logAudit).not.toHaveBeenCalled()
  })

  // A missing from_team_id must not turn into "every raid with no team".
  it.each([[{}], [{ days: [2] }], [{ mode: 'from_team' }], [{ event_ids: [] }]])('refuses %j', async body => {
    expect((await post(body)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refuses someone who cannot manage the roster', async () => {
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false } as never)
    expect((await post({ mode: 'all_unassigned' })).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })
})
