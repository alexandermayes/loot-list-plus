import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseBisPaste, type BisPasteItem } from '@/domain/loot/bis-paste'

const items: BisPasteItem[] = [
  { id: 'ring', name: 'Band of Testing', wowhead_id: 19001 },
  { id: 'ring-long', name: 'Band of Testing Supremacy', wowhead_id: 19002 },
  { id: 'blade', name: "Tester's Edge", wowhead_id: 19003 },
  { id: 'helm', name: 'Crown of Naïve Trials', wowhead_id: 19004 },
  { id: 'helm-again', name: 'Crown of Naïve Trials', wowhead_id: 19004 },
  { id: 'custom', name: 'Officer Item', wowhead_id: null },
  { id: 'custom-two', name: 'Other Officer Item', wowhead_id: null },
]

const ids = (text: string) => parseBisPaste(text, items).itemIds

describe('parseBisPaste', () => {
  it('reads Wowhead links, item strings and bare ids, in pasted order', () => {
    expect(ids('https://www.wowhead.com/classic/item=19003/testers-edge\nitem:19001:0:0\n19004')).toEqual([
      'blade',
      'ring',
      'helm',
    ])
    expect(ids('1. 19003\n2) 19001')).toEqual(['blade', 'ring'])
    expect(ids('19003, 19001; 19004')).toEqual(['blade', 'ring', 'helm'])
  })

  it('reads item names with text around them, whatever the case, quotes or accents', () => {
    expect(ids('1. Weapon: TESTER’S EDGE (BiS)\n- crown of naive trials, boss 3')).toEqual(['blade', 'helm'])
  })

  it('takes the longest name, so a name inside another one is not matched', () => {
    expect(ids('Band of Testing Supremacy')).toEqual(['ring-long'])
    expect(ids('Band of Testing')).toEqual(['ring'])
  })

  it('matches whole words only', () => {
    expect(ids('Husband of Testing')).toEqual([])
  })

  it('keeps the written order of two names on one line', () => {
    expect(ids("Tester's Edge > Band of Testing Supremacy > Band of Testing")).toEqual(['blade', 'ring-long', 'ring'])
  })

  it('counts an item once: a link with its name, a repeat, and the same drop in two raids', () => {
    expect(ids("[Tester's Edge](https://www.wowhead.com/item=19003/testers-edge)\nTester's Edge\n19003")).toEqual([
      'blade',
    ])
    expect(ids('Crown of Naïve Trials')).toEqual(['helm'])
  })

  it('keeps items without a Wowhead id apart', () => {
    expect(ids('Officer Item\nOther Officer Item')).toEqual(['custom', 'custom-two'])
  })

  it('reports the lines that match nothing, and ignores blank lines and dividers', () => {
    const result = parseBisPaste("Head\n-----\n\nSome Dungeon Ring\nTester's Edge\n99999", items)
    expect(result.itemIds).toEqual(['blade'])
    expect(result.unmatched).toEqual(['Head', 'Some Dungeon Ring', '99999'])
  })

  it('returns nothing for an empty paste or an empty item list', () => {
    expect(parseBisPaste('  \n ', items)).toEqual({ source: 'text', itemIds: [], unmatched: [] })
    expect(parseBisPaste('19003', [])).toEqual({ source: 'text', itemIds: [], unmatched: ['19003'] })
  })

  it('reads a WowSims export, and names the pieces that are not in these raids', () => {
    const wowsims = JSON.stringify({
      character: { name: 'Tester', level: 60, gameClass: 'Rogue', race: 'Human' },
      items: [
        { name: 'Crown of Naïve Trials', id: 19004, slot: 'HEAD' },
        { name: 'Dungeon Cloak', id: 500, slot: 'BACK' },
        { name: "Tester's Edge", id: 19003, slot: 'MAIN_HAND' },
      ],
    })
    expect(parseBisPaste(wowsims, items)).toEqual({
      source: 'wowsims',
      itemIds: ['helm', 'blade'],
      unmatched: ['Dungeon Cloak'],
    })
  })

  it('says when a WowSims export cannot be read', () => {
    const result = parseBisPaste('{"character": ', items)
    expect(result.itemIds).toEqual([])
    expect(result.error).toContain('Invalid JSON')
  })

  it('finds every Forever raid drop by its own name and by its own link', () => {
    const file = path.resolve(__dirname, '../../../data/expansions/forever/reference/raid-loot-items.json')
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    const drops: Array<{ id: number; name: string }> = Array.isArray(raw) ? raw : raw.items
    const rows = drops.map(drop => ({ id: `row-${drop.id}`, name: drop.name, wowhead_id: drop.id }))
    expect(rows.length).toBeGreaterThan(300)

    const expected = rows.map(row => row.id)
    const byName = parseBisPaste(rows.map(row => row.name).join('\n'), rows)
    expect(byName.unmatched).toEqual([])
    expect(byName.itemIds).toEqual(expected)
    const byLink = parseBisPaste(rows.map(row => `https://www.wowhead.com/item=${row.wowhead_id}`).join('\n'), rows)
    expect(byLink.itemIds).toEqual(expected)
  })
})
