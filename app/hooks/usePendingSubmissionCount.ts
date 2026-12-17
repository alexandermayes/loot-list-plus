'use client'

import useSWR, { mutate } from 'swr'

// Custom event name for cross-component invalidation
export const SUBMISSION_CHANGED_EVENT = 'lootlist:submission-changed'

const PENDING_COUNT_URL = '/api/loot-submissions/pending-count'

/**
 * Dispatch this event after any action that changes submission state
 * (submit, approve, reject, needs_revision) to immediately update the sidebar badge.
 */
export function notifySubmissionChanged() {
  window.dispatchEvent(new Event(SUBMISSION_CHANGED_EVENT))
  void mutate(key => typeof key === 'string' && key.startsWith(PENDING_COUNT_URL))
}

async function fetchCount(url: string): Promise<number> {
  const res = await fetch(url)
  const data = res.ok ? await res.json() : null
  if (typeof data?.count !== 'number') throw new Error('pending count read failed')
  return data.count
}

/**
 * Tracks the pending-submissions count for the sidebar badge and Overview,
 * which share one request.
 *
 * Backed by /api/loot-submissions/pending-count which is cached per guild
 * with tag invalidation on writes. Polls every 60s and on window focus as a
 * backstop for cross-officer updates; the server's tag invalidation makes those
 * polls effectively free at the database layer (in-memory cache hit).
 *
 * A failed read keeps the last count: the badge is a nice-to-have, not load-bearing.
 */
export function usePendingSubmissionCount(guildId: string | null, canManageLoot: boolean) {
  const key = guildId && canManageLoot ? `${PENDING_COUNT_URL}?guild_id=${encodeURIComponent(guildId)}` : null
  const { data, mutate: refresh } = useSWR(key, fetchCount, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  })
  return { count: data ?? 0, refresh }
}
