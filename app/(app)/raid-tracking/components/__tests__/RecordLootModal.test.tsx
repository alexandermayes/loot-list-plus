import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RecordLootModal } from '../RecordLootModal'
import type { RecordLootOutcome } from '../record-loot'
import type { AttendanceStatus, LootItem, Member } from '../types'

// RecordLootModal is how an officer records a drop on a raid day: the boss,
// the item and who got it. What matters:
// - Nothing is sent until an item and a raider are both picked
// - The boss narrows the item list
// - Raiders who were in the raid are listed first
// - After a save the modal stays open with the boss kept, for the next drop
// - A duplicate asks before recording a second copy, then sends that copy
// - A failure shows its message and keeps the picks

const alice: Member = {
  character_id: 'char-alice',
  user_id: 'user-alice',
  character_name: 'Alice',
  class_name: 'Paladin',
  class_color: '#f48cba',
  role: 'Officer',
}
const bob: Member = {
  character_id: 'char-bob',
  user_id: 'user-bob',
  character_name: 'Bob',
  class_name: 'Warrior',
  class_color: '#c69b6d',
  role: 'Raider',
}

const blade: LootItem = { id: 'item-blade', name: "Perdition's Blade", wowhead_id: 18816, boss_name: 'Ragnaros', raid_tier_id: 't1' }
const band: LootItem = { id: 'item-band', name: 'Band of Sulfuras', wowhead_id: 19138, boss_name: 'Ragnaros', raid_tier_id: 't1' }
const mageblade: LootItem = { id: 'item-mage', name: 'Azuresong Mageblade', wowhead_id: 17103, boss_name: 'Golemagg the Incinerator', raid_tier_id: 't1' }

const attended: AttendanceStatus = {
  signed_up: false,
  attended: true,
  no_call_no_show: false,
  was_late: false,
  was_benched: false,
}

const target = { raidId: 'raid-1', date: '2026-12-17' }

function renderModal(overrides: Partial<React.ComponentProps<typeof RecordLootModal>> = {}) {
  const onRecord = vi.fn<(input: unknown) => Promise<RecordLootOutcome>>().mockResolvedValue({ kind: 'recorded' })
  const onClose = vi.fn()
  render(
    <RecordLootModal
      target={target}
      lootItems={[blade, band, mageblade]}
      members={[alice, bob]}
      attendanceMap={{ 'char-bob': attended }}
      onClose={onClose}
      onRecord={onRecord}
      {...overrides}
    />
  )
  return { onRecord, onClose }
}

describe('RecordLootModal', () => {
  it('names the raid day and keeps Record loot disabled until an item and a raider are picked', async () => {
    const user = userEvent.setup()
    renderModal()

    expect(screen.getByRole('dialog')).toHaveTextContent('Thursday, December 17')
    const save = screen.getByRole('button', { name: 'Record loot' })
    expect(save).toBeDisabled()

    await user.click(screen.getByRole('option', { name: /Perdition's Blade/ }))
    expect(save).toBeDisabled()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    expect(save).toBeEnabled()
  })

  it('the boss narrows the item list', async () => {
    const user = userEvent.setup()
    renderModal()

    const items = screen.getByRole('listbox', { name: 'Items' })
    expect(within(items).getAllByRole('option')).toHaveLength(3)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Boss' }), 'Ragnaros')
    expect(within(items).getAllByRole('option').map((o) => o.textContent)).toEqual([
      "Perdition's Blade",
      'Band of Sulfuras',
    ])
  })

  it('the search narrows the item list', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByRole('textbox', { name: 'Item' }), 'mageblade')
    const items = screen.getByRole('listbox', { name: 'Items' })
    expect(within(items).getAllByRole('option')).toHaveLength(1)
    expect(within(items).getByRole('option', { name: /Azuresong Mageblade/ })).toBeInTheDocument()
  })

  it('lists raiders who were in the raid first', () => {
    renderModal()

    const groups = within(screen.getByRole('combobox', { name: 'Who got it' })).getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('label'))).toEqual(['In this raid', 'Everyone else'])
    expect(within(groups[0]).getByRole('option', { name: 'Bob (Warrior)' })).toBeInTheDocument()
    expect(within(groups[1]).getByRole('option', { name: 'Alice (Paladin)' })).toBeInTheDocument()
  })

  it('records the picked item for the picked raider, then stays open with the boss kept', async () => {
    const user = userEvent.setup()
    const { onRecord, onClose } = renderModal()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Boss' }), 'Ragnaros')
    await user.click(screen.getByRole('option', { name: /Band of Sulfuras/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      raidId: 'raid-1',
      date: '2026-12-17',
      item: band,
      member: bob,
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(await screen.findByText(/Recorded just now \(1\)/)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Boss' })).toHaveValue('Ragnaros')
    expect(screen.getByRole('combobox', { name: 'Who got it' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Record loot' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })

  it("says whose raid day a drop was saved to when it is not this one", async () => {
    const user = userEvent.setup()
    renderModal({ onRecord: vi.fn().mockResolvedValue({ kind: 'recorded', savedTo: 'Team Two' }) })

    await user.click(screen.getByRole('option', { name: /Band of Sulfuras/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    expect(await screen.findByText("Saved to Team Two's raid day, not this one")).toBeInTheDocument()
  })

  it('a search that hides the picked item drops the pick', async () => {
    const user = userEvent.setup()
    const { onRecord } = renderModal()

    await user.click(screen.getByRole('option', { name: /Band of Sulfuras/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    const search = screen.getByRole('textbox', { name: 'Item' })
    await user.type(search, 'band')
    expect(screen.getByRole('option', { name: /Band of Sulfuras/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Record loot' })).toBeEnabled()

    await user.clear(search)
    await user.type(search, 'blade')
    expect(screen.getByRole('button', { name: 'Record loot' })).toBeDisabled()
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('locks the picks while a save runs, so its answer is about them', async () => {
    const user = userEvent.setup()
    let answer: (outcome: RecordLootOutcome) => void = () => {}
    renderModal({ onRecord: () => new Promise<RecordLootOutcome>((resolve) => { answer = resolve }) })

    await user.click(screen.getByRole('option', { name: /Band of Sulfuras/ }))
    const raider = screen.getByRole('combobox', { name: 'Who got it' })
    await user.selectOptions(raider, 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    const fields = () => [
      screen.getByRole('combobox', { name: 'Boss' }),
      screen.getByRole('textbox', { name: 'Item' }),
      raider,
      ...within(screen.getByRole('listbox', { name: 'Items' })).getAllByRole('option'),
    ]
    for (const field of fields()) expect(field).toBeDisabled()

    answer({ kind: 'duplicate', nextAwardCopy: 2 })
    expect(await screen.findByText(/Bob already has Band of Sulfuras/)).toBeInTheDocument()
    for (const field of fields()) expect(field).toBeEnabled()
  })

  it('a duplicate asks first, then records the next copy', async () => {
    const user = userEvent.setup()
    const onRecord = vi
      .fn<(input: unknown) => Promise<RecordLootOutcome>>()
      .mockResolvedValueOnce({ kind: 'duplicate', nextAwardCopy: 2 })
      .mockResolvedValueOnce({ kind: 'recorded' })
    renderModal({ onRecord })

    await user.click(screen.getByRole('option', { name: /Perdition's Blade/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    expect(await screen.findByText(/Bob already has Perdition's Blade from this raid/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Record another copy' }))

    expect(onRecord).toHaveBeenCalledTimes(2)
    expect(onRecord).toHaveBeenLastCalledWith({
      raidId: 'raid-1',
      date: '2026-12-17',
      item: blade,
      member: bob,
      awardCopy: 2,
    })
    expect(await screen.findByText(/Recorded just now \(1\)/)).toBeInTheDocument()
  })

  it('changing the raider drops the pending second copy', async () => {
    const user = userEvent.setup()
    const onRecord = vi
      .fn<(input: unknown) => Promise<RecordLootOutcome>>()
      .mockResolvedValueOnce({ kind: 'duplicate', nextAwardCopy: 2 })
      .mockResolvedValueOnce({ kind: 'recorded' })
    renderModal({ onRecord })

    await user.click(screen.getByRole('option', { name: /Perdition's Blade/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))
    await screen.findByRole('button', { name: 'Record another copy' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-alice')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    expect(onRecord).toHaveBeenLastCalledWith({
      raidId: 'raid-1',
      date: '2026-12-17',
      item: blade,
      member: alice,
    })
  })

  it('a failure shows its message and keeps the picks', async () => {
    const user = userEvent.setup()
    const onRecord = vi
      .fn<(input: unknown) => Promise<RecordLootOutcome>>()
      .mockResolvedValue({ kind: 'failed', message: 'Insufficient permissions' })
    renderModal({ onRecord })

    await user.click(screen.getByRole('option', { name: /Perdition's Blade/ }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who got it' }), 'char-bob')
    await user.click(screen.getByRole('button', { name: 'Record loot' }))

    expect(await screen.findByText('Insufficient permissions')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Who got it' })).toHaveValue('char-bob')
    expect(screen.getByRole('option', { name: /Perdition's Blade/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText(/Recorded just now/)).not.toBeInTheDocument()
  })

  it('says so when the expansion has no loot tables', () => {
    renderModal({ lootItems: [] })
    expect(screen.getByText('No loot tables yet')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Boss' })).not.toBeInTheDocument()
  })

  it('Cancel closes without recording', async () => {
    const user = userEvent.setup()
    const { onRecord, onClose } = renderModal()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onRecord).not.toHaveBeenCalled()
  })
})
