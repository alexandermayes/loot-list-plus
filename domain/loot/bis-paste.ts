/**
 * Reads a BiS list a raider pastes and matches it to the raids' items.
 *
 * Two formats. A WowSims export is JSON, and its items come in gear slot order.
 * Anything else is read line by line: a line may hold Wowhead links, bare item
 * ids or item names, with other text around them ("1. Head: Deceit (BiS)").
 * The order of the paste is kept, because it becomes the order of the ranks.
 *
 * Pure and client-safe: no database, no server imports.
 */
import { parseWowSimsExport } from '@/lib/wowsims-parser'

export interface BisPasteItem {
  id: string
  name: string
  /** Null for an item an officer added by hand. */
  wowhead_id: number | null
}

export interface BisPasteResult {
  source: 'text' | 'wowsims'
  /** Matched loot items, in pasted order, each one once. */
  itemIds: string[]
  /** Lines, or WowSims item names, that match no item of these raids. */
  unmatched: string[]
  /** Set when the paste looks like a WowSims export but cannot be read. */
  error?: string
}

// item=19019, item:19019 (links, tooltips and in-game item strings).
const ITEM_REFERENCE = /\bitem[=:](\d+)/gi
// A line that holds nothing but ids, with or without a list number in front.
const ONLY_IDS = /^(?:\d{1,2}[.)]\s+)?[#\d\s,;]+$/
const BARE_ID = /\d{3,7}/g
// Lines such as "-----" are dividers, not items.
const HAS_LETTERS_OR_DIGITS = /[\p{L}\p{N}]/u

/** Lower case words with single spaces, so quotes, dashes and accents never decide a match. */
function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['‘’`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** A slug in a Wowhead link would match by name as well, so links are removed first. */
function withoutLinks(line: string): string {
  return line.replace(/https?:\/\/\S+/gi, ' ')
}

export function parseBisPaste(text: string, items: readonly BisPasteItem[]): BisPasteResult {
  const byWowheadId = new Map<number, BisPasteItem>()
  // The longest name is tried first, so a name inside another one never wins.
  const byName: Array<{ name: string; item: BisPasteItem }> = []
  for (const item of items) {
    if (item.wowhead_id !== null && !byWowheadId.has(item.wowhead_id)) byWowheadId.set(item.wowhead_id, item)
    const name = normalize(item.name)
    if (name) byName.push({ name, item })
  }
  byName.sort((a, b) => b.name.length - a.name.length)

  const itemIds: string[] = []
  const seen = new Set<number | string>()
  const add = (item: BisPasteItem) => {
    const key = item.wowhead_id ?? item.id
    if (seen.has(key)) return
    seen.add(key)
    itemIds.push(item.id)
  }

  const unmatched: string[] = []

  if (text.trim().startsWith('{')) {
    const parsed = parseWowSimsExport(text)
    if (!parsed.data) return { source: 'wowsims', itemIds, unmatched, error: parsed.error }
    for (const piece of parsed.data.items) {
      const item = byWowheadId.get(piece.wowheadId)
      if (item) add(item)
      else unmatched.push(piece.itemName)
    }
    return { source: 'wowsims', itemIds, unmatched }
  }

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!HAS_LETTERS_OR_DIGITS.test(line)) continue

    const ids = ONLY_IDS.test(line)
      ? Array.from(line.matchAll(BARE_ID), match => match[0])
      : Array.from(line.matchAll(ITEM_REFERENCE), match => match[1])
    const referenced = ids.map(id => byWowheadId.get(Number(id))).filter((item): item is BisPasteItem => item !== undefined)

    // Positions keep two names on one line in the order they were written.
    const named: Array<{ at: number; item: BisPasteItem }> = []
    let rest = ` ${normalize(withoutLinks(line))} `
    for (const { name, item } of byName) {
      const at = rest.indexOf(` ${name} `)
      if (at === -1) continue
      named.push({ at, item })
      // Blank the match with the same length, so later positions stay right.
      rest = `${rest.slice(0, at + 1)}${'\u0000'.repeat(name.length)}${rest.slice(at + 1 + name.length)}`
    }
    named.sort((a, b) => a.at - b.at)

    const found = [...referenced, ...named.map(match => match.item)]
    if (found.length === 0) unmatched.push(line)
    for (const item of found) add(item)
  }

  return { source: 'text', itemIds, unmatched }
}
