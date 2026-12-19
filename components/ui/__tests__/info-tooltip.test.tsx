import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { InfoTooltip } from '../info-tooltip'
import { Modal, ModalBody } from '../modal'

// DS-08: the tooltip opened on mouse hover only, so its text could not be
// reached on a phone or from the keyboard.

const TEXT = 'Points earned from attending raids.'
const icon = () => screen.getByRole('button', { name: 'More info' })
const tooltip = () => screen.queryByRole('tooltip')
const tap = (user: ReturnType<typeof userEvent.setup>, target: Element) =>
  user.pointer({ keys: '[TouchA]', target })

// jsdom guesses :focus-visible from past events and goes stale between tests.
// This is the browser rule: the focused element, when a key was used last.
let keyboardLast = true
const onKey = () => { keyboardLast = true }
const onPress = () => { keyboardLast = false }

beforeEach(() => {
  keyboardLast = true
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onPress, true)
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === ':focus-visible'
      ? keyboardLast && this === document.activeElement
      : matches.call(this, selector)
  })
})

afterEach(() => {
  document.removeEventListener('keydown', onKey, true)
  document.removeEventListener('pointerdown', onPress, true)
  vi.restoreAllMocks()
})

describe('InfoTooltip', () => {
  it('is described by its text before it is opened', () => {
    render(<InfoTooltip content={TEXT} />)
    expect(icon()).toHaveAccessibleDescription(TEXT)
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('opens on mouse hover, stays open on a click and closes on leave', async () => {
    const user = userEvent.setup()
    render(<InfoTooltip content={TEXT} />)

    await user.hover(icon())
    expect(tooltip()).toHaveTextContent(TEXT)
    await user.click(icon())
    expect(tooltip()).toBeInTheDocument()
    await user.unhover(icon())
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('opens on keyboard focus and closes on blur', async () => {
    const user = userEvent.setup()
    render(<><InfoTooltip content={TEXT} /><button type="button">Next</button></>)

    await user.tab()
    expect(icon()).toHaveFocus()
    expect(tooltip()).toHaveTextContent(TEXT)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('stays open under keyboard focus when the mouse passes over it', async () => {
    const user = userEvent.setup()
    render(<InfoTooltip content={TEXT} />)

    await user.tab()
    await user.hover(icon())
    await user.unhover(icon())
    expect(tooltip()).toBeInTheDocument()
  })

  it('closes on Escape and opens again with Enter or Space', async () => {
    const user = userEvent.setup()
    render(<InfoTooltip content={TEXT} />)

    await user.tab()
    for (const key of ['{Enter}', ' ']) {
      await user.keyboard('{Escape}')
      expect(tooltip()).not.toBeInTheDocument()
      expect(icon()).toHaveFocus()
      await user.keyboard(key)
      expect(tooltip()).toBeInTheDocument()
    }
  })

  it('opens on a tap and closes on a second tap', async () => {
    const user = userEvent.setup()
    render(<InfoTooltip content={TEXT} />)

    await tap(user, icon())
    expect(tooltip()).toHaveTextContent(TEXT)
    await tap(user, icon())
    expect(tooltip()).not.toBeInTheDocument()
    await tap(user, icon())
    expect(tooltip()).toBeInTheDocument()
  })

  it('closes on a tap outside, and a tap on another icon moves to that one', async () => {
    const user = userEvent.setup()
    render(<><InfoTooltip content="First" /><InfoTooltip content="Second" /><p>Elsewhere</p></>)
    const [first, second] = screen.getAllByRole('button', { name: 'More info' })

    await tap(user, first)
    expect(tooltip()).toHaveTextContent('First')
    await tap(user, second)
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(tooltip()).toHaveTextContent('Second')
    await tap(user, screen.getByText('Elsewhere'))
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('does not activate the row, link or form it sits in', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    let linkFollowed = false
    render(
      <form onSubmit={onSubmit}>
        <div onClick={onRowClick}>
          <a href="#somewhere" onClick={() => { linkFollowed = true }}><InfoTooltip content={TEXT} /></a>
        </div>
      </form>,
    )

    await tap(user, icon())
    expect(tooltip()).toBeInTheDocument()
    await user.click(icon())
    expect(onRowClick).not.toHaveBeenCalled()
    expect(linkFollowed).toBe(false)
    expect(window.location.hash).toBe('')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  describe('inside a dialog', () => {
    const renderInDialog = () => {
      const onClose = vi.fn()
      render(
        <Modal open onClose={onClose}>
          <ModalBody><button type="button">First</button><InfoTooltip content={TEXT} /></ModalBody>
        </Modal>,
      )
      return onClose
    }

    it.each([
      ['keyboard focus', (user: ReturnType<typeof userEvent.setup>) => user.tab()],
      ['hover, with focus elsewhere', (user: ReturnType<typeof userEvent.setup>) => user.hover(icon())],
      ['a tap', (user: ReturnType<typeof userEvent.setup>) => tap(user, icon())],
    ])('Escape closes the tooltip first, then the dialog, after %s', async (_how, open) => {
      const user = userEvent.setup()
      const onClose = renderInDialog()
      expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()

      await open(user)
      expect(tooltip()).toBeInTheDocument()
      expect(tooltip()?.closest('[inert]')).toBeNull()

      await user.keyboard('{Escape}')
      expect(tooltip()).not.toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()

      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('position', () => {
    // jsdom has no layout: a 390px phone, a 240x100 tooltip and a 12px icon.
    const placeIconAt = (left: number, top: number) => {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(390)
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(240)
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(() => new DOMRect(left, top, 12, 12))
    }
    const box = () => tooltip()!.parentElement!.style

    it.each([
      // icon left, tooltip centre: 8px from the left edge, on the icon, 8px from the right edge
      [20, 128],
      [180, 186],
      [370, 262],
    ])('stays on a 390px screen with the icon at %ipx', async (iconLeft, center) => {
      const user = userEvent.setup()
      placeIconAt(iconLeft, 400)
      render(<InfoTooltip content={TEXT} />)
      await tap(user, icon())
      expect(box().left).toBe(`${center}px`)
      expect(box().top).toBe('392px')
      expect(box().transform).toBe('translate(-50%, -100%)')
    })

    it('opens below the icon when there is no room above, and follows a scroll', async () => {
      const user = userEvent.setup()
      placeIconAt(180, 40)
      render(<InfoTooltip content={TEXT} />)
      await user.tab()
      expect(box().top).toBe('60px')
      expect(box().transform).toBe('translate(-50%, 0)')

      placeIconAt(180, 300)
      window.dispatchEvent(new Event('scroll'))
      await vi.waitFor(() => expect(box().top).toBe('292px'))
    })
  })
})
