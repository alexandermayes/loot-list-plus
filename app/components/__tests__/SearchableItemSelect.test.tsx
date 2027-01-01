import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchableItemSelect from '../SearchableItemSelect'

// Isolate the select from the wowhead tooltip side-effect and the
// icon-loading ItemLink (which needs ExpansionDataContext).
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: () => {} }))
vi.mock('../ItemLink', () => ({
  default: ({ name }: { name: string }) => <span>{name}</span>,
}))

const ITEMS = [
  { id: 'i1', name: 'Locked Item', boss_name: 'Test Boss', wowhead_id: 1 },
  { id: 'i2', name: 'Other Item', boss_name: 'Test Boss', wowhead_id: 2 },
]

const TITLE = 'Awarded from this rank on Oct 24, 2026. Locked for this tier.'

describe('SearchableItemSelect lockedTitle', () => {
  it('renders no remove or clear button and shows the lock icon with the title', () => {
    render(<SearchableItemSelect items={ITEMS} value="i1" onChange={vi.fn()} readOnly onRemove={vi.fn()} lockedTitle={TITLE} />)

    expect(screen.queryByRole('button', { name: 'Remove from list' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear selection' })).toBeNull()
    const icon = screen.getByRole('img', { name: 'Locked rank' })
    expect(icon.getAttribute('title')).toBe(TITLE)
  })

  it('opens no listbox when the locked cell is clicked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="i1" onChange={onChange} lockedTitle={TITLE} />)

    await user.click(screen.getByRole('combobox'))

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps the Remove from list button for readOnly with onRemove when no lock title is set', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="i1" onChange={vi.fn()} readOnly onRemove={onRemove} />)

    await user.click(screen.getByRole('button', { name: 'Remove from list' }))

    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('img', { name: 'Locked rank' })).toBeNull()
  })
})

describe('SearchableItemSelect keyboard', () => {
  it('selects an item with the keyboard and gives focus back to the field', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="" onChange={onChange} mobile />)

    screen.getByRole('combobox').focus()
    await user.keyboard('{Enter}')
    screen.getByRole('button', { name: /Other Item/ }).focus()
    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('i2')
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('selects on a press in the full-screen list, which sits outside the field', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="" onChange={onChange} mobile />)

    await user.click(screen.getByRole('combobox'))
    await new Promise(resolve => setTimeout(resolve, 5))
    await user.click(screen.getByRole('button', { name: /Other Item/ }))

    expect(onChange).toHaveBeenCalledWith('i2')
  })

  it('clears with Enter on the clear button without opening the list', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="i1" onChange={onChange} />)

    screen.getByRole('button', { name: 'Clear selection' }).focus()
    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('')
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on Escape and marks the key as handled, so a dialog around it stays open', async () => {
    const user = userEvent.setup()
    let handled: boolean | undefined
    const onKeyDown = (e: KeyboardEvent) => { handled = e.defaultPrevented }
    document.addEventListener('keydown', onKeyDown)
    render(<SearchableItemSelect items={ITEMS} value="" onChange={vi.fn()} mobile />)

    await user.click(screen.getByRole('combobox'))
    await user.keyboard('{Escape}')
    document.removeEventListener('keydown', onKeyDown)

    expect(handled).toBe(true)
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
  })
})

describe('SearchableItemSelect listed items (GH #594)', () => {
  it('lets the raider pick an item already on the list and tags it "On list"', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="" onChange={onChange} listed={new Set(['i2'])} mobile />)

    await user.click(screen.getByRole('combobox'))
    await new Promise(resolve => setTimeout(resolve, 5))
    const option = screen.getByRole('button', { name: /Other Item/ })

    expect(option.hasAttribute('disabled')).toBe(false)
    expect(option.textContent).toContain('On list')
    await user.click(option)
    expect(onChange).toHaveBeenCalledWith('i2')
  })

  it('shows no "On list" tag on the item already in this slot', async () => {
    const user = userEvent.setup()
    render(<SearchableItemSelect items={ITEMS} value="i2" currentValue="i2" onChange={vi.fn()} listed={new Set(['i2'])} mobile />)

    await user.click(screen.getByRole('combobox'))
    await new Promise(resolve => setTimeout(resolve, 5))

    expect(screen.queryByText('On list')).toBeNull()
  })

  it('still refuses an item passed as disabled', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchableItemSelect items={ITEMS} value="" onChange={onChange} disabled={new Set(['i2'])} mobile />)

    await user.click(screen.getByRole('combobox'))
    await new Promise(resolve => setTimeout(resolve, 5))
    const option = screen.getByRole('button', { name: /Other Item/ })

    expect(option.hasAttribute('disabled')).toBe(true)
    await user.click(option)
    expect(onChange).not.toHaveBeenCalled()
  })
})
