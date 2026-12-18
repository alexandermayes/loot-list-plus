import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Modal, ModalBody } from '@/components/ui/modal'
import MultiSelectDropdown from '../MultiSelectDropdown'

const OPTIONS = [{ id: 'mage', label: 'Arcane Mage' }, { id: 'priest', label: 'Holy Priest' }]

describe('MultiSelectDropdown inside a dialog', () => {
  it('Escape closes the list first and gives focus back, then closes the dialog', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose}>
        <ModalBody>
          <MultiSelectDropdown
            placeholder="Any spec"
            selectedIds={new Set()}
            options={OPTIONS}
            onAdd={vi.fn()}
            onRemove={vi.fn()}
            onClear={vi.fn()}
            getDisplayName={id => id}
          />
        </ModalBody>
      </Modal>,
    )
    const trigger = screen.getByRole('button', { name: 'Any spec' })
    await user.click(trigger)
    expect(screen.getByPlaceholderText('Search specs...')).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByPlaceholderText('Search specs...')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(trigger).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
