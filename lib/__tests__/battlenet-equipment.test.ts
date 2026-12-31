// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { toEquippedItemRows, type BattlenetEquippedItem } from '@/lib/battlenet-equipment'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))

const helm = (extra: Partial<BattlenetEquippedItem> = {}): BattlenetEquippedItem =>
  ({ slot: { type: 'HEAD' }, item: { id: 101 }, name: 'Test Helm', ...extra })
const row = (item: BattlenetEquippedItem, levels: [number, number][] = []) =>
  toEquippedItemRows('char-1', [item], new Map(levels))[0]

describe('toEquippedItemRows', () => {
  it('builds a full row', () => {
    const item = helm({ enchantments: [{ enchantment_id: 7 }], sockets: [{ item: { id: 8 } }, {}] })
    expect(row(item, [[101, 372]])).toEqual({
      character_id: 'char-1', slot: 'Head', wowhead_id: 101, item_name: 'Test Helm',
      enchant_id: 7, gem_ids: [8], item_level: 372,
    })
  })

  it.each([
    ['plain text', 'Test Helm', 'Test Helm'],
    ['every locale', { es_MX: 'Yelmo', en_US: 'Test Helm' }, 'Test Helm'],
    ['one other locale', { es_MX: 'Yelmo' }, 'Yelmo'],
    ['no name', undefined, null],
  ])('reads a name sent as %s', (_label, name, expected) => {
    expect(row(helm({ name: name as BattlenetEquippedItem['name'] })).item_name).toBe(expected)
  })

  it('keeps the item when nothing else is known about it', () => {
    expect(row(helm())).toMatchObject({ wowhead_id: 101, enchant_id: null, gem_ids: null, item_level: null })
  })

  it('takes the profile level over the base level', () => {
    expect(row(helm({ level: { value: 380 } }), [[101, 372]]).item_level).toBe(380)
  })

  it('skips slots we do not track', () => {
    expect(toEquippedItemRows('char-1', [{ ...helm(), slot: { type: 'KEYRING' } }], new Map())).toEqual([])
  })
})
