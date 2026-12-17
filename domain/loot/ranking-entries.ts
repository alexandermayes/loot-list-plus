// Ranking entries when one raider lists an item more than once (GH #293, #331).
//
// A raider can hold two entries for one item (a non-unique ring twice, a
// token for main spec and off-spec). Views must key entries per entry, not per
// raider, and must compare raiders by their best entry so a raider never ties
// with or contests themselves.

/** A stable React key for one entry: raider, rank and slot. */
export function rankingEntryKey(r: { character_id: string; rank: number; slot?: number | null }): string {
  return `${r.character_id}:${r.rank}:${r.slot ?? 0}`
}

/**
 * The first entry per raider, in the given order. Pass rankings sorted best
 * first to get each raider's best entry; raider order is preserved.
 */
export function bestEntryPerCharacter<T extends { character_id: string }>(rankings: readonly T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const r of rankings) {
    if (seen.has(r.character_id)) continue
    seen.add(r.character_id)
    out.push(r)
  }
  return out
}

/** Two scores this close are a tie. The app never orders tied raiders itself. */
export const TIE_MARGIN = 0.01

/**
 * The entries tied for the lead, or none when nobody shares it. Pass rankings
 * sorted best first. Only eligible raiders count, each by their best entry, so
 * a raider who is not eligible neither makes a tie nor hides one below them.
 * Every view that marks a tie uses this, so they cannot disagree.
 */
export function tiedForLead<T extends { character_id: string; loot_score: number; is_eligible: boolean }>(
  rankings: readonly T[],
): T[] {
  const eligible = bestEntryPerCharacter(rankings.filter(r => r.is_eligible))
  const tied = eligible.filter(r => Math.abs(r.loot_score - eligible[0].loot_score) < TIE_MARGIN)
  return tied.length > 1 ? tied : []
}

/**
 * Who a raider's "Why?" compares this entry with: the best entry of another
 * raider at or above it, or nothing when nobody is. A raider is never compared
 * with their own other entry. An eligible raider is compared only with
 * eligible raiders, the ones they can lose the item or a roll to. Pass
 * rankings sorted best first.
 */
export function comparedWith<T extends { character_id: string; loot_score: number; is_eligible: boolean }>(
  rankings: readonly T[],
  entry: T,
): T | undefined {
  return rankings.find(r =>
    r.character_id !== entry.character_id &&
    r.loot_score > entry.loot_score - TIE_MARGIN &&
    (!entry.is_eligible || r.is_eligible))
}

/**
 * The place of each entry in rankings sorted best first. Equal scores share a
 * place and the next one skips ahead: 1, 1, 3.
 */
export function sharedPlaces(rankings: readonly { loot_score: number }[]): number[] {
  let first = 0
  return rankings.map((r, i) => {
    if (Math.abs(rankings[first].loot_score - r.loot_score) >= TIE_MARGIN) first = i
    return first + 1
  })
}

/**
 * Summary counts for one item: the number of lists (distinct raiders) and the
 * mean of each list's best rank (highest rank number).
 */
export function aggregateListStats(
  players: readonly { character_id: string; item_rank: number }[],
): { total_lists: number; average_rank: number } {
  const bestByCharacter = new Map<string, number>()
  for (const p of players) {
    const best = bestByCharacter.get(p.character_id)
    if (best === undefined || p.item_rank > best) bestByCharacter.set(p.character_id, p.item_rank)
  }
  const total_lists = bestByCharacter.size
  if (total_lists === 0) return { total_lists: 0, average_rank: 0 }
  let sum = 0
  for (const rank of bestByCharacter.values()) sum += rank
  return { total_lists, average_rank: sum / total_lists }
}
