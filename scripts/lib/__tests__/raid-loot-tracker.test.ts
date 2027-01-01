// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import dropsFile from '@/data/expansions/forever/reference/raid-loot-drops.json'
import {
  SourceOutageError,
  USER_AGENT,
  fetchDetails,
  fetchFeed,
  formatDropsFile,
  formatSummary,
  idsToRead,
  itemsForFile,
  parseFeed,
  resolveBossKey,
  trackDrops,
  type DropsFile,
  type FeedDrop,
  type ItemDetails,
} from '../raid-loot-tracker'

const BD = 'Barrow Deeps'
const HS = 'Hyjal Summit'
const current = (): DropsFile => ({
  raids: { [BD]: { chillhowl: [1] }, "Onyxia's Lair": { onyxia: [2] } },
  unplaced: { [BD]: [9] },
})
const drop = (id: number, source: string, overrides: Partial<FeedDrop> = {}): FeedDrop => ({
  id, name: `Item ${id}`, raid: BD, source, ...overrides,
})
const details = (...items: Array<Partial<ItemDetails> & { id: number }>) =>
  new Map(
    items.map(item => [
      item.id,
      { name: `Item ${item.id}`, itemLevel: 70, slot: 'Head', type: 'Cloth', classes: [], droppedBy: null, ...item },
    ])
  )
const csv = (rows: number, header = 'instance_name,source_name,item_name,item_quality,item_id,url') =>
  [header, ...Array.from({ length: rows }, (_, i) => `"Onyxia's Lair",Onyxia,"A, B",epic,${i + 1},u`)].join('\n')

describe('resolveBossKey', () => {
  it.each([
    [BD, 'Chillhowl', 'chillhowl'],
    [BD, 'Del’lynar Songwood', 'dellynar-songwood'],
    [BD, 'Ravus and Darlissa', 'torment-of-the-sayaad'],
    [BD, 'Darlissa', 'torment-of-the-sayaad'],
    ['Hyjal Summit', 'Anara Chillwind', 'priestess-of-the-eclipse'],
    ['Hyjal Summit', 'Bandalar', 'bandalar-summit-guardian'],
    ['Hyjal Summit', 'Trash', 'trash'],
    // Every recipe the feed files this way drops off trash, by Wowhead's drop lists.
    ['Hyjal Summit', 'Recipes', 'trash'],
    [BD, 'Recipes', 'trash'],
    ['Hyjal Summit', 'Darlissa', null],
    ['Hyjal Summit', 'Somebody New', null],
    ['Molten Core', 'Lucifron', null],
  ])('%s, %s', (raid, source, key) => expect(resolveBossKey(raid, source)).toBe(key))
})

describe('parseFeed', () => {
  it('reads quoted names', () => {
    expect(parseFeed(csv(120))[0]).toEqual({ id: 1, name: 'A, B', raid: "Onyxia's Lair", source: 'Onyxia' })
  })
  it('refuses a feed that lost its columns, its rows or an id', () => {
    expect(() => parseFeed(csv(120, 'a,b,c,d,e,f'))).toThrow('no instance_name, source_name, item_name, item_id column')
    expect(() => parseFeed(csv(5))).toThrow('only 5 rows')
    expect(() => parseFeed(`${csv(120)}\n"Onyxia's Lair",Onyxia,X,epic,abc,u`)).toThrow('bad item id "abc"')
  })
})

describe('trackDrops', () => {
  it('adds a new drop under its boss and leaves the input alone', () => {
    const before = current()
    const result = trackDrops(before, [drop(1, 'Chillhowl'), drop(5, 'Sonya Darkhallow')], details({ id: 1 }, { id: 5 }))
    expect(result.drops.raids[BD]).toEqual({ chillhowl: [1], 'sonya-darkhallow': [5] })
    expect(result.added).toEqual([{ id: 5, name: 'Item 5', raid: BD, boss: 'Sonya Darkhallow' }])
    expect(result.notes).toEqual([])
    expect(before).toEqual(current())
  })

  it('never removes a drop the feed does not have', () => {
    expect(trackDrops(current(), [], details({ id: 1 })).drops).toEqual(current())
  })

  it('reports and does not act when the sources disagree or cannot confirm an item', () => {
    const result = trackDrops(
      current(),
      [
        drop(1, 'Amethrax'),
        drop(5, 'Amethrax'),
        drop(6, 'Amethrax'),
        drop(7, 'Amethrax'),
        drop(8, 'Somebody New'),
      ],
      details({ id: 1 }, { id: 5, droppedBy: 'Chillhowl' }, { id: 7, name: 'Other' }, { id: 8 })
    )
    expect(result.drops).toEqual(current())
    expect(result.added).toEqual([])
    expect(result.notes).toEqual([
      'Item 1 (1): we list Chillhowl, the feed says Amethrax',
      'Item 5 (5): the feed says Amethrax, Wowhead says Chillhowl, so not added',
      'Item 6 (6): not on Wowhead, so not added',
      'Item 7 (7): Wowhead calls it "Other", so not added',
      `Item 8 (8): the feed says "Somebody New" in "${BD}", which we do not know`,
    ])
  })

  it('places an unplaced drop from either source, once', () => {
    const fromFeed = trackDrops(current(), [drop(9, 'Umbrinoth')], details({ id: 9, droppedBy: 'Umbrinoth' }))
    expect(fromFeed.drops.raids[BD].umbrinoth).toEqual([9])
    expect(fromFeed.drops.unplaced[BD]).toEqual([])
    expect(fromFeed.added).toHaveLength(1)

    const fromWowhead = trackDrops(current(), [], details({ id: 9, droppedBy: 'Darlissa' }))
    expect(fromWowhead.drops.raids[BD]['torment-of-the-sayaad']).toEqual([9])
  })

  it('puts a recipe on the trash of each raid the feed lists it in, and stores its details once', () => {
    const recipe = { id: 279318, name: 'Pattern: Fel Cape', itemLevel: 1, slot: null, type: null }
    const feed = [
      drop(279318, 'Recipes', { name: recipe.name }),
      drop(279318, 'Recipes', { name: recipe.name, raid: HS }),
    ]
    const result = trackDrops(current(), feed, details({ id: 1 }, { id: 2 }, recipe))
    expect(result.drops.raids[BD]).toEqual({ chillhowl: [1], trash: [279318] })
    expect(result.drops.raids[HS]).toEqual({ trash: [279318] })
    expect(result.added).toEqual([
      { id: 279318, name: 'Pattern: Fel Cape', raid: BD, boss: 'Trash' },
      { id: 279318, name: 'Pattern: Fel Cape', raid: HS, boss: 'Trash' },
    ])
    expect(result.notes).toEqual([])
    expect(itemsForFile(result.drops.raids, details({ id: 1 }, { id: 2 }, recipe))).toEqual([
      expect.objectContaining({ id: 1 }),
      expect.objectContaining({ id: 2 }),
      { id: 279318, name: 'Pattern: Fel Cape', itemLevel: 1, slot: null, type: null, classes: [] },
    ])
  })

  it("adds another raid's trash drop to this raid's trash, and never moves a boss drop", () => {
    const before: DropsFile = { raids: { [BD]: { chillhowl: [1], trash: [3, 4] } }, unplaced: {} }
    const result = trackDrops(
      before,
      [drop(3, 'Recipes'), drop(3, 'Recipes', { raid: HS }), drop(1, 'Trash', { raid: HS }), drop(4, 'Bandalar', { raid: HS })],
      details({ id: 1 }, { id: 3 }, { id: 4 })
    )
    expect(result.drops.raids).toEqual({ [BD]: { chillhowl: [1], trash: [3, 4] }, [HS]: { trash: [3] } })
    expect(result.added).toEqual([{ id: 3, name: 'Item 3', raid: HS, boss: 'Trash' }])
    expect(result.notes).toEqual([
      `Item 1 (1): we list Chillhowl in ${BD}, the feed says Trash in ${HS}`,
      `Item 4 (4): we list Trash in ${BD}, the feed says Bandalar, Summit Guardian in ${HS}`,
    ])
  })

  it('keeps, without a note, a recipe added by hand to a raid the feed does not list it in', () => {
    const before: DropsFile = { raids: { [BD]: { trash: [3, 5] }, [HS]: { trash: [3, 5] } }, unplaced: {} }
    const result = trackDrops(before, [drop(3, 'Recipes'), drop(5, 'Recipes', { raid: HS })], details({ id: 3 }, { id: 5 }))
    expect(result.drops).toEqual(before)
    expect(result.added).toEqual([])
    expect(result.notes).toEqual([])
  })

  it("skips the other faction's copy of a quest head", () => {
    const feed = [drop(18422, 'Onyxia', { raid: "Onyxia's Lair", name: 'Head of Onyxia' })]
    expect(trackDrops(current(), feed, details()).notes).toEqual([])
    expect(idsToRead(current(), feed)).toEqual([1, 2, 9])
  })
})

describe('files', () => {
  it('writes the drops file the way it is committed', () => {
    const text = formatDropsFile(dropsFile as unknown as DropsFile)
    expect(JSON.parse(text)).toEqual(dropsFile)
    expect(text).toContain('\n   "chillhowl": [')
  })

  it('drops the source line from the details and refuses a missing item', () => {
    expect(itemsForFile(current().raids, details({ id: 2 }, { id: 1 })).map(item => Object.keys(item))).toEqual(
      Array(2).fill(['name', 'itemLevel', 'slot', 'type', 'classes', 'id'])
    )
    expect(() => itemsForFile(current().raids, details({ id: 1 }))).toThrow('Item 2 is on the drop list')
  })

  it('summarises what changed and is empty when nothing did', () => {
    const { droppedBy: _droppedBy, ...item } = details({ id: 1 }).get(1) as ItemDetails
    const nothing = { drops: current(), added: [], notes: [] }
    expect(formatSummary(nothing, [item], [item])).toBe('')
    expect(formatSummary(nothing, [item], [{ ...item, itemLevel: 72 }])).toContain('- Item 1 (1): item level 70 to 72')
  })
})

describe('fetching', () => {
  const ok = (body: string) => new Response(body, { status: 200 })

  it('retries as the same client, then calls it an outage', async () => {
    const fetchImpl = vi.fn(async () => new Response('', { status: 202 }))
    await expect(fetchFeed(fetchImpl as never, 0)).rejects.toBeInstanceOf(SourceOutageError)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    for (const [, init] of fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>) {
      expect(init.headers).toEqual({ 'User-Agent': USER_AGENT })
    }
  })

  it('recovers on a later try and treats a missing feed as a failure', async () => {
    const answers = [new Response('', { status: 503 }), ok(csv(120))]
    await expect(fetchFeed((async () => answers.shift()) as never, 0)).resolves.toHaveLength(120)
    const gone = fetchFeed((async () => new Response('', { status: 404 })) as never, 0)
    await expect(gone).rejects.not.toBeInstanceOf(SourceOutageError)
  })

  it('leaves an id Wowhead does not have out of the details', async () => {
    const tooltip = JSON.stringify({ name: 'Item 1', icon: 'x', tooltip: '<b>Item 1</b>Item Level 70<br>' })
    const fetchImpl = async (url: string) => (url.endsWith('/1') ? ok(tooltip) : new Response('', { status: 404 }))
    const result = await fetchDetails(fetchImpl as never, [1, 3], 0)
    expect([...result.keys()]).toEqual([1])
  })
})
