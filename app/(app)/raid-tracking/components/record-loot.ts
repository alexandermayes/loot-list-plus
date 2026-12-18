import { getCellState } from './cell-state'
import type { AttendanceStatus, LootItem, Member } from './types'

/** What recording one drop came back with. */
export type RecordLootOutcome =
  /** savedTo names the team whose raid day holds the drop, when that is not
   * the day it was recorded on. */
  | { kind: 'recorded'; savedTo?: string }
  /** The raider already has this item from this raid night. nextAwardCopy is
   * the copy to record instead, null at the 10 copy limit, undefined if unknown. */
  | { kind: 'duplicate'; nextAwardCopy: number | null | undefined }
  | { kind: 'failed'; message: string }

export interface RecordLootInput {
  raidId: string
  date: string
  item: LootItem
  member: Member
  awardCopy?: number
}

/** The most items the picker lists at once; a search narrows the rest. */
export const RECORD_LOOT_ITEM_LIMIT = 30

/** The distinct boss names in a loot table, A to Z, blanks left out. */
export function bossNames(items: readonly LootItem[]): string[] {
  const names = new Set<string>()
  for (const item of items) {
    const name = item.boss_name?.trim()
    if (name) names.add(name)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}

/**
 * The items a picker should offer: those of one boss (an empty boss means
 * every boss) whose name contains the search text, ignoring case.
 */
export function filterLootItems(
  items: readonly LootItem[],
  boss: string,
  query: string,
): LootItem[] {
  const q = query.trim().toLowerCase()
  return items.filter(
    (item) =>
      (boss === '' || item.boss_name?.trim() === boss) &&
      (q === '' || item.name.toLowerCase().includes(q)),
  )
}

/**
 * Raiders split by who was in the raid, so the people who can actually have
 * won the drop come first. Attended, late and standby count as present.
 */
export function splitRaidersByPresence(
  members: readonly Member[],
  attendanceMap: Record<string, AttendanceStatus> | undefined,
): { present: Member[]; others: Member[] } {
  const present: Member[] = []
  const others: Member[] = []
  for (const member of members) {
    const state = getCellState(attendanceMap?.[member.character_id])
    if (state === 'attended' || state === 'late' || state === 'standby') {
      present.push(member)
    } else {
      others.push(member)
    }
  }
  return { present, others }
}
