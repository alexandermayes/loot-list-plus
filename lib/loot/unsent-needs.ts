/**
 * Keeps a raider's unsent gear needs picks on this device.
 *
 * The picker writes to the server only when the raider sends the whole five, so
 * until then the picks exist nowhere else. Without this, changing page, guild,
 * character or phase, reloading, or a phone dropping a background tab threw
 * them away.
 *
 * `base` is the saved list the picks were made on top of (null when there was
 * none). The picker brings them back only on that same list, so old picks never
 * cover a newer one that was sent from another device or put back by an officer.
 */
import { NEED_PICK_COUNT } from '@/domain/loot/need-picks'
import { resolveNeedKey } from '@/domain/loot/needs'

export type NeedPositions = ReadonlyArray<string | null>

export interface UnsentNeeds {
  positions: NeedPositions
  base: NeedPositions | null
}

const KEY_PREFIX = 'lootlist_unsent_needs'

/** One list, as the picker opens it. The spec is part of it: a new spec starts from new picks. */
export function unsentNeedsKey(list: {
  guildId: string | null | undefined
  characterId: string
  specId: string | null | undefined
  expansionId: string | null | undefined
  phase: number | null | undefined
}): string {
  return [KEY_PREFIX, list.guildId, list.characterId, list.specId, list.expansionId, list.phase]
    .map((part) => part ?? '')
    .join(':')
}

export function sameNeedPositions(a: NeedPositions | null, b: NeedPositions | null): boolean {
  if (a === null || b === null) return a === b
  return a.length === b.length && a.every((key, index) => key === b[index])
}

/** Five picks with every key still known, or null. A renamed need comes back under its current key. */
function readPositions(value: unknown): NeedPositions | null {
  if (!Array.isArray(value) || value.length !== NEED_PICK_COUNT) return null
  const positions: Array<string | null> = []
  for (const key of value) {
    const current = key === null ? null : resolveNeedKey(key)
    if (key !== null && current === null) return null
    positions.push(current)
  }
  return positions
}

export function readUnsentNeeds(key: string): UnsentNeeds | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    const positions = readPositions(stored?.positions)
    const base = stored?.base === null ? null : readPositions(stored?.base)
    if (positions === null || (base === null && stored.base !== null)) return null
    return { positions, base }
  } catch {
    return null
  }
}

/** False when the browser would not store them, so the caller can warn before they are lost. */
export function keepUnsentNeeds(key: string, picks: UnsentNeeds): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(picks))
    return true
  } catch {
    return false
  }
}

export function forgetUnsentNeeds(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Nothing was stored, so there is nothing to forget.
  }
}
