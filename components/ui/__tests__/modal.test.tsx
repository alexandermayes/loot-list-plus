import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
} from '../modal'

describe('Modal', () => {
  it('renders as an ARIA dialog whose aria-labelledby resolves to the ModalTitle id', () => {
    render(
      <Modal open={true} onClose={() => {}}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <button>Only button</button>
        </ModalBody>
      </Modal>
    )

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    const title = screen.getByText('Modal heading')
    const labelledBy = dialog.getAttribute('aria-labelledby')
    expect(labelledBy).toBeTruthy()
    expect(title).toHaveAttribute('id', labelledBy as string)
  })

  it('moves focus to the first focusable descendant on mount, with no manual .focus() call', () => {
    render(
      <Modal open={true} onClose={() => {}}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <button>Only button</button>
        </ModalBody>
      </Modal>
    )

    expect(screen.getByRole('button', { name: 'Only button' })).toHaveFocus()
  })

  it('pressing Escape while open calls onClose exactly once', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Modal open={true} onClose={onClose}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <button>Only button</button>
        </ModalBody>
      </Modal>
    )

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('returns focus to the trigger button after closing', async () => {
    const user = userEvent.setup()

    function Wrapper() {
      const [open, setOpen] = useState(false)
      return (
        <div>
          <button onClick={() => setOpen(true)}>Open modal</button>
          <Modal open={open} onClose={() => setOpen(false)}>
            <ModalHeader showCloseButton={false}>
              <ModalTitle>Modal heading</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <button onClick={() => setOpen(false)}>Close</button>
            </ModalBody>
          </Modal>
        </div>
      )
    }

    render(<Wrapper />)

    const trigger = screen.getByRole('button', { name: 'Open modal' })
    await user.click(trigger)

    const closeButton = await screen.findByRole('button', { name: 'Close' })
    await user.click(closeButton)

    // The Modal unmounts TRANSITION_MS after `open` flips false (exit
    // animation), and focus restoration is tied to that unmount — so wait
    // for it rather than asserting synchronously.
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('Tab wraps forward from the last focusable element to the first, and Shift+Tab wraps backward', async () => {
    const user = userEvent.setup()
    render(
      <Modal open={true} onClose={() => {}}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <button>First</button>
          <button>Last</button>
        </ModalBody>
      </Modal>
    )

    const first = screen.getByRole('button', { name: 'First' })
    const last = screen.getByRole('button', { name: 'Last' })

    // Initial focus lands on the first focusable descendant (Task 1, step 9).
    expect(first).toHaveFocus()

    await user.tab()
    expect(last).toHaveFocus()

    await user.tab()
    expect(first).toHaveFocus()

    await user.tab({ shift: true })
    expect(last).toHaveFocus()
  })

  it('D-04: only the topmost of two simultaneously-open Modals traps focus and handles Escape', async () => {
    const user = userEvent.setup()
    const onCloseA = vi.fn()
    const onCloseB = vi.fn()

    render(
      <>
        <Modal open={true} onClose={onCloseA} zIndex={50}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal A</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button A</button>
          </ModalBody>
        </Modal>
        <Modal open={true} onClose={onCloseB} zIndex={100}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal B</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button B</button>
          </ModalBody>
        </Modal>
      </>
    )

    // Static dialog semantics apply to every open Modal, not only the
    // topmost one.
    const dialogs = screen.getAllByRole('dialog')
    expect(dialogs).toHaveLength(2)
    dialogs.forEach((dialog) => {
      expect(dialog).toHaveAttribute('aria-modal', 'true')
    })

    // Only the higher-zIndex Modal (B) is topmost, so it — not A — traps focus.
    expect(screen.getByRole('button', { name: 'Button B' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(onCloseB).toHaveBeenCalledOnce()
    expect(onCloseA).not.toHaveBeenCalled()
  })

  it('D-04 (same zIndex): when two simultaneously-open Modals share the default zIndex, the later-mounted one is topmost, not the first-registered one', async () => {
    const user = userEvent.setup()
    const onCloseA = vi.fn()
    const onCloseB = vi.fn()

    render(
      <>
        {/* Neither Modal passes an explicit zIndex, so both use the shared
            default (50) — the realistic case, e.g. a Modal that opens its
            own confirm-modal dialog via useConfirm(). */}
        <Modal open={true} onClose={onCloseA}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal A</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button A</button>
          </ModalBody>
        </Modal>
        <Modal open={true} onClose={onCloseB}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal B</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button B</button>
          </ModalBody>
        </Modal>
      </>
    )

    const dialogs = screen.getAllByRole('dialog')
    expect(dialogs).toHaveLength(2)

    // B was registered second at the same (default) zIndex, so it — not A —
    // must be treated as topmost: it traps focus and owns the Escape handler.
    expect(screen.getByRole('button', { name: 'Button B' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(onCloseB).toHaveBeenCalledOnce()
    expect(onCloseA).not.toHaveBeenCalled()
  })

  it('forwards aria-describedby to the dialog element when passed, and omits it otherwise', () => {
    const { rerender } = render(
      <Modal open={true} onClose={() => {}} aria-describedby="modal-description">
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody id="modal-description">Body copy</ModalBody>
      </Modal>
    )

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-describedby', 'modal-description')
    expect(dialog).toHaveAccessibleDescription('Body copy')

    rerender(
      <Modal open={true} onClose={() => {}}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody id="modal-description">Body copy</ModalBody>
      </Modal>
    )

    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby')
  })

  it('makes everything outside the dialog inert while open and releases it on close', async () => {
    const user = userEvent.setup()

    function Wrapper() {
      const [open, setOpen] = useState(false)
      return (
        <div>
          <button onClick={() => setOpen(true)}>Open modal</button>
          <Modal open={open} onClose={() => setOpen(false)}>
            <ModalHeader showCloseButton={false}>
              <ModalTitle>Modal heading</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <button onClick={() => setOpen(false)}>Close</button>
            </ModalBody>
          </Modal>
        </div>
      )
    }

    const { container } = render(<Wrapper />)

    // Testing Library's container is a direct child of document.body, exactly
    // like the Next app root the Modal portals beside, so it stands in for
    // "the page behind the dialog" (GH #304). Assert on the attribute, not the
    // .inert property: jsdom does not reflect the property.
    const trigger = screen.getByRole('button', { name: 'Open modal' })
    expect(container).not.toHaveAttribute('inert')

    await user.click(trigger)
    const dialog = await screen.findByRole('dialog')
    // The effect waits for the modal-stack registration re-render, so it is
    // not synchronous with the dialog appearing.
    await waitFor(() => expect(container).toHaveAttribute('inert'))
    expect(dialog.closest('[inert]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(container).not.toHaveAttribute('inert'))
    // Focus returns in its own effect cleanup, so wait for it too.
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('with two Modals open, only the lower one sits in an inert subtree', async () => {
    render(
      <>
        <Modal open={true} onClose={() => {}} zIndex={50}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal A</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button A</button>
          </ModalBody>
        </Modal>
        <Modal open={true} onClose={() => {}} zIndex={100}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal B</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Button B</button>
          </ModalBody>
        </Modal>
      </>
    )

    // @testing-library/dom does not treat inert elements as inaccessible, so
    // getByRole still finds the lower dialog. If a future upgrade changes
    // that, switch this lookup to { hidden: true }.
    const a = screen.getByRole('dialog', { name: 'Modal A' })
    const b = screen.getByRole('dialog', { name: 'Modal B' })

    await waitFor(() => expect(a.closest('[inert]')).not.toBeNull())
    expect(b.closest('[inert]')).toBeNull()
  })

  it('carries motion-reduce utilities on the backdrop and panel so reduced-motion users get no fade or scale', () => {
    render(
      <Modal open={true} onClose={() => {}}>
        <ModalHeader showCloseButton={false}>
          <ModalTitle>Modal heading</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <button>Only button</button>
        </ModalBody>
      </Modal>
    )

    // jsdom loads no Tailwind stylesheet, so class presence on the two
    // animated wrappers is the honest assertion for the media query.
    const dialog = screen.getByRole('dialog')
    const panel = dialog.parentElement as HTMLElement
    const backdrop = panel.parentElement as HTMLElement
    expect(panel).toHaveClass('motion-reduce:transition-none', 'motion-reduce:scale-100')
    expect(backdrop).toHaveClass('motion-reduce:transition-none')
  })

  describe('placement (UI-01)', () => {
    function renderModal(placement?: 'center' | 'sheet', size?: 'sm' | 'default') {
      render(
        <Modal open={true} onClose={() => {}} placement={placement} size={size}>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Modal heading</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <button>Only button</button>
          </ModalBody>
        </Modal>
      )
      const dialog = screen.getByRole('dialog')
      const panel = dialog.parentElement as HTMLElement
      const backdrop = panel.parentElement as HTMLElement
      return { dialog, panel, backdrop }
    }

    // T-04-10-02: every existing call site passes no placement, so the default
    // class strings are pinned exactly. A change here changes every dialog.
    it('renders the same classes as before when no placement is passed', () => {
      const { dialog, panel, backdrop } = renderModal()
      expect(backdrop.className).toBe(
        'fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 transition-opacity duration-150 motion-reduce:transition-none opacity-0'
      )
      expect(panel.className).toBe(
        'w-full flex items-center justify-center transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:scale-100 opacity-0 scale-95'
      )
      expect(dialog.className).toBe(
        'bg-background-subtle border border-border-strong rounded-xl w-full overflow-clip flex flex-col max-w-lg max-h-[95vh] sm:max-h-[85vh]'
      )
    })

    it("treats placement 'center' exactly like no placement", () => {
      const { dialog, panel, backdrop } = renderModal('center')
      expect(backdrop.className).toContain('flex items-center justify-center p-2 sm:p-4')
      expect(panel.className).not.toContain('translate-y')
      expect(dialog.className).toContain('rounded-xl')
      expect(dialog.className).toContain('max-w-lg')
    })

    it("anchors a 'sheet' to the bottom edge below sm, full width, rounded top, 85vh tall", () => {
      const { dialog, backdrop } = renderModal('sheet')
      expect(backdrop).toHaveClass('items-end', 'sm:items-center', 'p-0', 'sm:p-4')
      expect(dialog).toHaveClass('rounded-b-none', 'sm:rounded-b-xl', 'max-w-none', 'max-h-[85vh]')
      expect(dialog.className).toContain('env(safe-area-inset-bottom)')
    })

    it("keeps a 'sheet' the centred size sm from sm up", () => {
      const { dialog } = renderModal('sheet')
      expect(dialog).toHaveClass('sm:max-w-md', 'sm:pb-0')
      expect(dialog).not.toHaveClass('max-w-lg')
    })

    it("slides a 'sheet' up with duration-normal and drops the motion under reduced motion", () => {
      const { panel } = renderModal('sheet')
      expect(panel).toHaveClass('duration-normal', 'ease-out', 'translate-y-full', 'sm:translate-y-0')
      expect(panel).toHaveClass('motion-reduce:transition-none', 'motion-reduce:translate-y-0')
    })

    it("inherits the focus trap, Escape and focus return in 'sheet' placement", async () => {
      const user = userEvent.setup()
      function Wrapper() {
        const [open, setOpen] = useState(false)
        return (
          <div>
            <button onClick={() => setOpen(true)}>Open sheet</button>
            <Modal open={open} onClose={() => setOpen(false)} placement="sheet">
              <ModalHeader showCloseButton={false}>
                <ModalTitle>Sheet heading</ModalTitle>
              </ModalHeader>
              <ModalBody>
                <button>First</button>
                <button>Last</button>
              </ModalBody>
            </Modal>
          </div>
        )
      }
      render(<Wrapper />)

      const trigger = screen.getByRole('button', { name: 'Open sheet' })
      await user.click(trigger)
      expect(await screen.findByRole('button', { name: 'First' })).toHaveFocus()

      await user.tab()
      expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
      await user.tab()
      expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()

      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      // Focus returns in an effect cleanup, which can run just after the
      // dialog leaves the DOM, so wait for it.
      await waitFor(() => expect(trigger).toHaveFocus())
    })
  })

  it('leaves Escape alone when something inside the dialog already handled it', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose}>
        <ModalTitle>Dialog</ModalTitle>
        <input aria-label="Picker" onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault() }} />
      </Modal>
    )
    screen.getByRole('textbox', { name: 'Picker' }).focus()
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('keeps the page locked and focus on the opener when a stacked dialog closes', async () => {
    const Stack = ({ upper }: { upper: boolean }) => (
      <>
        <Modal open onClose={() => {}}><ModalTitle>Lower</ModalTitle><button>First</button><button>Opener</button></Modal>
        <Modal open={upper} onClose={() => {}}><ModalTitle>Upper</ModalTitle><button>Inside</button></Modal>
      </>
    )
    const { rerender, unmount } = render(<Stack upper={false} />)
    screen.getByText('Opener').focus()
    rerender(<Stack upper />)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Inside')))
    rerender(<Stack upper={false} />)
    await waitFor(() => expect(screen.queryByText('Upper')).toBeNull())

    // Focus returns in an effect cleanup, which can run just after the upper
    // dialog leaves the DOM, so wait for it.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Opener')))
    expect(document.body.style.position).toBe('fixed')
    unmount()
    expect(document.body.style.position).toBe('')
  })
})
