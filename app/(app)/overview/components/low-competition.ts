import { itemIdentityKey } from '@/domain/loot/item-identity'

const MAX_SHOWN = 3
const MAX_COMPETITORS = 1

export interface RankedListItem {
  id: string
  name: string
  wowhead_id: number | null
  kind?: string | null
  boss_name: string
  is_loot_council?: boolean | null
}

export interface LowCompetitionItem {
  item_id: string
  item_name: string
  wowhead_id: number | null
  boss_name: string
  competitors: number
}

/**
 * The "Low competition on your list" items: the ones the raider can still win
 * that at most one other raider ranked, fewest others first.
 *
 * Items the raider already received are left out by the same identity key the
 * Priorities list uses, so an item they won never shows as still open. Loot
 * council items do not compete, and items already shown under Priorities
 * (`shownItemIds`) are not repeated. An item missing from `competition` is left
 * out too: its rankings are hidden or could not be read, so "No competition"
 * would be a guess.
 */
export function pickLowCompetitionItems(
  items: readonly RankedListItem[],
  options: {
    shownItemIds: ReadonlySet<string>
    receivedIdentityKeys: ReadonlySet<string>
    competition: Readonly<Record<string, { totalWanting: number } | undefined>>
  },
): LowCompetitionItem[] {
  const picked: LowCompetitionItem[] = []
  for (const item of items) {
    if (options.shownItemIds.has(item.id)) continue
    if (item.is_loot_council) continue
    const identity = itemIdentityKey(item)
    if (identity != null && options.receivedIdentityKeys.has(identity)) continue
    const competitors = options.competition[item.id]?.totalWanting
    if (competitors === undefined || competitors > MAX_COMPETITORS) continue
    picked.push({
      item_id: item.id,
      item_name: item.name,
      wowhead_id: item.wowhead_id,
      boss_name: item.boss_name,
      competitors,
    })
  }
  return picked
    .sort((a, b) => a.competitors - b.competitors || a.item_name.localeCompare(b.item_name))
    .slice(0, MAX_SHOWN)
}
