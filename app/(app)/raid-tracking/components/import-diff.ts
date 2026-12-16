import type { RaidLootEntry } from './types'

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

/** Splits edited loot text into the saved awards whose line is gone and the lines that are new. */
export function diffLoot(entries: readonly RaidLootEntry[], raidDate: string, text: string) {
  const addLines = text.split('\n').map(line => line.trim()).filter(Boolean)
  const removeIds: string[] = []
  for (const entry of entries) {
    const line = lootLine(entry, raidDate)
    if (line === null) continue
    // The same item can drop twice for one raider, so each line pairs with one award.
    const index = addLines.indexOf(line)
    if (index === -1) removeIds.push(entry.id)
    else addLines.splice(index, 1)
  }
  return { addLines, removeIds }
}

export interface SavedAttendance {
  id: string
  character_id: string | null
  character_name: string | null
  attended: boolean
}

/**
 * The attendance text lists only who attended. A saved attendee whose name is
 * gone is removed; one still listed is left alone, so "late" survives.
 */
export function diffAttendance(saved: readonly SavedAttendance[], characterIds: readonly string[], names: readonly string[]) {
  const ids = new Set(characterIds)
  const lowerNames = new Set(names.map(name => name.toLowerCase()))
  const attended = saved.filter(record => record.attended)
  const listed = (record: SavedAttendance) =>
    record.character_id ? ids.has(record.character_id) : lowerNames.has(record.character_name?.toLowerCase() ?? '')
  return {
    removeIds: attended.filter(record => !listed(record)).map(record => record.id),
    unchangedCharacterIds: new Set(attended.filter(r => r.character_id && listed(r)).map(r => r.character_id as string)),
  }
}
