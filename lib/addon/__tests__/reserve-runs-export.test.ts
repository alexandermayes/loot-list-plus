// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { buildAddonReserveRuns, toClassToken } from '../reserve-runs-export'
import { makeFakeQueryDb, type Row } from './fake-query-db'

const GUILD = 'g1'
const OTHER_GUILD = 'g2'
const NOW = new Date('2026-12-20T12:00:00.000Z')

const day = (offset: number, hour = 20) =>
  new Date(Date.UTC(2026, 11, 20 + offset, hour, 0, 0)).toISOString()

function run(id: string, overrides: Row = {}): Row {
  return {
    id,
    guild_id: GUILD,
    title: `Run ${id}`,
    raid_at: day(1),
    status: 'open',
    max_reserves: 2,
    allow_duplicates: false,
    hard_reserves: [],
    raid_tier_id: 'tier-mc',
    created_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function fixture(overrides: Record<string, Row[]> = {}): Record<string, Row[]> {
  return {
    guilds: [{ id: GUILD, subscription_tier: 'pro' }, { id: OTHER_GUILD, subscription_tier: 'pro' }],
    reserve_runs: [run('run-1')],
    reserve_submissions: [],
    loot_items: [
      { id: 'li-1', name: 'Onslaught Girdle', wowhead_id: 19137, boss_name: 'Ragnaros', raid_tier_id: 'tier-mc', kind: 'item' },
      { id: 'li-2', name: 'Band of Accuria', wowhead_id: 17063, boss_name: 'Ragnaros', raid_tier_id: 'tier-mc', kind: 'item' },
      { id: 'li-3', name: 'Talisman of Ephemeral Power', wowhead_id: 18820, boss_name: 'Golemagg', raid_tier_id: 'tier-mc', kind: 'item' },
      { id: 'li-other-tier', name: 'Elsewhere', wowhead_id: 99999, boss_name: 'Somebody', raid_tier_id: 'tier-bwl', kind: 'item' },
    ],
    raid_tiers: [{ id: 'tier-mc', name: 'Molten Core' }, { id: 'tier-bwl', name: 'Blackwing Lair' }],
    ...overrides,
  }
}

describe('buildAddonReserveRuns', () => {
  it('leaves reserveRuns out (undefined) for a free guild with no grandfathered run, and reads no runs past the access check', async () => {
    const db = makeFakeQueryDb(fixture({
      guilds: [{ id: GUILD, subscription_tier: 'free' }],
      reserve_runs: [run('run-1', { created_at: '2026-10-01T00:00:00.000Z' })],
    }))
    expect(await buildAddonReserveRuns(db.client, GUILD, NOW)).toBeUndefined()
    expect(db.calls.filter(c => c.table === 'reserve_submissions')).toHaveLength(0)
  })

  it('sends runs for a free guild grandfathered by a run created before 2026-08-27', async () => {
    const db = makeFakeQueryDb(fixture({
      guilds: [{ id: GUILD, subscription_tier: 'free' }],
      reserve_runs: [run('old', { created_at: '2026-08-01T00:00:00.000Z', status: 'completed' }), run('run-1')],
    }))
    const runs = await buildAddonReserveRuns(db.client, GUILD, NOW)
    expect(runs?.map(r => r.id)).toEqual(['run-1'])
  })

  it('keeps only open and locked runs of this guild from 2 days ago to 7 days ahead, newest raid_at first, at most 5', async () => {
    const db = makeFakeQueryDb(fixture({
      reserve_runs: [
        run('completed', { status: 'completed' }),
        run('other-guild', { guild_id: OTHER_GUILD }),
        run('too-old', { raid_at: day(-3) }),
        run('too-far', { raid_at: day(8) }),
        run('edge-past', { raid_at: new Date(NOW.getTime() - 2 * 86400000).toISOString() }),
        run('edge-future', { raid_at: new Date(NOW.getTime() + 7 * 86400000).toISOString(), status: 'locked' }),
        run('r-1', { raid_at: day(-1) }),
        run('r0', { raid_at: day(0), status: 'locked' }),
        run('r2', { raid_at: day(2) }),
        run('r3', { raid_at: day(3) }),
      ],
    }))
    const runs = await buildAddonReserveRuns(db.client, GUILD, NOW)
    expect(runs?.map(r => r.id)).toEqual(['edge-future', 'r3', 'r2', 'r0', 'r-1'])
    const runCall = db.calls.find(c => c.table === 'reserve_runs' && c.limit === 5)
    expect(runCall?.filters).toEqual(expect.arrayContaining([
      { col: 'guild_id', op: 'eq', val: GUILD },
      { col: 'status', op: 'in', val: ['open', 'locked'] },
      { col: 'raid_at', op: 'gte', val: '2026-12-18T12:00:00.000Z' },
      { col: 'raid_at', op: 'lte', val: '2026-12-27T12:00:00.000Z' },
    ]))
  })

  it('shapes a run: submitted reserves only, wowhead ids with duplicates kept, class tokens, items map, hard reserves with their note', async () => {
    const db = makeFakeQueryDb(fixture({
      reserve_runs: [run('run-1', {
        status: 'locked',
        raid_at: '2026-12-21T20:00:00+00:00',
        allow_duplicates: true,
        max_reserves: 2,
        hard_reserves: [{ loot_item_id: 'li-3', reserved_for: 'Thrall' }, { loot_item_id: 'li-2' }, { loot_item_id: 'li-gone' }, 'junk'],
      })],
      reserve_submissions: [
        { id: 'sub-1', reserve_run_id: 'run-1', character_name: 'Jaina', character_class: 'Mage', character_spec: 'Frost', items: ['li-1', 'li-1'], status: 'submitted', created_at: '2026-12-10T00:00:00Z' },
        { id: 'sub-2', reserve_run_id: 'run-1', character_name: 'Arthas', character_class: 'Death Knight', character_spec: null, items: ['li-2', 'li-other-tier', 'li-missing'], status: 'submitted', created_at: '2026-12-11T00:00:00Z' },
        { id: 'sub-3', reserve_run_id: 'run-1', character_name: 'Gone', character_class: 'Rogue', character_spec: null, items: ['li-1'], status: 'withdrawn', created_at: '2026-12-12T00:00:00Z' },
        { id: 'sub-4', reserve_run_id: 'run-other', character_name: 'Elsewhere', character_class: 'Rogue', character_spec: null, items: ['li-1'], status: 'submitted', created_at: '2026-12-12T00:00:00Z' },
      ],
    }))
    const runs = await buildAddonReserveRuns(db.client, GUILD, NOW)
    expect(runs).toEqual([{
      id: 'run-1',
      title: 'Run run-1',
      raidAt: '2026-12-21T20:00:00.000Z',
      status: 'locked',
      maxReserves: 2,
      allowDuplicates: true,
      items: {
        '19137': { lootItemId: 'li-1', name: 'Onslaught Girdle', bossName: 'Ragnaros', raidName: 'Molten Core' },
        '17063': { lootItemId: 'li-2', name: 'Band of Accuria', bossName: 'Ragnaros', raidName: 'Molten Core' },
        '18820': { lootItemId: 'li-3', name: 'Talisman of Ephemeral Power', bossName: 'Golemagg', raidName: 'Molten Core' },
      },
      reserves: [
        { submissionId: 'sub-1', name: 'Jaina', class: 'MAGE', spec: 'Frost', items: [19137, 19137] },
        { submissionId: 'sub-2', name: 'Arthas', class: 'DEATHKNIGHT', spec: null, items: [17063] },
      ],
      hardReserves: [{ wowheadId: 18820, note: 'Thrall' }, { wowheadId: 17063 }],
    }])
  })

  it('never resolves a need row', async () => {
    const db = makeFakeQueryDb(fixture({
      loot_items: [{ id: 'li-need', name: 'Need', wowhead_id: null, boss_name: null, raid_tier_id: 'tier-mc', kind: 'need' }],
      reserve_submissions: [
        { id: 'sub-1', reserve_run_id: 'run-1', character_name: 'Jaina', character_class: 'Mage', character_spec: null, items: ['li-need'], status: 'submitted', created_at: '2026-12-10T00:00:00Z' },
      ],
    }))
    const runs = await buildAddonReserveRuns(db.client, GUILD, NOW)
    expect(runs?.[0].reserves[0].items).toEqual([])
    expect(runs?.[0].items).toEqual({})
    expect(db.calls.find(c => c.table === 'loot_items')?.filters).toContainEqual({ col: 'kind', op: 'eq', val: 'item' })
  })

  it('an empty run list makes no submission or item reads', async () => {
    const db = makeFakeQueryDb(fixture({ reserve_runs: [] }))
    expect(await buildAddonReserveRuns(db.client, GUILD, NOW)).toEqual([])
    expect(db.calls.map(c => c.table)).not.toContain('reserve_submissions')
  })

  it.each(['guilds', 'reserve_runs', 'reserve_submissions', 'loot_items', 'raid_tiers'])('a failed %s read throws instead of dropping the runs', async table => {
    const db = makeFakeQueryDb(fixture(), { failOn: [table] })
    await expect(buildAddonReserveRuns(db.client, GUILD, NOW)).rejects.toThrow()
  })
})

describe('toClassToken', () => {
  it.each([
    ['Warrior', 'WARRIOR'],
    ['Death Knight', 'DEATHKNIGHT'],
    ['demon hunter', 'DEMONHUNTER'],
    [null, 'UNKNOWN'],
    ['', 'UNKNOWN'],
  ])('%j gives %j', (input, expected) => {
    expect(toClassToken(input)).toBe(expected)
  })
})
