// Overview's "you're #N by list rank" and "Low competition": where the viewer
// stands on each item of their own list. The rankings come from
// /api/master-sheet/visibility, which has already left out raiders who left the
// guild (GH #326) and items whose rankings the viewer may not see yet.

export interface ItemRanking {
  loot_item_id: string
  character_id: string
  rank: number
}

/**
 * Per item: how many other raiders want it, and the viewer's position.
 *
 * Raiders are counted once each, and the viewer's position uses their best
 * (highest) entry, since the scoring engine awards loot off that one: a raider
 * listing the same item twice (main spec and off spec) never counts as a
 * competitor above themselves (GH #58).
 *
 * An item without an entry of the viewer's gets no answer, because nothing is
 * known about it: its rankings are hidden, or could not be read.
 */
export function buildItemCompetition(
  rankings: readonly ItemRanking[],
  viewerCharacterId: string,
): Record<string, { totalWanting: number; userRank: number }> {
  const viewerBest = new Map<string, number>()
  for (const { loot_item_id, character_id, rank } of rankings) {
    if (character_id !== viewerCharacterId) continue
    viewerBest.set(loot_item_id, Math.max(rank, viewerBest.get(loot_item_id) ?? rank))
  }

  const others = new Map([...viewerBest.keys()].map(itemId => [itemId, { wanting: new Set<string>(), above: new Set<string>() }]))
  for (const { loot_item_id, character_id, rank } of rankings) {
    const item = others.get(loot_item_id)
    if (!item || character_id === viewerCharacterId) continue
    item.wanting.add(character_id)
    if (rank > (viewerBest.get(loot_item_id) as number)) item.above.add(character_id)
  }

  return Object.fromEntries(
    [...others].map(([itemId, { wanting, above }]) => [itemId, { totalWanting: wanting.size, userRank: above.size + 1 }]),
  )
}
