import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, within, fireEvent } from '@testing-library/react'
import { BossSection } from '../BossSection'
import type { LootItem, PlayerRanking } from '../BossSection'

// MS-23: "Why?" compares a raider with the best other raider ahead of them.
// It never compares them with their own other entry, and never pairs an
// eligible raider with one who is not, so the score dialog cannot promise a
// tie or a roll that cannot happen. Checked in the table and the phone cards.

vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/data/item-icons', () => ({ getItemIconUrl: () => null }))
vi.mock('@/data/boss-quotes', () => ({ getBossQuote: () => null }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: vi.fn() }) }))

const ITEM: LootItem = { id: 'item-bindings', name: 'Qiraji Bindings of Command', boss_name: 'Ragnaros', item_slot: 'Wrist', wowhead_id: 20928 }

function raider(player_name: string, loot_score: number, overrides: Partial<PlayerRanking> = {}): PlayerRanking {
  return {
    player_name, class_name: 'Shaman', class_color: '#0070DE', loot_score, rank: 1, attendance_score: 5,
    role_modifier: 0, role_bonus: 0, priority_bonus: 0, bad_luck_bonus: 0, trial_penalty: 0, donation_bonus: 0,
    raider_bonus: 0, is_trial: false, character_id: `char-${player_name}`, raids_attended: 4, is_eligible: true,
    ...overrides,
  }
}
const out = { is_eligible: false }

/** Every "Why?" in one view, as [whose entry, who it compares with]. */
function whys(rankings: PlayerRanking[]) {
  const onCompare = vi.fn()
  const { container } = render(
    <BossSection boss="Ragnaros" items={[{ item: ITEM, rankings }]} isCollapsed={false} onToggleCollapse={() => {}}
      activeCharacterId="char-Me" onCompare={onCompare} guildSettings={{}} />,
  )
  const views = {
    table: container.querySelector('table') as HTMLElement,
    cards: container.querySelector(`div[data-item-id="${ITEM.id}"]`) as HTMLElement,
  }
  const result: Record<string, Array<[number, string]>> = {}
  for (const [name, view] of Object.entries(views)) {
    result[name] = within(view).queryAllByText('Why?').map(why => {
      onCompare.mockClear()
      fireEvent.click(why)
      const [, user, other] = onCompare.mock.calls[0]
      return [user.loot_score, other.player_name] as [number, string]
    })
  }
  cleanup()
  return result
}

afterEach(cleanup)

describe('"Why?" on the Master Sheet (MS-23)', () => {
  it('offers no comparison when the only raider level with you is not eligible', () => {
    expect(whys([raider('Odrin', 54, out), raider('Me', 54), raider('Uther', 53)])).toEqual({ table: [], cards: [] })
  })

  it('compares a raider who is not eligible with the leader they share a score with', () => {
    expect(whys([raider('Odrin', 54), raider('Me', 54, out), raider('Uther', 53)])).toEqual({ table: [[54, 'Odrin']], cards: [[54, 'Odrin']] })
  })

  it('never compares your second entry with your first', () => {
    const same = [raider('Me', 54, { slot: 1 }), raider('Me', 54, { slot: 2 }), raider('Uther', 53)]
    expect(whys(same)).toEqual({ table: [], cards: [] })
    const split = [raider('Me', 56, { slot: 1 }), raider('Jaina', 54), raider('Me', 54, { slot: 2 })]
    expect(whys(split)).toEqual({ table: [[54, 'Jaina']], cards: [[54, 'Jaina']] })
  })

  it('skips a top scorer who is not eligible and compares with the best eligible raider', () => {
    expect(whys([raider('Odrin', 56, out), raider('Jaina', 55), raider('Me', 54)])).toEqual({ table: [[54, 'Jaina']], cards: [[54, 'Jaina']] })
  })

  it('lets both raiders in a real tie ask why, each about the other', () => {
    expect(whys([raider('Me', 54), raider('Jaina', 54), raider('Uther', 50)])).toEqual({ table: [[54, 'Jaina']], cards: [[54, 'Jaina']] })
  })

  it('still compares with the leader in the ordinary case', () => {
    expect(whys([raider('Odrin', 56), raider('Jaina', 55), raider('Me', 54)])).toEqual({ table: [[54, 'Odrin']], cards: [[54, 'Odrin']] })
  })
})
