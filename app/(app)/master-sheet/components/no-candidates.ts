/**
 * What an item with no raiders left to show says. A raider leaves the ranking
 * when they receive the item, so an empty ranking is either an item nobody
 * ranked or one that everyone who ranked it already has.
 */
export function noCandidatesText(receivedCount: number | undefined): string {
  return receivedCount
    ? 'Everyone who ranked this item has already received it'
    : 'No one has ranked this item'
}
