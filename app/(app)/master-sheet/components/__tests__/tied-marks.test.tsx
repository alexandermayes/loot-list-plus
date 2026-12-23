import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { BossSection } from '../BossSection'
import { RaidModeView } from '../RaidModeView'
import { ItemCandidateModal } from '../ItemCandidateModal'
import type { LootItem, PlayerRanking } from '../BossSection'

// MS-09: Rankings (table and phone cards), Raid mode and the candidate dialog
// must name the same tied raiders, and give them the same places, for the same
// data. Each case runs in all of them, so a rule changed in one view only fails
// here. The mark is for eligible raiders; the place goes by score alone.

vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/data/item-icons', () => ({ getItemIconUrl: () => null }))
vi.mock('@/data/boss-quotes', () => ({ getBossQuote: () => null }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: vi.fn() }) }))

const ITEM: LootItem = {
  id: 'item-bindings',
  name: 'Qiraji Bindings of Command',
  boss_name: 'Ragnaros',
  item_slot: 'Wrist',
  wowhead_id: 20928,
}

const TITLE = 'Tied score: /roll to decide!'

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
    raids_attended: 4,
    is_eligible: true,
    ...overrides,
  }
}

const out = { is_eligible: false }

/** Each case lists the rankings best first, the raiders to mark and the place of each row. */
const CASES: Array<{ name: string; rankings: PlayerRanking[]; tied: string[]; places: number[] }> = [
  { name: 'two eligible raiders share the top score', rankings: [raider('Odrin', 54), raider('Jaina', 54), raider('Uther', 53)], tied: ['Odrin', 'Jaina'], places: [1, 1, 3] },
  { name: 'a raider who is not eligible does not cause a tie', rankings: [raider('Odrin', 54, out), raider('Jaina', 54), raider('Uther', 53)], tied: [], places: [1, 1, 3] },
  { name: 'nor does one listed second', rankings: [raider('Odrin', 54), raider('Jaina', 54, out), raider('Uther', 53)], tied: [], places: [1, 1, 3] },
  { name: 'nor gets the mark when two others tie with them', rankings: [raider('Odrin', 54), raider('Jaina', 54, out), raider('Uther', 54)], tied: ['Odrin', 'Uther'], places: [1, 1, 1] },
  { name: 'two eligible raiders tie below a top scorer who is not eligible', rankings: [raider('Odrin', 56, out), raider('Jaina', 54), raider('Uther', 54)], tied: ['Jaina', 'Uther'], places: [1, 2, 2] },
  { name: 'two raiders who are not eligible do not tie', rankings: [raider('Odrin', 54, out), raider('Jaina', 54, out), raider('Uther', 53)], tied: [], places: [1, 1, 3] },
  { name: 'one raider with two equal entries does not tie with themselves', rankings: [raider('Odrin', 54, { slot: 1 }), raider('Odrin', 54, { slot: 2 }), raider('Uther', 53)], tied: [], places: [1, 1, 3] },
  { name: 'a tie further down is not a tie for the item', rankings: [raider('Odrin', 56), raider('Jaina', 54), raider('Uther', 54)], tied: [], places: [1, 2, 2] },
  { name: 'scores that differ only by rounding noise tie', rankings: [raider('Odrin', 54.1 + 0.2), raider('Jaina', 54.3), raider('Uther', 53)], tied: ['Odrin', 'Jaina'], places: [1, 1, 3] },
  { name: 'nobody shares a score', rankings: [raider('Odrin', 56), raider('Jaina', 54), raider('Uther', 53)], tied: [], places: [1, 2, 3] },
  { name: 'a tie that runs past the top three', rankings: [raider('Odrin', 56), raider('Jaina', 55), raider('Uther', 54), raider('Rexxar', 54), raider('Thrall', 50)], tied: [], places: [1, 2, 3, 3, 5] },
]

const NAMES = ['Odrin', 'Jaina', 'Uther', 'Rexxar', 'Thrall']
/** The raider's name in the same cell as a mark. */
const nameBeside = (mark: HTMLElement, cell: string) => {
  const text = mark.closest(cell)?.textContent ?? ''
  return NAMES.find(n => text.includes(n))
}

function rankingsView(rankings: PlayerRanking[]) {
  const { container } = render(
    <BossSection boss="Ragnaros" items={[{ item: ITEM, rankings }]} isCollapsed={false} onToggleCollapse={() => {}} isOfficer guildSettings={{}} />,
  )
  const table = container.querySelector('table') as HTMLElement
  const cards = container.querySelector(`div[data-item-id="${ITEM.id}"]`) as HTMLElement
  // The table always has at least five columns; the rest are empty cells.
  const cells = [...table.querySelectorAll('tbody td')].slice(2, 2 + rankings.length)
  const headers = [...table.querySelectorAll('thead th')].slice(2, 2 + rankings.length).map(h => h.textContent)
  return {
    headers,
    // A cell names its place only when that is not its column's number.
    tablePlaces: cells.map((cell, i) => Number(cell.querySelector('[aria-hidden="true"]')?.textContent?.slice(1) ?? i + 1)),
    tableSpoken: cells.map(cell => cell.querySelector('.sr-only')?.textContent ?? null),
    cardPlaces: [...cards.querySelectorAll('.items-baseline')].map(e => Number(e.firstElementChild?.textContent?.slice(1))),
    table: within(table).queryAllByText('tied').map(m => nameBeside(m, 'td')),
    hover: within(table).queryAllByTitle(TITLE).map(m => nameBeside(m, 'td')),
    cards: within(cards).queryAllByText('tied').map(m => nameBeside(m, '.items-baseline')),
  }
}

function raidMode(rankings: PlayerRanking[]) {
  render(
    <RaidModeView sortedRaidTiers={[{ tier: { id: 'tier-1', name: 'Molten Core', phase: 1 }, items: [{ item: ITEM, rankings }] }]} onItemClick={() => {}} />,
  )
  return {
    tied: screen.queryAllByText('tied').map(m => nameBeside(m, '.items-baseline')),
    places: [...document.querySelectorAll('.items-baseline')].map(e => Number(e.firstElementChild?.textContent?.slice(1))),
  }
}

function dialog(rankings: PlayerRanking[]) {
  render(
    <ItemCandidateModal open onClose={() => {}} item={ITEM} rankings={rankings} priority={null} receivedCharacterIds={new Set()} guildSettings={{}} guildId="guild-1" isOfficer awardRaid={{ id: 'ev-1', guessed: false }} onAwardComplete={() => {}} />,
  )
  const names = screen.queryByText(/-way tie at/)?.parentElement?.nextElementSibling
  return {
    tied: NAMES.filter(n => names?.textContent?.includes(n)),
    places: screen.getAllByRole('row').slice(1).map(row => Number(row.querySelector('td')?.textContent)),
  }
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [], characters: {} }) } as Response)))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ties agree in every view (MS-09)', () => {
  it.each(CASES)('$name', ({ rankings, tied, places }) => {
    expect(rankingsView(rankings)).toEqual({
      table: tied,
      hover: tied,
      cards: tied,
      headers: places.map((_, i) => `#${i + 1}`),
      tablePlaces: places,
      tableSpoken: places.map((place, i) => (place === i + 1 ? null : `shares place ${place}, score `)),
      cardPlaces: places,
    })
    cleanup()
    expect(raidMode(rankings)).toEqual({ tied, places: places.slice(0, 3) })
    cleanup()
    expect(dialog(rankings)).toEqual({ tied, places })
  })
})
