import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { RaidModeView } from '../RaidModeView'
import type { ItemRankings, LootItem, PlayerRanking } from '../BossSection'

// A need row has no boss and no Wowhead id (D-13), and a malformed row can
// carry a null boss_name or item_slot. Raid Mode's search must never throw on
// either (T-03-10-03).

vi.mock('@/app/components/ItemLink', () => ({
  default: ({ name }: { name: string }) => <span>{name}</span>,
}))

const ITEM_ROW: LootItem = {
  id: 'item-bindings',
  name: 'Qiraji Bindings of Command',
  boss_name: 'Ragnaros',
  item_slot: 'Wrist',
  wowhead_id: 20928,
}

const NEED_ROW: LootItem = {
  id: 'need-trinket-healing',
  name: 'Trinket, Healing',
  boss_name: 'Needs',
  item_slot: 'Trinket',
  wowhead_id: null,
  kind: 'need',
}

// Cast: the declared type says string, a malformed row says otherwise.
const NULL_FIELDS_ROW = {
  id: 'broken-row',
  name: 'Mystery Piece',
  boss_name: null,
  item_slot: null,
  wowhead_id: null,
} as unknown as LootItem

function tiers(items: ItemRankings[]) {
  return [{ tier: { id: 'tier-1', name: 'Molten Core', phase: 1 }, items }]
}

function search(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/search items/i), { target: { value } })
}

afterEach(cleanup)

describe('RaidModeView need rows', () => {
  it('R1: searching "heal" finds the need by its name', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([
          { item: ITEM_ROW, rankings: [] },
          { item: NEED_ROW, rankings: [] },
        ])}
        onItemClick={() => {}}
      />,
    )

    search('heal')

    expect(screen.getByText('Trinket, Healing')).toBeInTheDocument()
    expect(screen.queryByText('Qiraji Bindings of Command')).toBeNull()
  })

  it('R2: a row with a null boss_name and item_slot does not throw on any search', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([
          { item: ITEM_ROW, rankings: [] },
          { item: NULL_FIELDS_ROW, rankings: [] },
        ])}
        onItemClick={() => {}}
      />,
    )

    expect(() => search('rag')).not.toThrow()
    expect(screen.getByText('Qiraji Bindings of Command')).toBeInTheDocument()
    expect(screen.queryByText('Mystery Piece')).toBeNull()
    expect(() => search('mystery')).not.toThrow()
    expect(screen.getByText('Mystery Piece')).toBeInTheDocument()
  })
})

function raider(player_name: string, loot_score: number, overrides: Partial<PlayerRanking> = {}): PlayerRanking {
  return {
    player_name,
    class_name: 'Shaman',
    class_color: '#0070DE',
    loot_score,
    rank: 1,
    attendance_score: 5,
    role_modifier: 0,
    role_bonus: 0,
    priority_bonus: 0,
    bad_luck_bonus: 0,
    trial_penalty: 0,
    donation_bonus: 0,
    raider_bonus: 0,
    is_trial: false,
    character_id: `char-${player_name}`,
    is_eligible: true,
    ...overrides,
  } as PlayerRanking
}

describe('RaidModeView rows', () => {
  it('R3: a tie at the top is marked on every tied raider, as in Rankings', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([
          { item: ITEM_ROW, rankings: [raider('Odrin', 54), raider('Vesperine', 54), raider('Tessaly', 53)] },
        ])}
        onItemClick={() => {}}
      />,
    )

    expect(screen.getAllByText('tied')).toHaveLength(2)
    expect(screen.getByText('Tessaly').parentElement?.textContent).not.toContain('tied')
  })

  it('R4: a clear lead shows no tie mark', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([{ item: ITEM_ROW, rankings: [raider('Odrin', 54), raider('Vesperine', 50)] }])}
        onItemClick={() => {}}
      />,
    )

    expect(screen.queryByText('tied')).toBeNull()
  })

  it('R5: bosses come in kill order, not in the order they were read', () => {
    const geddon: LootItem = { ...ITEM_ROW, id: 'item-geddon', name: 'Seal of the Archmagus', boss_name: 'Baron Geddon' }
    const lucifron: LootItem = { ...ITEM_ROW, id: 'item-lucifron', name: 'Choker of Enlightenment', boss_name: 'Lucifron' }
    render(
      <RaidModeView
        sortedRaidTiers={tiers([
          { item: NEED_ROW, rankings: [] },
          { item: geddon, rankings: [] },
          { item: lucifron, rankings: [] },
        ])}
        onItemClick={() => {}}
      />,
    )

    const names = screen.getAllByRole('button').map(row => row.textContent ?? '')
    expect(names.findIndex(t => t.includes('Choker of Enlightenment')))
      .toBeLessThan(names.findIndex(t => t.includes('Seal of the Archmagus')))
    expect(names.findIndex(t => t.includes('Seal of the Archmagus')))
      .toBeLessThan(names.findIndex(t => t.includes('Trinket, Healing')))
  })

  it('R6: an ineligible raider is named, not only marked with a symbol', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([{ item: ITEM_ROW, rankings: [raider('Odrin', 54, { is_eligible: false })] }])}
        onItemClick={() => {}}
      />,
    )

    expect(screen.getByText('ineligible')).toBeInTheDocument()
  })

  it('R7: the candidate count is written once for each layout', () => {
    render(
      <RaidModeView
        sortedRaidTiers={tiers([{ item: ITEM_ROW, rankings: [raider('Odrin', 54), raider('Vesperine', 50)] }])}
        onItemClick={() => {}}
      />,
    )

    // One beside the boss on a phone (sm:hidden), one in the right column from sm up (hidden sm:block).
    expect(screen.getAllByText(/2 total/)).toHaveLength(2)
  })
})

describe('MasterSheetContent identity-keyed export and modal (source assertions)', () => {
  const source = readFileSync(
    resolve(__dirname, '../MasterSheetContent.tsx'),
    'utf8',
  )

  it('S1: fetchTierRankings reads kind item only (the Gargul import is item-only, D-14)', () => {
    const start = source.indexOf('const fetchTierRankings')
    expect(start).toBeGreaterThan(0)
    expect(source.slice(start, start + 900)).toContain(".eq('kind', 'item')")
  })

  it('S2: the Gargul history map and the candidate modal key by itemIdentityKey', () => {
    const gargul = source.slice(source.indexOf('const handleExportToGargul'))
    expect(gargul).toContain('itemIdentityKey(')
    expect(gargul).toContain('loot_item:loot_items(id, wowhead_id, kind)')
    const modal = source.slice(source.indexOf('const candidateReceivedIds'), source.indexOf('const buildGargulExport'))
    expect(modal).toContain('itemIdentityKey(')
  })
})
