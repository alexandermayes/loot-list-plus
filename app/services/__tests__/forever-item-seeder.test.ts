// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { syncExpansionCatalog } from '../expansionCatalogSync'
import { planItemRows, readItemIdsByTier, seedItemRows, type ItemSeedTier } from '../forever-item-seeder'
import { foreverItemRows } from '@/data/expansions/forever/item-rows'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'

type Row = Record<string, unknown> & { id: string }

const CLASSES = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid']

/**
 * In-memory store with the tables the sync uses. Reads honour eq, in, order and
 * range; inserts append; delete removes by id. An update is allowed only for the
 * tier's list_mode. `fail` makes an insert into that table error.
 */
function createStore(initial: { raid_tiers?: Row[]; loot_items?: Row[] } = {}, fail?: string) {
  const tables: Record<string, Row[]> = {
    raid_tiers: structuredClone(initial.raid_tiers ?? []),
    loot_items: structuredClone(initial.loot_items ?? []),
    loot_item_classes: [],
    wow_classes: CLASSES.map(name => ({ id: `class-${name}`, name })),
  }
  let nextId = 1
  const client = {
    from(table: string) {
      const filters: Array<(row: Row) => boolean> = []
      let op: 'select' | 'delete' | 'update' = 'select'
      let body: Record<string, unknown> = {}
      let span: [number, number] | null = null
      const run = () => {
        const hit = tables[table].filter(row => filters.every(test => test(row)))
        if (op === 'delete') tables[table] = tables[table].filter(row => !hit.includes(row))
        if (op === 'update') for (const row of hit) Object.assign(row, body)
        return { data: span ? hit.slice(span[0], span[1] + 1) : hit, error: null }
      }
      const builder = {
        select: () => builder,
        order: () => builder,
        eq: (column: string, value: unknown) => (filters.push(row => row[column] === value), builder),
        in: (column: string, values: unknown[]) => (filters.push(row => values.includes(row[column])), builder),
        range: (start: number, end: number) => ((span = [start, end]), builder),
        delete: () => ((op = 'delete'), builder),
        update: (values: Record<string, unknown>) => {
          if (table !== 'raid_tiers') throw new Error(`forbidden update on ${table}`)
          op = 'update'
          body = values
          return builder
        },
        then: (done: (value: unknown) => unknown) => Promise.resolve(run()).then(done),
        insert(payload: Array<Record<string, unknown>>) {
          const failed = table === fail
          const rows = payload.map(row => ({ id: `${table}-${nextId++}`, ...row }) as Row)
          if (!failed) tables[table].push(...rows)
          const result = failed ? { data: null, error: { message: `${table} refused` } } : { data: rows, error: null }
          return { select: async () => result, then: (done: (value: unknown) => unknown) => Promise.resolve(result).then(done) }
        },
      }
      return builder
    },
  }
  return { client: client as never, tables, items: () => tables.loot_items.filter(row => row.kind === 'item') }
}

const tierFor = (index: number): ItemSeedTier => ({ id: `t${index}`, raid: FOREVER_MANIFEST.raids[index] })
const onyxia = tierFor(2)
const onyxiaRows = foreverItemRows(onyxia.raid)
const total = FOREVER_MANIFEST.raids.reduce((sum, raid) => sum + foreverItemRows(raid).length, 0)

describe('planItemRows', () => {
  it('plans every drop of a tier with neutral officer settings', () => {
    const planned = planItemRows([onyxia], new Map())
    expect(planned).toHaveLength(onyxiaRows.length)
    for (const { insert } of planned) {
      expect(insert).toMatchObject({
        raid_tier_id: 't2', kind: 'item', boss_name: 'Onyxia', classification: 'Unlimited', allocation_cost: 0, is_available: true,
      })
    }
  })

  it('skips what that tier holds, and only that tier', () => {
    const held = new Map([['t2', new Set(onyxiaRows.map(row => row.wowheadId))]])
    expect(planItemRows([onyxia], held)).toEqual([])
    expect(planItemRows([{ ...onyxia, id: 'other' }], held)).toHaveLength(onyxiaRows.length)
  })
})

describe('seedItemRows', () => {
  it('links each tier token to its classes and nothing else', async () => {
    const store = createStore()
    await expect(seedItemRows(store.client, [onyxia], new Map())).resolves.toBe(onyxiaRows.length)
    const helm = store.items().find(row => row.name === 'Corrupted Helm of the Warden')
    const linked = store.tables.loot_item_classes.filter(row => row.loot_item_id === helm?.id)
    expect(linked.map(row => row.class_id).sort()).toEqual(['class-Druid', 'class-Hunter', 'class-Mage'])
    const tokenIds = store.items().filter(row => row.item_slot === 'Token').map(row => row.id)
    expect(store.tables.loot_item_classes.every(row => tokenIds.includes(row.loot_item_id as string))).toBe(true)
  })

  it('takes the tokens back out when their classes fail, so the next run finishes them', async () => {
    const store = createStore({}, 'loot_item_classes')
    await expect(seedItemRows(store.client, [onyxia], new Map())).rejects.toThrow('loot_item_classes refused')
    expect(store.items().filter(row => row.item_slot === 'Token')).toEqual([])
    const held = await readItemIdsByTier(store.client, ['t2'])
    expect(planItemRows([onyxia], held).every(({ source }) => source.slot === 'Token')).toBe(true)
  })

  it('throws when the items are refused', async () => {
    await expect(seedItemRows(createStore({}, 'loot_items').client, [onyxia], new Map())).rejects.toThrow(
      'Failed to insert Forever items: loot_items refused'
    )
  })
})

describe('syncExpansionCatalog with items', () => {
  const sync = (store: ReturnType<typeof createStore>, dryRun = false) =>
    syncExpansionCatalog(store.client, { expansionId: 'e1', expansionName: 'Forever', dryRun })

  it('gives a new guild every drop, then has nothing left to add', async () => {
    const store = createStore()
    expect((await sync(store, true)).itemRowsInserted).toBe(total)
    expect(store.items()).toEqual([])
    expect((await sync(store)).itemRowsInserted).toBe(total)
    expect(store.items()).toHaveLength(total)
    expect((await sync(store)).itemRowsInserted).toBe(0)
    expect(store.items()).toHaveLength(total)
  })

  it('adds only missing drops to an existing guild and keeps what officers changed', async () => {
    const edited = {
      id: 'edited', raid_tier_id: 'onyxia-tier', kind: 'item', name: 'Officer name', wowhead_id: onyxiaRows[0].wowheadId,
      is_available: false, classification: 'Reserved',
    }
    const store = createStore({
      raid_tiers: [
        { id: 'onyxia-tier', expansion_id: 'e1', name: "Onyxia's Lair", list_mode: 'discovery' },
        { id: 'own-tier', expansion_id: 'e1', name: 'Our own raid', list_mode: 'known' },
      ],
      loot_items: [edited],
    })
    expect((await sync(store)).itemRowsInserted).toBe(total - 1)
    expect(store.tables.loot_items.find(row => row.id === 'edited')).toEqual(edited)
    expect(store.items().filter(row => row.raid_tier_id === 'own-tier')).toEqual([])
  })
})
