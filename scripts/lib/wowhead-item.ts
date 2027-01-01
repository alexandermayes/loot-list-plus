/**
 * Reads one item's details out of a Wowhead tooltip response. Pure, so the
 * markup it relies on is pinned by tests without any network access.
 */
import type { RaidLootItem } from '@/data/expansions/forever/raid-loot'

export interface WowheadTooltip {
  name: string
  /** 0 grey to 5 legendary. */
  quality: number
  icon: string
  tooltip: string
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#039;': "'", '&#39;': "'", '&nbsp;': ' ' }

function text(markup: string): string {
  return markup.replace(/<[^>]+>/g, '').replace(/&(?:amp|quot|#039|#39|nbsp);/g, e => ENTITIES[e]).trim()
}

export function parseWowheadItem(id: number, response: WowheadTooltip): RaidLootItem & { droppedBy: string | null } {
  const markup = response.tooltip.replace(/<!--[\s\S]*?-->/g, '')
  const itemLevel = /Item Level (\d+)/.exec(markup)
  if (!response.name || !itemLevel) throw new Error(`Item ${id}: the tooltip has no name or item level`)

  // A recipe's tooltip goes on with the whole tooltip of the item it makes. That
  // item's slot, type and classes say nothing about who can use the recipe.
  const own = markup.split('Teaches you how to')[0]

  // The slot row is the first full-width table. Its second cell, the armor or
  // weapon type, is missing for cloaks and empty for rings and necks.
  const slotRow = /<table width="100%"><tr><td>([^<]+)<\/td>(?:<th>([\s\S]*?)<\/th>)?<\/tr>/.exec(own)
  const classes = /Classes: ([\s\S]*?)<\/(?:div|td)>/.exec(own)
  const droppedBy = /Dropped by: ([^<]+)/.exec(markup)

  return {
    id,
    name: text(response.name),
    itemLevel: Number(itemLevel[1]),
    slot: slotRow ? text(slotRow[1]) : null,
    type: (slotRow?.[2] && text(slotRow[2])) || null,
    classes: classes ? text(classes[1].split(/<br\s*\/?>/)[0]).split(/,\s*/) : [],
    droppedBy: droppedBy ? text(droppedBy[1]) : null,
  }
}
