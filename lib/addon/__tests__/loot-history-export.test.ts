// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { buildAddonHistory, historyAwardedAt, HISTORY_EXPORT_LIMIT } from '../loot-history-export'
import { makeFakeQueryDb, type Row } from './fake-query-db'

const GUILD = 'g1'
const NOW = new Date('2026-12-20T12:00:00.000Z')

const item = { name: 'Band of Accuria', wowhead_id: 17063, boss_name: 'Ragnaros', kind: 'item' }

function award(overrides: Row = {}): Row {
  return {
    guild_id: GUILD,
    awarded_date: '2026-12-19',
    created_at: '2026-12-19T21:30:00+00:00',
    character_name: 'Jaina',
    characters: { name: 'Jaina' },
    loot_items: item,
    ...overrides,
  }
}

describe('buildAddonHistory', () => {
  it('reads only this guild, the last 35 days, newest first, at most 300 rows', async () => {
    const db = makeFakeQueryDb({
      loot_history: [
        award({ awarded_date: '2026-12-10', created_at: '2026-12-10T22:00:00Z', character_name: 'Older', characters: { name: 'Older' } }),
        award(),
        award({ guild_id: 'g2', character_name: 'Other guild', characters: { name: 'Other guild' } }),
        award({ awarded_date: '2026-11-14', created_at: '2026-11-14T22:00:00Z', character_name: 'Too old', characters: { name: 'Too old' } }),
        award({ awarded_date: '2026-11-15', created_at: '2026-11-15T22:00:00Z', character_name: 'Edge', characters: { name: 'Edge' } }),
      ],
    })
    const history = await buildAddonHistory(db.client, GUILD, NOW)
    expect(history.map(h => h.name)).toEqual(['Jaina', 'Older', 'Edge'])
    const call = db.calls.find(c => c.table === 'loot_history')
    expect(call?.filters).toEqual([
      { col: 'guild_id', op: 'eq', val: GUILD },
      { col: 'awarded_date', op: 'gte', val: '2026-11-15' },
    ])
    expect(call?.limit).toBe(HISTORY_EXPORT_LIMIT)
    expect(HISTORY_EXPORT_LIMIT).toBe(300)
    expect(call?.orders).toEqual([
      { col: 'awarded_date', ascending: false },
      { col: 'created_at', ascending: false },
    ])
  })

  it('stops at 300 entries', async () => {
    const rows = Array.from({ length: 320 }, (_, i) => award({ character_name: `Raider${i}`, characters: { name: `Raider${i}` } }))
    const db = makeFakeQueryDb({ loot_history: rows })
    expect(await buildAddonHistory(db.client, GUILD, NOW)).toHaveLength(300)
  })

  it('shapes an entry and leaves bossName out when the item has none', async () => {
    const db = makeFakeQueryDb({
      loot_history: [
        award(),
        award({ awarded_date: '2026-12-18', created_at: '2026-12-18T21:00:00Z', loot_items: { ...item, boss_name: null } }),
      ],
    })
    expect(await buildAddonHistory(db.client, GUILD, NOW)).toEqual([
      { name: 'Jaina', wowheadId: 17063, itemName: 'Band of Accuria', awardedAt: '2026-12-19T21:30:00.000Z', bossName: 'Ragnaros' },
      { name: 'Jaina', wowheadId: 17063, itemName: 'Band of Accuria', awardedAt: '2026-12-18T21:00:00.000Z' },
    ])
  })

  it('uses the character row name, then the stored name, and skips need rows, missing wowhead ids and nameless rows', async () => {
    const db = makeFakeQueryDb({
      loot_history: [
        award({ character_name: 'Old Name', characters: { name: 'New Name' } }),
        award({ character_name: 'Unmatched', characters: null }),
        award({ loot_items: { name: 'A need', wowhead_id: null, boss_name: null, kind: 'need' } }),
        award({ loot_items: { ...item, wowhead_id: null } }),
        award({ character_name: null, characters: null }),
      ],
    })
    expect((await buildAddonHistory(db.client, GUILD, NOW)).map(h => h.name)).toEqual(['New Name', 'Unmatched'])
  })

  it('a failed read throws', async () => {
    const db = makeFakeQueryDb({ loot_history: [award()] }, { failOn: ['loot_history'] })
    await expect(buildAddonHistory(db.client, GUILD, NOW)).rejects.toThrow(/loot_history/)
  })
})

describe('historyAwardedAt', () => {
  it('uses created_at on the night or the day after', () => {
    expect(historyAwardedAt('2026-12-19', '2026-12-19T21:30:00+00:00')).toBe('2026-12-19T21:30:00.000Z')
    expect(historyAwardedAt('2026-12-19', '2026-12-20T01:15:00Z')).toBe('2026-12-20T01:15:00.000Z')
  })

  it('uses midnight UTC of the night when the row was written later, or has no created_at', () => {
    expect(historyAwardedAt('2026-12-10', '2026-12-19T21:30:00Z')).toBe('2026-12-10T00:00:00.000Z')
    expect(historyAwardedAt('2026-12-10', null)).toBe('2026-12-10T00:00:00.000Z')
  })
})
