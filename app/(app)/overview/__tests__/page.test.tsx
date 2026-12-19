import { expect, it, vi } from 'vitest'
import { getAttendanceSummary } from '@/lib/cache/dashboard-attendance'
import Dashboard from '../page'

vi.mock('../components/DashboardContent', () => ({ default: () => null }))
vi.mock('@/lib/cache/dashboard-attendance', () => ({ getAttendanceSummary: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }) } }),
}))
vi.mock('@/lib/cache/user-bundle', () => ({
  getCachedUserBundle: async () => ({
    characters: [{ id: 'char-1', name: 'Aldra' }],
    activePreferences: { active_character_id: 'char-1', active_guild_id: 'guild-1' },
    memberships: [
      { character_id: 'char-1', guild_id: 'guild-2', joined_at: '2026-10-01', guild: { active_expansion_id: 'exp-2' } },
      { character_id: 'char-1', guild_id: 'guild-1', joined_at: '2026-11-01', guild: { active_expansion_id: 'exp-1' } },
    ],
  }),
}))

it("asks for attendance in the active guild's own expansion", async () => {
  await Dashboard()
  expect(getAttendanceSummary).toHaveBeenCalledWith({
    guildId: 'guild-1', characterId: 'char-1', expansionId: 'exp-1', memberJoinedAt: '2026-11-01',
  })
})
