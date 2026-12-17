import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { notifySubmissionChanged, usePendingSubmissionCount } from '../usePendingSubmissionCount'

// The sidebar and Overview both show this count, so they must share a request.

let count = 3
let ok = true
beforeEach(() => {
  count = 3
  ok = true
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => ({ count }) })))
})
afterEach(() => vi.unstubAllGlobals())

const useBoth = (guildId: string | null, allowed = true) => [
  usePendingSubmissionCount(guildId, allowed).count,
  usePendingSubmissionCount(guildId, allowed).count,
]

describe('usePendingSubmissionCount', () => {
  it('asks once for both places, and once more after a list changes', async () => {
    const { result } = renderHook(() => useBoth('guild-a'))
    await waitFor(() => expect(result.current).toEqual([3, 3]))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('/api/loot-submissions/pending-count?guild_id=guild-a')

    count = 2
    act(() => notifySubmissionChanged())
    await waitFor(() => expect(result.current).toEqual([2, 2]))
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('keeps the last count when a later read fails', async () => {
    const { result } = renderHook(() => useBoth('guild-b'))
    await waitFor(() => expect(result.current).toEqual([3, 3]))
    ok = false
    await act(async () => {
      notifySubmissionChanged()
      await Promise.resolve()
    })
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    expect(result.current).toEqual([3, 3])
  })

  it('asks nothing for someone who cannot review lists', () => {
    const { result } = renderHook(() => useBoth('guild-c', false))
    expect(result.current).toEqual([0, 0])
    expect(fetch).not.toHaveBeenCalled()
  })
})
