import type { ItemRanking } from '@/domain/loot/item-competition'

/** One raider's rank for one item, with what Overview shows about them. */
export interface ListRanking extends ItemRanking {
  name: string
  class_color: string
}

type One<T> = T | T[] | null
interface RankingsAnswer {
  rankings?: { rank: number; submission_id: string; loot_item_id: string }[]
  submissions?: { id: string; character_id: string }[]
  characters?: { id: string; name: string; class: One<{ color_hex: string | null }> }[]
}

/**
 * Every raider's rank for the given items, the viewer's included. Raiders
 * cannot read each other's lists from the database, so this asks the route the
 * Master Sheet uses. It leaves out raiders who left the guild, and items whose
 * rankings are still hidden from the viewer: those are simply missing here.
 *
 * Empty when the read fails. No row for an item means "not known", never
 * "nobody else ranked it": an item the viewer may see always has their own row.
 */
export async function fetchListRankings(guildId: string, itemIds: string[]): Promise<ListRanking[]> {
  try {
    const res = await fetch('/api/master-sheet/visibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guild_id: guildId, item_ids: itemIds }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const { rankings = [], submissions = [], characters = [] }: RankingsAnswer = await res.json()

    const characterIdByList = new Map(submissions.map(list => [list.id, list.character_id]))
    const characterById = new Map(characters.map(character => [character.id, character]))
    return rankings.flatMap(({ rank, submission_id, loot_item_id }) => {
      const character = characterById.get(characterIdByList.get(submission_id) ?? '')
      if (!character) return []
      const wowClass = Array.isArray(character.class) ? character.class[0] : character.class
      return [{ loot_item_id, rank, character_id: character.id, name: character.name, class_color: wowClass?.color_hex || '#ffffff' }]
    })
  } catch (error) {
    // Not critical: the list still shows, without anyone's position on it.
    console.error('Overview: could not read rankings:', error)
    return []
  }
}
