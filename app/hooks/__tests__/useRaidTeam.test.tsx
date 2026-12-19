import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRaidTeam } from '../useRaidTeam'

// "No teams" and "couldn't read the teams" both leave the list empty, so the
// hook has to tell them apart.

type Guild = { id: string; subscription_tier: string }
type Answer = { data: unknown; error: { message: string } | null }

const state = vi.hoisted(() => ({
  guild: null as Guild | null,
  query: '',
  answers: {} as Record<string, Answer | Promise<Answer>>,
  reads: [] as string[],
  replace: vi.fn(),
}))

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => ({ activeGuild: state.guild }) }))
vi.mock('next/navigation', () => {
  const router = { replace: state.replace }
  return {
    useRouter: () => router,
    usePathname: () => '/attendance',
    useSearchParams: () => new URLSearchParams(state.query),
  }
})
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    from: () => {
      let guildId = ''
      const chain: Record<string, unknown> = {}
      for (const method of ['select', 'order']) chain[method] = () => chain
      chain.eq = (_column: string, value: string) => { guildId = value; return chain }
      chain.then = (resolve: (a: Answer) => unknown, reject: (e: unknown) => unknown) => {
        state.reads.push(guildId)
        return Promise.resolve(state.answers[guildId]).then(resolve, reject)
      }
      return chain
    },
  }),
}))

const FAILED: Answer = { data: null, error: { message: 'boom' } }
const TEAMS: Answer = { data: [{ id: 'red', name: 'Red', is_default: true }, { id: 'blue', name: 'Blue', is_default: false }], error: null }
const NONE: Answer = { data: [], error: null }
const CHOICE = JSON.stringify({ guildId: 'guild-1', teamId: 'blue' })

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  state.guild = { id: 'guild-1', subscription_tier: 'pro' }
  state.query = ''
  state.answers = { 'guild-1': TEAMS }
  state.reads = []
  state.replace.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useRaidTeam', () => {
  it('says the read failed, picks no team and leaves the stored choice alone', async () => {
    localStorage.setItem('lootlist_active_team', CHOICE)
    state.answers['guild-1'] = FAILED
    const { result } = renderHook(() => useRaidTeam())
    await waitFor(() => expect(result.current.loadFailed).toBe(true))
    expect(result.current).toMatchObject({ loading: false, teams: [], hasTeams: false, activeTeamId: null })
    expect(localStorage.getItem('lootlist_active_team')).toBe(CHOICE)
    expect(state.replace).not.toHaveBeenCalled()
  })

  it('treats a read that throws as failed', async () => {
    state.answers['guild-1'] = Promise.reject(new Error('offline'))
    const { result } = renderHook(() => useRaidTeam())
    await waitFor(() => expect(result.current.loadFailed).toBe(true))
    expect(result.current.loading).toBe(false)
  })

  it('reads again on retry and lands on the stored team', async () => {
    localStorage.setItem('lootlist_active_team', CHOICE)
    state.answers['guild-1'] = FAILED
    const { result } = renderHook(() => useRaidTeam())
    await waitFor(() => expect(result.current.loadFailed).toBe(true))

    state.answers['guild-1'] = TEAMS
    act(() => result.current.retry())
    expect(result.current).toMatchObject({ loading: true, loadFailed: false })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current).toMatchObject({ loadFailed: false, hasTeams: true, activeTeamId: 'blue' })
    expect(state.reads).toEqual(['guild-1', 'guild-1'])
  })

  it('fails again when the retry fails', async () => {
    state.answers['guild-1'] = FAILED
    const { result } = renderHook(() => useRaidTeam())
    await waitFor(() => expect(result.current.loadFailed).toBe(true))
    act(() => result.current.retry())
    expect(result.current.loadFailed).toBe(false)
    await waitFor(() => expect(result.current.loadFailed).toBe(true))
  })

  it('a guild with no teams is loaded, not failed', async () => {
    state.answers['guild-1'] = NONE
    const { result } = renderHook(() => useRaidTeam())
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current).toMatchObject({ loadFailed: false, hasTeams: false, activeTeamId: null, isPro: true })
  })

  it('a guild without the feature never reads teams and never waits', () => {
    state.guild = { id: 'guild-1', subscription_tier: 'free' }
    const { result } = renderHook(() => useRaidTeam())
    expect(result.current).toMatchObject({ loading: false, loadFailed: false, hasTeams: false, isPro: false })
    expect(state.reads).toEqual([])
  })

  it('does not carry one guild\'s failure or teams into the next guild', async () => {
    state.answers = { 'guild-1': FAILED, 'guild-2': TEAMS, 'guild-3': NONE }
    const { result, rerender } = renderHook(() => useRaidTeam())
    await waitFor(() => expect(result.current.loadFailed).toBe(true))

    state.guild = { id: 'guild-2', subscription_tier: 'pro' }
    rerender()
    expect(result.current).toMatchObject({ loading: true, loadFailed: false })
    await waitFor(() => expect(result.current.hasTeams).toBe(true))

    state.guild = { id: 'guild-3', subscription_tier: 'pro' }
    rerender()
    expect(result.current).toMatchObject({ loading: true, hasTeams: false, teams: [] })
    await waitFor(() => expect(result.current.loading).toBe(false))
  })

  it('stops waiting when the guild changes to one without the feature mid-read', () => {
    state.answers['guild-1'] = new Promise(() => {})
    const { result, rerender } = renderHook(() => useRaidTeam())
    expect(result.current.loading).toBe(true)
    state.guild = { id: 'guild-2', subscription_tier: 'free' }
    rerender()
    expect(result.current.loading).toBe(false)
  })
})
