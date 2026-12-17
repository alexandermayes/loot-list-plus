import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BisPasteModal } from '@/app/components/BisPasteModal'
import { placeBisItems, type BisPlacementItem } from '@/domain/loot/bis-import-placement'
import { trackClientEvent } from '@/utils/analytics/client'

vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))

const items: Array<BisPlacementItem & { name: string }> = [
  { id: 'a', name: 'Alpha Blade', wowhead_id: 1001, item_type: 'a', item_slot: 'a', allocation_cost: 1 },
  { id: 'b', name: 'Beta Ring', wowhead_id: 1002, item_type: 'b', item_slot: 'b', allocation_cost: 1 },
  { id: 'c', name: 'Council Cloak', wowhead_id: 1003, item_type: 'c', item_slot: 'c', allocation_cost: 1, is_loot_council: true },
  { id: 'a2', name: 'Second Blade', wowhead_id: 1005, item_type: 'a', item_slot: 'a', allocation_cost: 1 },
  { id: 'd', name: 'Delta Helm', wowhead_id: 1004, item_type: 'd', item_slot: 'd', allocation_cost: 1 },
]

const onApply = vi.fn()
const onClose = vi.fn()

function open(rankedCount = 0) {
  render(
    <BisPasteModal
      onClose={onClose}
      items={items}
      rankedCount={rankedCount}
      onPreview={orderedBisItemIds =>
        placeBisItems({
          orderedBisItemIds,
          lootItems: items,
          lockedPositions: {},
          currentRankings: {},
          equippedWowheadIds: new Set([1004]),
          enforceSlotRestrictions: true,
        })
      }
      onApply={onApply}
    />,
  )
}

const paste = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
const addButton = () => screen.getByRole('button', { name: 'Add to my list' })

beforeEach(() => vi.clearAllMocks())

describe('BisPasteModal', () => {
  it('shows the rank of every pasted item before anything changes, in pasted order', () => {
    open()
    expect(addButton()).toBeDisabled()

    paste('Beta Ring\nAlpha Blade')

    const rows = within(screen.getByRole('region', { name: 'Your new ranks' })).getAllByRole('listitem')
    expect(rows.map(row => row.textContent)).toEqual([
      expect.stringMatching(/^50.*Beta Ring/),
      expect.stringMatching(/^50.*Alpha Blade/),
    ])
    expect(onApply).not.toHaveBeenCalled()
  })

  it('hands over the previewed ranks and closes, and sends no item names to analytics', async () => {
    const user = userEvent.setup()
    open()
    paste('Beta Ring\nAlpha Blade\nSecret Dungeon Ring')
    await user.click(addButton())

    expect(onApply).toHaveBeenCalledWith({ '50-1': 'b', '50-2': 'a' }, 2)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(trackClientEvent).toHaveBeenCalledWith('bis_import_completed', {
      source: 'text',
      imported_count: 2,
      skipped_count: 0,
      unmatched_count: 1,
    })
  })

  it('says so when the bracket rules move an item out of the pasted order, and only then', () => {
    open()
    paste('Alpha Blade\nBeta Ring\nSecond Blade')
    expect(screen.queryByText(/bracket rules moved some items/)).not.toBeInTheDocument()

    paste('Alpha Blade\nSecond Blade\nBeta Ring')
    expect(screen.getByText(/bracket rules moved some items/)).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'Your new ranks' })).getAllByRole('listitem')
    expect(rows.map(row => row.textContent)).toEqual([
      expect.stringMatching(/^50.*Alpha Blade/),
      expect.stringMatching(/^50.*Beta Ring/),
      expect.stringMatching(/^47.*Second Blade/),
    ])
  })

  it('says why a matched item got no rank, and lists the lines it did not find', () => {
    open()
    paste('Alpha Blade\nCouncil Cloak\nDelta Helm\nSome Dungeon Ring')

    const left = screen.getByRole('region', { name: 'Left off your list' })
    expect(left).toHaveTextContent('Council Cloak: Officers hand this one out')
    expect(left).toHaveTextContent('Delta Helm: You already have it')
    expect(screen.getByRole('region', { name: 'Not found' })).toHaveTextContent('Some Dungeon Ring')
  })

  it('warns that it replaces the current list, only when there is one', () => {
    open(3)
    expect(screen.queryByText(/This replaces/)).not.toBeInTheDocument()
    paste('Alpha Blade')
    expect(screen.getByText(/This replaces the 3 items on your list now/)).toBeInTheDocument()
  })

  it('keeps the button off when nothing matches or the export is broken', () => {
    open()
    paste('Some Dungeon Ring')
    expect(screen.getByText('None of these items drop for your class in these raids.')).toBeInTheDocument()
    expect(addButton()).toBeDisabled()

    paste('{"character": ')
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON')
    expect(addButton()).toBeDisabled()
  })

  it('tells a raider that a WowSims export is in gear slot order', () => {
    open()
    paste(JSON.stringify({
      character: { name: 'Tester', level: 60, gameClass: 'Rogue', race: 'Human' },
      items: [{ name: 'Alpha Blade', id: 1001, slot: 'MAIN_HAND' }],
    }))
    expect(screen.getByText(/WowSims sorts items by gear slot/)).toBeInTheDocument()
    expect(addButton()).toBeEnabled()
  })
})
