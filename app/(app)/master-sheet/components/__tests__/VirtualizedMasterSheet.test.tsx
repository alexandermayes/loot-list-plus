import { describe, it, expect, vi, afterEach } from 'vitest'
import { createRef, useState } from 'react'
import { act, render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VirtualizedMasterSheet, type MasterSheetHandle } from '../VirtualizedMasterSheet'
import type { ItemRankings, PlayerRanking } from '../BossSection'

// The sheet renders plainly below ten flattened sections (one raid header plus
// its bosses) and through the window virtualizer from ten up. Both paths have
// to give officers the same clickable rows.

vi.mock('@/app/components/ItemLink', () => ({
  default: ({ name, onClick }: { name: string; onClick?: React.MouseEventHandler }) => (
    <a href="#item" onClick={onClick}>{name}</a>
  ),
}))
vi.mock('@/data/boss-quotes', () => ({ getBossQuote: () => null }))

const RANKING: PlayerRanking = {
  player_name: 'Thrall',
  class_name: 'Shaman',
  class_color: '#0070DE',
  loot_score: 42,
  rank: 38,
  attendance_score: 4,
  role_modifier: 0,
  role_bonus: 0,
  priority_bonus: 0,
  bad_luck_bonus: 0,
  trial_penalty: 0,
  donation_bonus: 0,
  raider_bonus: 0,
  is_trial: false,
  character_id: 'char-thrall',
  raids_attended: 8,
  is_eligible: true,
}

/** One raid whose flattened list has exactly `sections` entries: 1 header + bosses. */
function sheet(sections: number) {
  const items: ItemRankings[] = Array.from({ length: sections - 1 }, (_, i) => ({
    item: { id: `item-${i}`, name: `Relic ${i}`, boss_name: `Boss ${i}`, item_slot: 'Neck', wowhead_id: 1000 + i },
    rankings: [RANKING],
  }))
  return [{ tier: { id: 'tier-1', name: 'Molten Core', phase: 1 }, items }]
}

function renderSheet(sections: number, isOfficer: boolean) {
  const onItemClick = vi.fn()
  render(
    <VirtualizedMasterSheet
      sortedRaidTiers={sheet(sections)}
      collapsedRaidTiers={new Set()}
      collapsedBosses={new Set()}
      onToggleRaidTierCollapse={() => {}}
      onToggleBossCollapse={() => {}}
      isOfficer={isOfficer}
      onItemClick={isOfficer ? onItemClick : undefined}
      game="classic"
    />,
  )
  return onItemClick
}

describe('VirtualizedMasterSheet rows on short and long sheets', () => {
  afterEach(cleanup)

  it.each([9, 10])('opens the candidates when an officer clicks a row with %i sections', async sections => {
    const onItemClick = renderSheet(sections, true)
    const row = screen.getAllByText('Relic 0').map(el => el.closest('tr')).find(Boolean)
    if (!row) throw new Error('no table row rendered')
    await userEvent.click(row)
    expect(onItemClick).toHaveBeenCalledTimes(1)
    expect(onItemClick.mock.calls[0][0]).toMatchObject({ id: 'item-0' })
  })

  it.each([9, 10])('opens the candidates from the phone card with %i sections', async sections => {
    const onItemClick = renderSheet(sections, true)
    const card = screen.getAllByText('Relic 0').find(el => !el.closest('tr'))
    if (!card) throw new Error('no phone card rendered')
    await userEvent.click(card)
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it.each([9, 10])('opens the candidates once from anywhere on the phone card with %i sections', async sections => {
    const onItemClick = renderSheet(sections, true)
    const card = document.querySelector<HTMLElement>('div[data-item-id="item-0"]')
    if (!card) throw new Error('no phone card rendered')
    await userEvent.click(card)
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it.each([9, 10])('gives a raider no officer click target with %i sections', sections => {
    renderSheet(sections, false)
    const row = screen.getAllByText('Relic 0').map(el => el.closest('tr')).find(Boolean)
    expect(row?.className).not.toContain('cursor-pointer')
  })
})

describe('VirtualizedMasterSheet jumps', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  function Harness({ sections, handle }: { sections: number; handle: React.Ref<MasterSheetHandle> }) {
    const [tiers, setTiers] = useState(new Set(['tier-1']))
    const [bosses, setBosses] = useState(new Set(['Boss 2']))
    return (
      <VirtualizedMasterSheet
        ref={handle}
        sortedRaidTiers={sheet(sections)}
        collapsedRaidTiers={tiers}
        collapsedBosses={bosses}
        onToggleRaidTierCollapse={() => setTiers(new Set())}
        onToggleBossCollapse={() => setBosses(new Set())}
        game="classic"
      />
    )
  }

  it.each([9, 10])('opens a collapsed raid and brings the boss into view with %i sections', async sections => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = function () { scrolled.push(this) }
    window.scrollTo = vi.fn() as never
    const handle = createRef<MasterSheetHandle>()
    render(<Harness sections={sections} handle={handle} />)
    expect(screen.queryByText('Boss 2')).not.toBeInTheDocument()
    act(() => handle.current?.scrollToBoss('Boss 2'))
    await waitFor(() => expect(scrolled).toHaveLength(1))
    expect(scrolled[0]).toHaveTextContent('Boss 2')
    expect(screen.getByText('Boss 2').closest('button')).toHaveFocus()
  })

  it.each([9, 10])('opens the raid and boss for a linked item with %i sections', async sections => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = function () { scrolled.push(this) }
    window.scrollTo = vi.fn() as never
    // jsdom has no layout, so every element reports itself as visible here.
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as never)
    const handle = createRef<MasterSheetHandle>()
    render(<Harness sections={sections} handle={handle} />)
    act(() => handle.current?.scrollToItem('item-2'))
    await waitFor(() => expect(scrolled).toHaveLength(1))
    expect((scrolled[0] as HTMLElement).dataset.itemId).toBe('item-2')
  })
})
