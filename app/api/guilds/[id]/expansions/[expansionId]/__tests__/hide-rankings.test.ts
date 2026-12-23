// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PATCH } from '../route'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'

vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))

const saved = { groups: null as number[][] | null, hidden: [] as number[], tierPhases: [1, 2, 3], failing: '' }
let updates: Array<{ table: string; payload: unknown }> = []

beforeEach(() => {
  Object.assign(saved, { groups: null, hidden: [], tierPhases: [1, 2, 3], failing: '' })
  updates = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
  vi.mocked(createServiceRoleClient).mockReturnValue({
    from(table: string) {
      let phase: unknown
      const answer = () => {
        if (saved.failing === table) return { data: null, error: { message: 'boom' } }
        if (table === 'raid_tiers') {
          return { data: saved.tierPhases.filter(p => p === phase).map(p => ({ id: `tier-${p}` })), error: null }
        }
        return {
          data: { id: 'exp-1', name: 'Classic', phase_groups: saved.groups, deadline_hidden_phases: saved.hidden },
          error: null,
        }
      }
      const builder: Record<string, unknown> = {
        select: () => builder,
        limit: () => builder,
        single: async () => answer(),
        eq: (column: string, value: unknown) => { if (column === 'phase') phase = value; return builder },
        update: (payload: unknown) => { updates.push({ table, payload }); return builder },
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve),
      }
      return builder
    },
  } as never)
})

function patch(body: unknown) {
  const request = new Request('http://localhost/api', { method: 'PATCH', body: JSON.stringify(body) })
  return PATCH(request as never, { params: Promise.resolve({ id: 'g1', expansionId: 'exp-1' }) })
}
const toggle = (phase: unknown, enabled: unknown) => patch({ hideRankingsUntilDeadline: { phase, enabled } })

describe('PATCH hideRankingsUntilDeadline (GH #626)', () => {
  it('turns the option on for one phase and leaves the others alone', async () => {
    saved.hidden = [3]
    const res = await toggle(1, true)
    expect(res.status).toBe(200)
    expect((await res.json()).deadline_hidden_phases).toEqual([1, 3])
    expect(updates).toEqual([{ table: 'expansions', payload: { deadline_hidden_phases: [1, 3] } }])
  })

  it('turns it off', async () => {
    saved.hidden = [1, 3]
    await toggle(1, false)
    expect(updates).toEqual([{ table: 'expansions', payload: { deadline_hidden_phases: [3] } }])
  })

  it('changes merged phases together, both ways', async () => {
    saved.groups = [[1, 2]]
    await toggle(2, true)
    saved.hidden = [1, 2, 3]
    await toggle(1, false)
    expect(updates.map(u => u.payload)).toEqual([{ deadline_hidden_phases: [1, 2] }, { deadline_hidden_phases: [3] }])
  })

  it('saves the deadline and the option in one write', async () => {
    const phaseDeadlines = { '1': '2026-12-30T20:00:00.000Z' }
    await patch({ hideRankingsUntilDeadline: { phase: 1, enabled: true }, phaseDeadlines })
    expect(updates).toEqual([
      { table: 'expansions', payload: { phase_deadlines: phaseDeadlines, deadline_hidden_phases: [1] } },
    ])
  })

  it.each([[1.5, true], ['1', true], [undefined, true], [1, 'yes'], [1, undefined]])(
    'refuses phase %s, enabled %s without a write', async (phase, enabled) => {
      expect((await toggle(phase, enabled)).status).toBe(400)
      expect(updates).toEqual([])
    })

  it('refuses null and a phase the expansion does not have', async () => {
    expect((await patch({ hideRankingsUntilDeadline: null })).status).toBe(400)
    expect((await toggle(9, true)).status).toBe(400)
    expect(updates).toEqual([])
  })

  it('writes nothing when the raids cannot be read', async () => {
    saved.failing = 'raid_tiers'
    expect((await toggle(1, true)).status).toBe(500)
    expect(updates).toEqual([])
  })

  it('writes nothing without the settings permission', async () => {
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false } as never)
    expect((await toggle(1, true)).status).toBe(403)
    expect(updates).toEqual([])
  })
})
