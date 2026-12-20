import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AwardMoment, { type AwardMomentItem } from '../AwardMoment'
import { toDateString } from '@/utils/date'

const award = (over: Partial<AwardMomentItem> = {}): AwardMomentItem => ({
  id: 'award-1',
  item_name: 'Sulfuras, Hand of Ragnaros',
  wowhead_id: 17182,
  boss_name: 'Ragnaros',
  raid_tier_name: 'Molten Core',
  awarded_date: toDateString(new Date()),
  ...over,
})

describe('AwardMoment', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('names the drop, where it came from and who it went to', async () => {
    render(<AwardMoment awards={[award()]} characterName="Zev" delayMs={0} />)
    const dialog = await screen.findByRole('dialog', { name: 'This one is yours' })
    expect(dialog).toHaveTextContent('Sulfuras, Hand of Ragnaros')
    expect(dialog).toHaveTextContent('Ragnaros · Molten Core')
    expect(dialog).toHaveTextContent('Your officers awarded it to Zev. Grats!')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Loot it' })).toHaveFocus())
  })

  it('puts a whole night in one dialog', async () => {
    render(<AwardMoment awards={[award(), award({ id: 'award-2', item_name: 'Perdition’s Blade' })]} delayMs={0} />)
    expect(await screen.findByRole('dialog', { name: '2 drops, all yours' })).toHaveTextContent('awarded them to you')
  })

  it('shows a need without a link, a stand-in boss or an id', async () => {
    const need = award({ item_name: 'Trinket, Healing', wowhead_id: null, boss_name: 'Needs', raid_tier_name: 'Unknown Tier' })
    render(<AwardMoment awards={[need]} delayMs={0} />)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Trinket, Healing')
    expect(dialog).not.toHaveTextContent(/Needs|Unknown|award-1/)
    expect(dialog.querySelector('a')).toBeNull()
  })

  it('shows each award once', async () => {
    const first = render(<AwardMoment awards={[award()]} delayMs={0} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Loot it' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    first.unmount()

    vi.useFakeTimers()
    render(<AwardMoment awards={[award()]} delayMs={0} />)
    act(() => vi.advanceTimersByTime(5000))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stays away with no awards or only old ones', () => {
    vi.useFakeTimers()
    const { rerender } = render(<AwardMoment awards={[]} delayMs={0} />)
    act(() => vi.advanceTimersByTime(5000))
    rerender(<AwardMoment awards={[award({ awarded_date: '2020-01-01' })]} delayMs={0} />)
    act(() => vi.advanceTimersByTime(5000))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('waits for another dialog to close', () => {
    vi.useFakeTimers()
    const other = document.createElement('div')
    other.setAttribute('role', 'dialog')
    document.body.appendChild(other)
    render(<AwardMoment awards={[award()]} delayMs={0} />)
    act(() => vi.advanceTimersByTime(3000))
    expect(screen.queryByText('Loot it')).toBeNull()
    other.remove()
    act(() => vi.advanceTimersByTime(1100))
    expect(screen.getByText('Loot it')).toBeInTheDocument()
  })
})
