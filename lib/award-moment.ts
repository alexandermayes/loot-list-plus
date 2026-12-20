import { parseDay } from '@/utils/date'

/** How long after raid night a new award is still worth a fanfare. */
const FRESH_DAYS = 7
/** Awards remembered on this device. Anything older is past FRESH_DAYS anyway. */
const REMEMBERED = 50
const DAY_MS = 24 * 60 * 60 * 1000

const SEEN_KEY = 'lootlist_awards_seen'

interface AwardLike {
  id: string
  awarded_date: string
}

function readSeen(storage: Pick<Storage, 'getItem'>): string[] {
  const parsed: unknown = JSON.parse(storage.getItem(SEEN_KEY) ?? '[]')
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
}

/**
 * The awards to celebrate: recent, and not yet celebrated on this device.
 * Nothing when storage cannot be read, so the dialog never comes back on every
 * visit for someone whose browser will not remember closing it.
 */
export function awardsToCelebrate<T extends AwardLike>(
  awards: readonly T[],
  storage: Pick<Storage, 'getItem'> | null,
  now: Date = new Date()
): T[] {
  if (!storage || awards.length === 0) return []
  try {
    const seen = new Set(readSeen(storage))
    return awards.filter((award) => {
      const age = now.getTime() - parseDay(award.awarded_date).getTime()
      return !seen.has(award.id) && age < FRESH_DAYS * DAY_MS
    })
  } catch {
    return []
  }
}

/** Remembers the awards as celebrated. False when the browser refused to. */
export function rememberCelebrated(
  ids: readonly string[],
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
): boolean {
  if (!storage) return false
  try {
    let seen: string[] = []
    try {
      seen = readSeen(storage)
    } catch {
      // Unreadable value: start over with a clean list.
    }
    storage.setItem(SEEN_KEY, JSON.stringify([...new Set([...ids, ...seen])].slice(0, REMEMBERED)))
    return true
  } catch {
    return false
  }
}
