// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { INPUT_MODALITY_ATTR, trackInputModality } from '../input-modality'

const mode = () => document.documentElement.getAttribute(INPUT_MODALITY_ATTR)
const click = (target: EventTarget = document.body) =>
  target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))

describe('trackInputModality', () => {
  let stop: () => void

  beforeEach(() => {
    stop = trackInputModality()
  })
  afterEach(() => {
    stop()
    document.body.innerHTML = ''
  })

  it('sets nothing before the first input, so the ring still shows', () => {
    expect(mode()).toBeNull()
  })

  it('follows the last way the person moved: click, Tab, click', () => {
    click()
    expect(mode()).toBe('pointer')
    press('Tab')
    expect(mode()).toBe('keyboard')
    click()
    expect(mode()).toBe('pointer')
  })

  it('counts Shift+Tab as keyboard', () => {
    click()
    press('Tab', { shiftKey: true })
    expect(mode()).toBe('keyboard')
  })

  it.each(['a', 'Enter', ' ', 'Escape', 'ArrowDown', 'PageDown'])(
    'stays on pointer when a mouse user presses %j',
    (key) => {
      click()
      press(key)
      expect(mode()).toBe('pointer')
    }
  )

  it.each([{ altKey: true }, { ctrlKey: true }, { metaKey: true }])(
    'ignores window and tab switching (%j + Tab)',
    (modifier) => {
      click()
      press('Tab', modifier)
      expect(mode()).toBe('pointer')
    }
  )

  it('is set before the control handles the event, even if the control stops it', () => {
    const button = document.body.appendChild(document.createElement('button'))
    const seen: Array<string | null> = []
    for (const type of ['pointerdown', 'keydown']) {
      button.addEventListener(type, (event) => {
        event.stopPropagation()
        seen.push(mode())
      })
    }
    click(button)
    press('Tab', {}, button)
    expect(seen).toEqual(['pointer', 'keyboard'])
  })

  it('stops listening and clears the mark on cleanup', () => {
    click()
    stop()
    expect(mode()).toBeNull()
    click()
    expect(mode()).toBeNull()
  })
})
