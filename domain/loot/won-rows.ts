import { pickReceivedEntries } from './apply-receive-skip'
import { itemIdentityKey } from './item-identity'
import { positionKey } from './list-row-updates'

type IdentityItem = Parameters<typeof itemIdentityKey>[0]

export interface WonListRow {
  rank: number
  slot: number
  item: IdentityItem
}

export interface ListAward {
  item: IdentityItem
  /** The award date, YYYY-MM-DD. */
  awardedDate: string
}

/**
 * Which rows of one raider's list they have already won, keyed "{rank}-{slot}",
 * with the date of the award.
 *
 * This is the Master Sheet's receive skip seen from the raider's side: one
 * award uses up one row, the best-ranked row of that item, so a raider who
 * ranked a ring twice and won one is still in the running for the other.
 * `awards` must hold this guild's awards to this raider only.
 */
export function pickWonRows(
  rows: readonly WonListRow[],
  awards: readonly ListAward[],
): Record<string, string> {
  const datesByKey = new Map<string, string[]>()
  for (const award of awards) {
    const key = itemIdentityKey(award.item)
    if (key == null) continue
    const dates = datesByKey.get(key)
    if (dates) dates.push(award.awardedDate)
    else datesByKey.set(key, [award.awardedDate])
  }
  if (datesByKey.size === 0) return {}
  for (const dates of datesByKey.values()) dates.sort()

  const entries = rows.flatMap(row => {
    const key = itemIdentityKey(row.item)
    return key == null ? [] : [{ key, rank: row.rank, slot: row.slot }]
  })
  const counts = new Map([...datesByKey].map(([key, dates]) => [key, dates.length]))

  // Best rank first within an item, so the first award goes with the best row.
  const won: Record<string, string> = {}
  for (const entry of pickReceivedEntries(entries, counts)) {
    won[positionKey(entry.rank, entry.slot)] = datesByKey.get(entry.key)!.shift()!
  }
  return won
}
