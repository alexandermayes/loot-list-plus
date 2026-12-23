import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useGuildMembers } from '../use-api'

afterEach(() => { vi.unstubAllGlobals() })

it("never shows the browser's copy of the member list, which can be from before the officer's last change", async () => {
  const fetchMock = vi.fn(async () => Response.json({ members: [] }))
  vi.stubGlobal('fetch', fetchMock)
  const { result } = renderHook(() => useGuildMembers('guild-1', { includeStats: true }))
  await waitFor(() => expect(result.current.data).toEqual({ members: [] }))
  expect(fetchMock).toHaveBeenCalledWith('/api/guild-members?guild_id=guild-1&include_stats=true', { cache: 'no-cache' })
})
