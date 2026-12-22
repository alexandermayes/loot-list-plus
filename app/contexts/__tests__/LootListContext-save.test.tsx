import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'

import { LootListProvider, useLootList, type SaveSubmissionOptions } from '@/app/contexts/LootListContext'

// What the need picker needs from the context (04-11): the slot map, and a save
// that writes rankings it is handed. The editor's own save must stay as it was
// (T-04-11-03), so both paths are pinned here.
const hoisted = vi.hoisted(() => {
  const rpc = vi.fn(async () => ({ error: null }))
  const chain = (result: unknown) => {
    const link: Record<string, unknown> = {}
    for (const method of ['select', 'eq', 'upsert', 'in', 'order']) link[method] = () => link
    link.single = () => Promise.resolve(result)
    link.maybeSingle = () => Promise.resolve(result)
    return link
  }
  // One client for every render: a fresh one would re-run the effects that depend on it.
  const supabase = {
    rpc,
    from: (table: string) => {
      if (table === 'character_guild_memberships') return chain({ data: { id: 'm-1', is_active: true }, error: null })
      if (table === 'loot_submissions') {
        return chain({ data: { id: 'sub-1', status: 'draft', submitted_at: null, review_notes: hoisted.note.current }, error: null })
      }
      return chain({ data: null, error: null })
    },
  }
  return {
    rpc,
    supabase,
    showNotification: vi.fn(),
    swrMutate: vi.fn(),
    needTierSlots: { current: null as Record<string, number> | null },
    // One array per test: the context syncs on every new identity.
    items: { current: [] as unknown[] },
    bootstrapBody: { current: {} as Record<string, unknown> },
    submissionFailed: { current: false },
    awards: { current: [] as unknown[] },
    note: { current: null as string | null },
  }
})

vi.mock('next/navigation', () => {
  const router = { replace: vi.fn() }
  const params = new URLSearchParams()
  return { useRouter: () => router, useSearchParams: () => params }
})
vi.mock('swr', () => ({ mutate: hoisted.swrMutate }))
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
vi.mock('@/app/contexts/NotificationContext', () => ({
  useNotification: () => ({ showNotification: hoisted.showNotification }),
}))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/app/hooks/usePendingSubmissionCount', () => ({ notifySubmissionChanged: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/app/hooks/use-api', () => {
  // Stable references: the context syncs state from these on every new identity.
  const tiers = { data: { tiers: [{ id: 'tier-1', name: 'Test raid', phase: 1, is_guild_active: true }], current_phase: 1, phase_groups: null }, isLoading: false }
  const submission = {
    data: {
      submission: { id: 'sub-1', status: 'draft', submitted_at: null },
      rankings: { '50-1': 'item-from-state' },
      removedItems: [],
      locks: [],
    },
    isLoading: false,
    mutate: vi.fn(),
  }
  // A read that failed before any list came back (04-20 loadFailed).
  const failedSubmission = { data: undefined, error: new Error('boom'), isLoading: false, mutate: vi.fn() }
  const statuses = { data: { phaseStatuses: {} } }
  const gear = { data: { items: [], get awarded_items() { return hoisted.awards.current } }, isLoading: false, mutate: vi.fn() }
  return {
    useRaidTiers: () => tiers,
    usePhaseSubmission: () => (hoisted.submissionFailed.current ? failedSubmission : submission),
    usePhaseSubmissionStatuses: () => statuses,
    useCharacterGear: () => gear,
    usePhaseLootItems: () => ({
      data: { items: hoisted.items.current, need_tier_slots: hoisted.needTierSlots.current },
      isLoading: false,
    }),
    invalidatePhaseSubmissionStatuses: vi.fn(),
    invalidateCharacterGear: vi.fn(),
  }
})

type Api = ReturnType<typeof useLootList>

function Capture({ onValue }: { onValue: (api: Api) => void }) {
  onValue(useLootList())
  return null
}

async function mountProvider() {
  let api!: Api
  render(
    <LootListProvider>
      <Capture onValue={(value) => { api = value }} />
    </LootListProvider>,
  )
  // Bootstrap resolves, then the submission sync effect fills the state.
  await waitFor(() => expect(api.isLoading).toBe(false))
  await waitFor(() => expect(api.rankings).toEqual({ '50-1': 'item-from-state' }))
  return () => api
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  hoisted.needTierSlots.current = null
  hoisted.items.current = []
  hoisted.submissionFailed.current = false
  hoisted.awards.current = []
  hoisted.note.current = null
  hoisted.bootstrapBody.current = {
    tiers: [],
    current_phase: 1,
    phase_groups: null,
    selected_phase: 1,
    selected_phases: [1],
    items: [],
    submission: null,
    rankings: {},
    removedItems: [],
  }
  fetchMock.mockImplementation(async (url: string) => {
    if (String(url).startsWith('/api/loot-list/bootstrap')) {
      return { ok: true, json: async () => hoisted.bootstrapBody.current }
    }
    return { ok: true, json: async () => ({}) }
  })
  vi.stubGlobal('fetch', fetchMock)
})

describe('LootListContext need picker support (D-12, D-27)', () => {
  it('exposes needTierSlots from the phase items and null without a map', async () => {
    const getApi = await mountProvider()
    expect(getApi().needTierSlots).toBeNull()

    hoisted.needTierSlots.current = { 'tier-1': 1 }
    const second = await mountProvider()
    expect(second().needTierSlots).toEqual({ 'tier-1': 1 })
  })

  it('seeds the items cache with the bootstrap slot map, null when it is absent', async () => {
    hoisted.bootstrapBody.current = { ...hoisted.bootstrapBody.current, need_tier_slots: { 'tier-1': 1 } }
    await mountProvider()
    const seeded = hoisted.swrMutate.mock.calls.find(([key]) => String(key).startsWith('/api/loot-items'))
    expect(seeded?.[1]).toEqual({ items: [], need_tier_slots: { 'tier-1': 1 } })

    hoisted.swrMutate.mockClear()
    delete hoisted.bootstrapBody.current.need_tier_slots
    await mountProvider()
    const plain = hoisted.swrMutate.mock.calls.find(([key]) => String(key).startsWith('/api/loot-items'))
    expect(plain?.[1]).toEqual({ items: [], need_tier_slots: null })
  })

  it('saves and submits the rankings it is handed, not the editor state, and keeps them as the state', async () => {
    const getApi = await mountProvider()
    const handed = { '50-1': 'need-a', '50-2': 'need-b' }

    await act(async () => {
      await getApi().saveSubmission(true, { rankings: handed })
    })

    expect(hoisted.rpc).toHaveBeenCalledWith('save_submission_items', {
      p_submission_id: 'sub-1',
      p_items: [
        { loot_item_id: 'need-a', rank: 50, slot: 1 },
        { loot_item_id: 'need-b', rank: 50, slot: 2 },
      ],
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/loot-submissions/submit',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(getApi().rankings).toEqual(handed)
    expect(getApi().initialRankings).toEqual(handed)
    expect(hoisted.showNotification).toHaveBeenCalledWith('success', 'Loot List submitted. Officers will review it.')
  })

  it('sends the trimmed note with a submit, and none when it is blank or left out', async () => {
    const getApi = await mountProvider()
    for (const options of [{ note: '  New staff first.  ' }, { note: '   ' }, undefined]) {
      await act(async () => { await getApi().saveSubmission(true, options) })
    }
    const bodies = fetchMock.mock.calls
      .filter(([url]) => url === '/api/loot-submissions/submit')
      .map(([, init]) => JSON.parse(init.body))
    expect(bodies).toEqual([
      { submission_id: 'sub-1', submission_note: 'New staff first.' },
      { submission_id: 'sub-1' },
      { submission_id: 'sub-1' },
    ])
  })

  it('uses a custom success message when one is given', async () => {
    const getApi = await mountProvider()
    const options: SaveSubmissionOptions = { rankings: { '50-1': 'need-a' }, successMessage: 'Saved. Officers will review your 5.' }

    await act(async () => {
      await getApi().saveSubmission(true, options)
    })

    expect(hoisted.showNotification).toHaveBeenCalledWith('success', 'Saved. Officers will review your 5.')
  })

  it('without options saves the editor state and shows today\'s messages (T-04-11-03)', async () => {
    const getApi = await mountProvider()

    await act(async () => {
      await getApi().saveSubmission(false)
    })
    expect(hoisted.rpc).toHaveBeenLastCalledWith('save_submission_items', {
      p_submission_id: 'sub-1',
      p_items: [{ loot_item_id: 'item-from-state', rank: 50, slot: 1 }],
    })
    expect(hoisted.showNotification).toHaveBeenLastCalledWith('success', 'Draft saved. Pick up where you left off anytime.')
    expect(fetchMock).not.toHaveBeenCalledWith('/api/loot-submissions/submit', expect.anything())

    await act(async () => {
      await getApi().saveSubmission(true)
    })
    expect(hoisted.showNotification).toHaveBeenLastCalledWith('success', 'Loot List submitted. Officers will review it.')
    expect(getApi().rankings).toEqual({ '50-1': 'item-from-state' })
  })
})

// 04-20: the picker needs to know why a save failed and to save without the
// editor's toasts, while the editor (which ignores the return value) must see
// exactly what it saw before.
describe('LootListContext save result (D-27, D-07, D-10)', () => {
  const refuseSubmit = (status: number, body: unknown | null) => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).startsWith('/api/loot-list/bootstrap')) {
        return { ok: true, json: async () => hoisted.bootstrapBody.current }
      }
      if (String(url) === '/api/loot-submissions/submit') {
        return {
          ok: false,
          status,
          json: async () => {
            if (body === null) throw new SyntaxError('Unexpected token')
            return body
          },
        }
      }
      return { ok: true, json: async () => ({}) }
    })
  }

  it('resolves { ok: true } after a save and submit', async () => {
    const getApi = await mountProvider()
    let result: unknown
    await act(async () => {
      result = await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(result).toEqual({ ok: true })
  })

  it('quietSuccess keeps the failure message', async () => {
    const getApi = await mountProvider()
    await act(async () => {
      await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quietSuccess: true })
    })
    expect(hoisted.showNotification).not.toHaveBeenCalled()

    refuseSubmit(422, { error: 'Bracket full' })
    await act(async () => {
      await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quietSuccess: true })
    })
    expect(hoisted.showNotification).toHaveBeenCalledWith('error', 'Bracket full')
  })

  it('quiet shows no notification on success', async () => {
    const getApi = await mountProvider()
    await act(async () => {
      await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(hoisted.showNotification).not.toHaveBeenCalled()
  })

  it('resolves the 422 code and body of a budget refusal, and stays quiet when asked', async () => {
    const body = { error: "That's four big picks. Swap a weapon or trinket for armour.", code: 'NEED_BUDGET_EXCEEDED', used: 14, limit: 10 }
    refuseSubmit(422, body)
    const getApi = await mountProvider()
    let result: unknown
    await act(async () => {
      result = await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(result).toEqual({ ok: false, code: 'NEED_BUDGET_EXCEEDED', message: body.error, details: body })
    expect(hoisted.showNotification).not.toHaveBeenCalled()
  })

  it('shows the existing error notification for a refusal when not quiet', async () => {
    refuseSubmit(422, { error: 'Nope', code: 'NEED_BUDGET_EXCEEDED' })
    const getApi = await mountProvider()
    let result: { ok: boolean } | undefined
    await act(async () => {
      result = await getApi().saveSubmission(true)
    })
    expect(result?.ok).toBe(false)
    expect(hoisted.showNotification).toHaveBeenLastCalledWith('error', 'Nope')
  })

  it('shows a refused list as the draft it was stored as, with what was saved in it', async () => {
    refuseSubmit(422, { error: 'Nope', code: 'NEED_BUDGET_EXCEEDED' })
    const getApi = await mountProvider()
    hoisted.swrMutate.mockClear()
    await act(async () => {
      await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(hoisted.swrMutate.mock.calls.map(([, saved]) => saved).filter(Boolean)).toEqual([
      expect.objectContaining({ submission: expect.objectContaining({ status: 'draft' }), rankings: { '50-1': 'need-a' } }),
    ])
    expect(getApi().rankings).toEqual({ '50-1': 'need-a' })
  })

  it('drops the officer note once the list is submitted, and keeps it when the submit is refused', async () => {
    hoisted.note.current = 'Add the items you want and submit it again.'
    const savedNote = () => hoisted.swrMutate.mock.calls.map(([, saved]) => saved?.submission).filter(Boolean).at(-1)
    const getApi = await mountProvider()
    await act(async () => { await getApi().saveSubmission(true, { quiet: true }) })
    expect(savedNote()).toEqual(expect.objectContaining({ status: 'pending', review_notes: null }))

    refuseSubmit(422, { error: 'Nope', code: 'NEED_BUDGET_EXCEEDED' })
    await act(async () => { await getApi().saveSubmission(true, { quiet: true }) })
    expect(savedNote()).toEqual(expect.objectContaining({ status: 'draft', review_notes: hoisted.note.current }))
  })

  it('gives no code and the fallback message when the refusal body is not JSON', async () => {
    refuseSubmit(502, null)
    const getApi = await mountProvider()
    let result: unknown
    await act(async () => {
      result = await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(result).toEqual({ ok: false, message: "Couldn't submit list" })
  })

  it('resolves a failed items save without a code', async () => {
    hoisted.rpc.mockResolvedValueOnce({ error: { message: 'boom' } } as never)
    const getApi = await mountProvider()
    let result: unknown
    await act(async () => {
      result = await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(result).toEqual({ ok: false, message: 'boom' })
  })

  it('exposes reopenForEdit in the actions context', async () => {
    const getApi = await mountProvider()
    expect(typeof getApi().reopenForEdit).toBe('function')
  })

  it('reports loadFailed when the list read failed and no list came back', async () => {
    const getApi = await mountProvider()
    expect(getApi().loadFailed).toBe(false)

    hoisted.submissionFailed.current = true
    let api!: Api
    render(
      <LootListProvider>
        <Capture onValue={(value) => { api = value }} />
      </LootListProvider>,
    )
    await waitFor(() => expect(api.isLoading).toBe(false))
    expect(api.loadFailed).toBe(true)
  })
})

describe('LootListContext draft save state (LL-02)', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { vi.useRealTimers() })

  it('says nothing until the first edit, then saving, then saved with a time', async () => {
    const getApi = await mountProvider()
    expect(getApi().draftSave).toBeNull()

    vi.useFakeTimers()
    let finish!: (value: { error: null }) => void
    hoisted.rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve }) as never)
    act(() => { getApi().handleItemSelect(49, 1, 'ring') })
    expect(getApi()).toMatchObject({ draftSave: null, hasChanges: true })

    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(getApi().draftSave).toEqual({ state: 'saving' })

    await act(async () => { finish({ error: null }); await vi.advanceTimersByTimeAsync(0) })
    expect(getApi().draftSave).toEqual({ state: 'saved', at: expect.any(Date) })
    expect(getApi().hasChanges).toBe(false)
  })

  it('says it failed when the database refuses the save, and a retry can still save it', async () => {
    const getApi = await mountProvider()
    vi.useFakeTimers()
    hoisted.rpc.mockResolvedValueOnce({ error: { code: '23514', message: 'locked' } } as never)
    act(() => { getApi().handleItemSelect(49, 1, 'ring') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(getApi()).toMatchObject({ draftSave: { state: 'failed' }, hasChanges: true })

    await act(async () => { getApi().retryDraftSave(); await vi.advanceTimersByTimeAsync(0) })
    expect(getApi()).toMatchObject({ draftSave: { state: 'saved' }, hasChanges: false })
  })

  it('never calls a failed connection saved: it stays on saving through the retries, then says it failed', async () => {
    const getApi = await mountProvider()
    vi.useFakeTimers()
    for (let i = 0; i < 3; i++) hoisted.rpc.mockResolvedValueOnce({ error: { code: '', message: 'offline' } } as never)
    act(() => { getApi().handleItemSelect(49, 1, 'ring') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1000 + 1500) })
    expect(getApi().draftSave).toEqual({ state: 'saving' })
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(getApi().draftSave).toEqual({ state: 'failed' })
  })

  it('says saving again when a save that waited behind a failed one starts', async () => {
    const getApi = await mountProvider()
    vi.useFakeTimers()
    for (let i = 0; i < 3; i++) hoisted.rpc.mockResolvedValueOnce({ error: { code: '', message: 'offline' } } as never)
    act(() => { getApi().handleItemSelect(49, 1, 'ring') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1100) })
    // A newer edit queues its own save while the first is still retrying.
    act(() => { getApi().handleItemSelect(48, 1, 'cloak') })
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(hoisted.rpc).toHaveBeenCalledTimes(2)

    let finish!: (value: { error: null }) => void
    hoisted.rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve }) as never)
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(hoisted.rpc).toHaveBeenCalledTimes(4)
    expect(getApi().draftSave).toEqual({ state: 'saving' })

    await act(async () => { finish({ error: null }); await vi.advanceTimersByTimeAsync(0) })
    expect(getApi()).toMatchObject({ draftSave: { state: 'saved' }, hasChanges: false })
  })

  it('clears after a submit, which has its own status', async () => {
    const getApi = await mountProvider()
    act(() => { getApi().handleItemSelect(49, 1, 'ring') })
    await act(async () => { await getApi().saveSubmission(true) })
    expect(getApi()).toMatchObject({ draftSave: null, originalStatus: 'pending' })
  })
})

describe('LootListContext pasted BiS list', () => {
  beforeEach(() => {
    hoisted.items.current = ['blade', 'ring'].map((id, index) => ({
      id, name: id, wowhead_id: 1001 + index, item_type: id, item_slot: id, allocation_cost: 1,
    }))
  })

  it('previews the ranks without touching the list', async () => {
    const getApi = await mountProvider()

    const preview = getApi().previewBisList(['ring', 'blade', 'not-in-these-raids'])

    expect(preview.rankings).toEqual({ '50-1': 'ring', '50-2': 'blade' })
    expect(preview.importedCount).toBe(2)
    expect(getApi().rankings).toEqual({ '50-1': 'item-from-state' })
    expect(getApi().hasChanges).toBe(false)
  })

  it('applies the ranks as an unsaved change that the next save sends', async () => {
    const getApi = await mountProvider()

    act(() => { getApi().applyBisList({ '50-1': 'ring', '50-2': 'blade' }) })
    expect(getApi().rankings).toEqual({ '50-1': 'ring', '50-2': 'blade' })
    expect(getApi().hasChanges).toBe(true)
    expect(hoisted.rpc).not.toHaveBeenCalled()

    await act(async () => {
      await getApi().saveSubmission(false)
    })
    expect(hoisted.rpc).toHaveBeenCalledWith('save_submission_items', {
      p_submission_id: 'sub-1',
      p_items: [
        { loot_item_id: 'ring', rank: 50, slot: 1 },
        { loot_item_id: 'blade', rank: 50, slot: 2 },
      ],
    })
  })

  it('leaves a list that did not load alone', async () => {
    hoisted.submissionFailed.current = true
    let api!: Api
    render(
      <LootListProvider>
        <Capture onValue={(value) => { api = value }} />
      </LootListProvider>,
    )
    await waitFor(() => expect(api.isLoading).toBe(false))
    expect(api.loadFailed).toBe(true)

    let applied: boolean | undefined
    act(() => { applied = api.applyBisList({ '50-1': 'ring' }) })

    expect(applied).toBe(false)
    expect(api.rankings).toEqual({})
    expect(api.hasChanges).toBe(false)
  })

  it('hands back the sentence the database gives an old tab that still ranks needs', async () => {
    const sentence = 'Your guild now ranks items for this raid. Refresh the page to make your new list.'
    const getApi = await mountProvider()
    hoisted.rpc.mockResolvedValueOnce({ error: { code: '23514', message: sentence } } as never)

    let result: unknown
    await act(async () => {
      result = await getApi().saveSubmission(true, { rankings: { '50-1': 'need-a' }, quiet: true })
    })
    expect(result).toMatchObject({ ok: false, message: sentence })
  })
})

describe('LootListContext won rows', () => {
  const ring = { id: 'item-from-state', name: 'Test Ring', wowhead_id: 100, kind: 'item', boss_name: 'Onyxia', item_slot: 'Finger' }
  const award = (guild_id: string) => ({ wowhead_id: 100, item_name: 'Test Ring', slot: 'Finger', awarded_date: '2026-12-18', guild_id, source: 'loot_history' })

  it('names the row this guild already awarded', async () => {
    hoisted.items.current = [ring]
    hoisted.awards.current = [award('guild-1')]
    const getApi = await mountProvider()
    expect(getApi().wonPositions).toEqual({ '50-1': '2026-12-18' })
  })

  it('ignores the same item won in another guild', async () => {
    hoisted.items.current = [ring]
    hoisted.awards.current = [award('guild-2')]
    const getApi = await mountProvider()
    expect(getApi().wonPositions).toEqual({})
  })
})
