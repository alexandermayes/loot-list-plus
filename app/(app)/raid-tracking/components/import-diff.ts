import { assignAwardCopies, isValidAwardCopy } from '@/domain/loot/award-copies'
import { findByWowheadId, wowheadIdCandidates } from '@/domain/loot/faction-item-aliases'
import type { LootItem, RaidLootEntry } from './types'

/**
 * Editing a raid's import compares the text with what is saved and touches
 * only what changed. Deleting everything and saving it again lost whatever the
 * text cannot hold: need awards, reassign notes, rank locks, and the no-show,
 * standby, excused and late marks.
 */

/** A saved award as a Gargul line, or null when the format cannot hold it (a need award has no item id). */
function lootLine(entry: RaidLootEntry, raidDate: string): string | null {
  if (entry.item_wowhead_id == null) return null
  const date = raidDate.split('-').reverse().join('/')
  return `${date};[${entry.item_wowhead_id}];${entry.character_name}`
}

export function lootToText(entries: readonly RaidLootEntry[], raidDate: string): string {
  return entries.map(entry => lootLine(entry, raidDate)).filter(Boolean).join('\n')
}

interface LootDiffContext {
  /** The raider a name belongs to, or null when it is nobody on the roster. */
  resolveCharacterId: (name: string) => string | null
  /** The items an award can be saved with. */
  items: readonly LootItem[]
}

/**
 * True when a line stands for this saved award: the same item for the same
 * raider. The date is left out, because every award of the raid is saved on the
 * raid's own day and Gargul can write that day in more than one way.
 */
function isLineOf(entry: RaidLootEntry, line: string, { resolveCharacterId, items }: LootDiffContext): boolean {
  const parts = line.split(';')
  const itemId = parts.length === 3 ? parts[1].match(/\[(\d+)\]/)?.[1] : undefined
  if (!itemId || entry.item_wowhead_id == null || !wowheadIdCandidates(Number(itemId)).includes(entry.item_wowhead_id)) return false
  const name = parts[2].trim()
  const sameName = name.toLowerCase() === entry.character_name.toLowerCase()
  const characterId = resolveCharacterId(name)
  if (entry.character_id) return sameName || characterId === entry.character_id
  // An award saved without a raider is saved again once the name is known, so it
  // gets one, unless its item has since left the loot tables.
  return sameName && !(characterId && findByWowheadId(items, Number(itemId)))
}

/** Splits edited loot text into the saved awards whose line is gone, the ones that stay, and the lines that are new. */
export function diffLoot(entries: readonly RaidLootEntry[], text: string, context: LootDiffContext) {
  const addLines = text.split('\n').map(line => line.trim()).filter(Boolean)
  const removeIds: string[] = []
  const kept: RaidLootEntry[] = []
  for (const entry of entries) {
    // The same item can drop twice for one raider, so each line pairs with one award.
    const index = entry.item_wowhead_id == null ? -1 : addLines.findIndex(line => isLineOf(entry, line, context))
    if (index !== -1) addLines.splice(index, 1)
    if (index === -1 && entry.item_wowhead_id != null) removeIds.push(entry.id)
    else kept.push(entry)
  }
  return { addLines, removeIds, kept }
}

/**
 * The copy number of each new award, counting the awards that stay. The server
 * sees only the new ones and would number them from 1, which is taken when the
 * raider already has the item. Undefined leaves the numbering to the server.
 */
export function numberNewAwards(
  kept: readonly RaidLootEntry[],
  added: readonly { loot_item_id: string; character_id?: string }[],
): (number | undefined)[] {
  const raid_event_id = 'this raid'
  const copies = assignAwardCopies([
    ...kept.map(entry => ({ loot_item_id: entry.loot_item_id ?? entry.id, character_id: entry.character_id, award_copy: entry.award_copy, raid_event_id })),
    ...added.map(award => ({ ...award, raid_event_id })),
  ])
  return copies.slice(kept.length).map(copy => (isValidAwardCopy(copy) ? copy : undefined))
}

export interface SavedAttendance {
  id: string
  character_id: string | null
  character_name: string | null
  attended: boolean
}

/**
 * The attendance text lists only who attended. A saved attendee whose name was
 * in the text and is gone from it is removed; one still listed is left alone,
 * so "late" survives. An attendee the text never showed is left alone too:
 * the officer cannot have taken out a name that was not there (a raider on
 * another team, one who has left, or one added since the editor opened).
 */
export function diffAttendance(
  saved: readonly SavedAttendance[],
  characterIds: readonly string[],
  names: readonly string[],
  shownNames: readonly string[],
  nameOf: (characterId: string) => string | undefined,
) {
  const ids = new Set(characterIds)
  const lowerNames = new Set(names.map(name => name.toLowerCase()))
  const shown = new Set(shownNames.map(name => name.toLowerCase()))
  const attended = saved.filter(record => record.attended)
  const nameFor = (record: SavedAttendance) =>
    ((record.character_id ? nameOf(record.character_id) : record.character_name) ?? '').toLowerCase()
  const listed = (record: SavedAttendance) =>
    (record.character_id !== null && ids.has(record.character_id)) || lowerNames.has(nameFor(record))
  return {
    removeIds: attended.filter(record => !listed(record) && shown.has(nameFor(record))).map(record => record.id),
    unchangedCharacterIds: new Set(attended.filter(r => r.character_id && listed(r)).map(r => r.character_id as string)),
  }
}
