import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

import { LIST_LOAD_ERROR, LootListProvider, useLootList } from '@/app/contexts/LootListContext'

// A raider's edit has to reach the server, in the list it was made in, whatever
// they do next. Each case here used to lose the edit or put it somewhere else.

type Items = { loot_item_id: string; rank: number; slot: number }[]
type ListData = { submission: { id: string; status: string; submitted_at: string | null } | null; rankings: Record<string, string>; removedItems: []; locks: [] }

const hoisted = vi.hoisted(() => {
  const state = {
    lists: {} as Record<number, unknown>,
    errors: {} as Record<number, Error | undefined>,
    upserts: [] as { phase: number; status: string }[],
    saves: [] as { submission: string; items: { loot_item_id: string; rank: number; slot: number }[] }[],
    /** Answers for the next item saves, oldest first; a promise holds the save open. */
    answers: [] as (Promise<{ error: { message: string; code?: string } | null }> | { error: { message: string; code?: string } | null })[],
  }
  const supabase = {
    rpc: vi.fn(async (_name: string, args: { p_submission_id: string; p_items: never }) => {
      state.saves.push({ submission: args.p_submission_id, items: args.p_items })
      return (await state.answers.shift()) ?? { error: null }
    }),
    from: (table: string) => {
      let row: unknown = table === 'character_guild_memberships' ? { id: 'm-1', is_active: true } : null
      const link: Record<string, unknown> = {}
      for (const method of ['select', 'eq', 'in', 'order']) link[method] = () => link
      link.upsert = (values: { phase: number; status: string }) => {
        state.upserts.push(values)
        row = { id: `sub-${values.phase}`, status: values.status, submitted_at: null }
        return link
      }
      link.single = async () => ({ data: row, error: null })
      link.maybeSingle = link.single
      return link
    },
  }
  return { state, supabase, showNotification: vi.fn(), router: { replace: vi.fn() } }
})

vi.mock('next/navigation', () => {
  // Follows the address bar, as Next does for history.replaceState.
  let params = new URLSearchParams()
  return {
    useRouter: () => hoisted.router,
    useSearchParams: () => {
      const search = window.location.search.slice(1)
      if (params.toString() !== search) params = new URLSearchParams(search)
      return params
    },
  }
})
vi.mock('swr', () => ({
  mutate: vi.fn(async (key: string, data: unknown) => {
    const phase = /loot-submissions\?.*phase=(\d+)/.exec(key)?.[1]
    if (phase && data && !key.includes('undefined')) hoisted.state.lists[Number(phase)] = data
  }),
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => hoisted.supabase }))
vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    activeGuild: { id: 'guild-1', name: 'Test guild' },
    activeCharacter: { id: 'char-1', name: 'Testchar' },
    loading: false,
    currentExpansion: { expansion_id: 'exp-1' },
    viewingExpansionId: null,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: hoisted.showNotification }) }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/app/hooks/usePendingSubmissionCount', () => ({ notifySubmissionChanged: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/app/hooks/use-api', () => {
  const tier = (phase: number) => ({ id: `tier-${phase}`, name: `Raid ${phase}`, phase, is_guild_active: true })
  const tiers = { data: { tiers: [tier(1), tier(2)], current_phase: 1, phase_groups: null }, isLoading: false }
  const mutate = vi.fn()
  return {
    useRaidTiers: () => tiers,
    usePhaseSubmission: (_c: string | null, _e: string | null, phase: number | null) => {
      const data = phase === null ? undefined : hoisted.state.lists[phase]
      const error = phase === null ? undefined : hoisted.state.errors[phase]
      return { data, error, isLoading: !data && !error, mutate }
    },
    usePhaseSubmissionStatuses: () => ({ data: undefined }),
    useCharacterGear: () => ({ data: undefined, isLoading: false, mutate }),
    usePhaseLootItems: () => ({ data: undefined, isLoading: false }),
    invalidatePhaseSubmissionStatuses: vi.fn(),
    invalidateCharacterGear: vi.fn(),
  }
})

const { state } = hoisted
const list = (phase: number, item: string, status = 'draft'): ListData => ({
  submission: { id: `sub-${phase}`, status, submitted_at: null },
  rankings: { '50-1': item },
  removedItems: [],
  locks: [],
})
const itemsOf = (items: Items) => Object.fromEntries(items.map(i => [`${i.rank}-${i.slot}`, i.loot_item_id]))

let api!: ReturnType<typeof useLootList>
function Capture({ onValue }: { onValue: (value: typeof api) => void }) {
  onValue(useLootList())
  return null
}

const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

async function mount() {
  const view = render(<LootListProvider><Capture onValue={value => { api = value }} /></LootListProvider>)
  await tick(10)
  return view
}

function heldSave() {
  let release!: () => void
  state.answers.push(new Promise(resolve => { release = () => resolve({ error: null }) }))
  return () => release()
}

beforeEach(() => {
  vi.useFakeTimers()
  window.history.replaceState(null, '', '?phase=1')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  hoisted.showNotification.mockClear()
  Object.assign(state, { lists: { 1: list(1, 'one'), 2: list(2, 'two') }, errors: {}, upserts: [], saves: [], answers: [] })
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    String(url).startsWith('/api/loot-list/bootstrap')
      ? { ok: false, status: 500, json: async () => ({}) }
      : { ok: true, json: async () => ({}) }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('LootListContext automatic saving', () => {
  it('saves an edit made while the previous save is still running', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(2500)
    act(() => api.handleItemSelect(48, 1, 'second'))
    await tick(2500)
    release()
    await tick(5000)
    expect(itemsOf(state.saves.at(-1)!.items)).toEqual({ '50-1': 'one', '49-1': 'first', '48-1': 'second' })
    expect(api.hasChanges).toBe(false)
  })

  it('saves an edit made right after a save finished', async () => {
    await mount()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(1100)
    expect(state.saves).toHaveLength(1)
    act(() => api.handleItemSelect(48, 1, 'second'))
    await tick(5000)
    expect(itemsOf(state.saves.at(-1)!.items)).toHaveProperty('48-1', 'second')
  })

  it('saves an edit undone while it was being saved', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(1100)
    act(() => api.handleItemSelect(49, 1, ''))
    release()
    await tick(5000)
    expect(itemsOf(state.saves.at(-1)!.items)).toEqual({ '50-1': 'one' })
  })

  it('tries again after a failed save, and says so only when it keeps failing', async () => {
    await mount()
    state.answers.push({ error: { message: 'offline' } })
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(8000)
    expect(state.saves).toHaveLength(2)
    expect(hoisted.showNotification).not.toHaveBeenCalled()
    expect(api.hasChanges).toBe(false)

    for (let i = 0; i < 3; i++) state.answers.push({ error: { message: 'offline' } })
    act(() => api.handleItemSelect(48, 1, 'second'))
    await tick(12000)
    expect(hoisted.showNotification.mock.calls).toEqual([['error', 'offline']])
    expect(api.hasChanges).toBe(true)
  })

  it('saves a waiting edit into its own phase when the raider switches phase', async () => {
    await mount()
    act(() => api.handleItemSelect(49, 1, 'first'))
    act(() => api.setSelectedPhase(2))
    await tick(5000)
    expect(state.saves).toHaveLength(1)
    expect(state.saves[0].submission).toBe('sub-1')
    expect(itemsOf(state.saves[0].items)).toEqual({ '50-1': 'one', '49-1': 'first' })
    expect(api.rankings).toEqual({ '50-1': 'two' })
    expect(state.upserts.map(u => u.phase)).toEqual([1])

    act(() => api.setSelectedPhase(1))
    await tick(10)
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
  })

  it('shows the new phase even when the old one is still saving', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(1100)
    act(() => api.setSelectedPhase(2))
    await tick(10)
    expect(api.rankings).toEqual({ '50-1': 'two' })
    release()
    await tick(5000)
    expect(api.rankings).toEqual({ '50-1': 'two' })
    expect(api.hasChanges).toBe(false)
    expect(state.upserts.map(u => u.phase)).toEqual([1])
  })

  it('still shows an edit when the raider comes back before it has saved', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    act(() => api.setSelectedPhase(2))
    await tick(50)
    act(() => api.setSelectedPhase(1))
    await tick(50)
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
    release()
    // A short tick first: one long one would hold back the save this guards against.
    await tick(20)
    await tick(8000)
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
    expect(itemsOf(state.saves.at(-1)!.items)).toEqual({ '50-1': 'one', '49-1': 'first' })
    expect(api.hasChanges).toBe(false)
  })

  it('keeps trying when the raider comes back while a failed save waits', async () => {
    await mount()
    state.answers.push({ error: { message: 'offline' } })
    act(() => api.handleItemSelect(49, 1, 'first'))
    act(() => api.setSelectedPhase(2))
    await tick(50)
    act(() => api.setSelectedPhase(1))
    await tick(50)
    await tick(12000)
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
    expect(itemsOf(state.saves.at(-1)!.items)).toEqual({ '50-1': 'one', '49-1': 'first' })
    expect(state.saves.length).toBeGreaterThan(1)
    expect(api.hasChanges).toBe(false)
  })

  it('gives back an edit that never saved, and tries it again', async () => {
    await mount()
    for (let i = 0; i < 3; i++) state.answers.push({ error: { message: 'offline' } })
    act(() => api.handleItemSelect(49, 1, 'first'))
    act(() => api.setSelectedPhase(2))
    await tick(12000)
    expect(hoisted.showNotification.mock.calls).toEqual([['error', 'offline']])
    act(() => api.setSelectedPhase(1))
    await tick(50)
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
    await tick(5000)
    expect(state.saves).toHaveLength(4)
    expect(api.hasChanges).toBe(false)
  })

  it('says at once when the database refuses a save, instead of trying again', async () => {
    await mount()
    state.answers.push({ error: { message: 'Rank 49 is locked to Ashkandi', code: '23514' } })
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(1100)
    expect(hoisted.showNotification.mock.calls).toEqual([['error', 'Rank 49 is locked to Ashkandi']])
    await tick(12000)
    expect(state.saves).toHaveLength(1)
  })

  it('ignores edits to the old phase while the new one is loading', async () => {
    delete state.lists[2]
    await mount()
    act(() => api.setSelectedPhase(2))
    await tick(10)
    act(() => api.handleItemSelect(49, 1, 'stray'))
    await tick(5000)
    expect(api.rankings).not.toHaveProperty('49-1')
    expect(state.saves).toHaveLength(0)
  })

  it('saves a waiting edit when the raider leaves the page', async () => {
    const view = await mount()
    act(() => api.handleItemSelect(49, 1, 'first'))
    view.unmount()
    await tick(10)
    expect(itemsOf(state.saves[0].items)).toHaveProperty('49-1', 'first')
  })

  it('asks before the tab closes only while something is unsaved', async () => {
    await mount()
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(leave()).toBe(false)
    act(() => api.handleItemSelect(49, 1, 'first'))
    expect(leave()).toBe(true)
    await tick(5000)
    expect(leave()).toBe(false)
  })

  it('shows a reopened list as a draft as soon as the edit saves', async () => {
    state.lists[1] = list(1, 'one', 'approved')
    await mount()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(5000)
    expect(api.submission?.status).toBe('draft')
    expect(api.originalStatus).toBe('draft')
  })
})

describe('LootListContext submitting', () => {
  it('waits for a running automatic save, so the older list cannot land last', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    await tick(1100)
    act(() => api.handleItemSelect(48, 1, 'second'))
    let done = false
    act(() => { void api.saveSubmission(true).then(() => { done = true }) })
    await tick(50)
    expect(done).toBe(false)
    release()
    await tick(5000)
    expect(done).toBe(true)
    expect(itemsOf(state.saves.at(-1)!.items)).toEqual({ '50-1': 'one', '49-1': 'first', '48-1': 'second' })
    expect(api.submission?.status).toBe('pending')
  })

  it('leaves a submitted list submitted when the raider switches phase meanwhile', async () => {
    await mount()
    const release = heldSave()
    act(() => api.handleItemSelect(49, 1, 'first'))
    let result: unknown
    act(() => { void api.saveSubmission(true).then(value => { result = value }) })
    await tick(50)
    act(() => api.setSelectedPhase(2))
    await tick(50)
    release()
    await tick(20)
    await tick(8000)
    expect(result).toEqual({ ok: true })
    expect(state.upserts).toHaveLength(1)
    act(() => api.setSelectedPhase(1))
    await tick(50)
    expect(api.submission?.status).toBe('pending')
    expect(api.rankings).toEqual({ '50-1': 'one', '49-1': 'first' })
  })

  it('refuses to save over a list that did not load', async () => {
    delete state.lists[1]
    state.errors[1] = new Error('boom')
    await mount()
    expect(api.loadFailed).toBe(true)
    let result: unknown
    await act(async () => { result = await api.saveSubmission(true) })
    expect(result).toEqual({ ok: false, message: LIST_LOAD_ERROR })
    expect(state.upserts).toHaveLength(0)
    expect(hoisted.showNotification).toHaveBeenCalledWith('error', LIST_LOAD_ERROR)
  })
})
