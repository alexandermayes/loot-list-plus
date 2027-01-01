import { isNeedRow, itemIdentityKey } from '@/domain/loot/item-identity'

export interface CountedListItem {
  id: string
  wowhead_id: number | null
  kind?: string | null
  need_key?: string | null
}

/**
 * "Won X of Y items" on Overview: how much of the raider's own list they have.
 *
 * Only awards for something on the list count, so an item won off the list
 * never adds to X. An award matches by the same identity key the Priorities
 * list uses. A gear need is one pick that is stored once per raid, so it counts
 * once, and as won from its first award.
 */
export function countWonListItems(
  items: readonly CountedListItem[],
  receivedIdentityKeys: ReadonlySet<string>,
): { received: number; total: number } {
  const picks = new Set<string>()
  const won = new Set<string>()
  for (const item of items) {
    const pick = isNeedRow(item) && item.need_key ? `need:${item.need_key}` : item.id
    picks.add(pick)
    const identity = itemIdentityKey(item)
    if (identity != null && receivedIdentityKeys.has(identity)) won.add(pick)
  }
  return { received: won.size, total: picks.size }
}
