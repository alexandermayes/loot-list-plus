import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classTextColor } from '../class-text-color'
import { replaceOklchColors } from '../screenshot-colors'

// jsdom has no canvas and does not work out relative colours, so both are
// stood in for here: the pixel a browser would paint, and the plain oklch() a
// browser reports for a class colour.
const PIXELS: Record<string, number[]> = {
  'oklch(0.5 0.186824 51.2634)': [175, 50, 0, 255],
  'oklch(0.7 0.1 200 / 0.4)': [60, 180, 190, 102],
}
const CLASS_COLOR = /oklch\(from .* c h\)/

const getContext = vi.fn(() => {
  const context = {
    fillStyle: '',
    clearRect: () => {},
    fillRect: () => {},
    getImageData: () => ({ data: PIXELS[context.fillStyle] }),
  }
  return context
})

describe('replaceOklchColors', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(getContext as never)
    const original = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = original(element)
      return {
        getPropertyValue: (property: string) =>
          style.getPropertyValue(property).replace(CLASS_COLOR, 'oklch(0.5 0.186824 51.2634)'),
      } as CSSStyleDeclaration
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    getContext.mockClear()
    document.body.innerHTML = ''
  })

  it('gives a class-coloured name the rgb colour the browser shows', () => {
    const name = document.createElement('span')
    name.style.color = classTextColor('#FF7D0A')!
    document.body.append(name)
    expect(name.getAttribute('style')).toContain('oklch(')

    replaceOklchColors(document)

    expect(name.style.color).toBe('rgb(175, 50, 0)')
    expect(document.querySelector('[style*="oklch"]')).toBeNull()
  })

  it('replaces only the colour inside a longer value and keeps its opacity', () => {
    document.body.innerHTML = '<i style="box-shadow: 0 0 4px oklch(0.7 0.1 200 / 0.4); width: 12px"></i>'

    replaceOklchColors(document)

    const { style } = document.querySelector('i')!
    expect(style.boxShadow).toMatch(/rgba\(60, 180, 190, 0\.4\)/)
    expect(style.boxShadow).toMatch(/4px/)
    expect(style.width).toBe('12px')
  })

  it('leaves a page without oklch colours alone', () => {
    document.body.innerHTML = '<p style="color: rgb(1, 2, 3)">Zev</p>'

    replaceOklchColors(document)

    expect(document.body.innerHTML).toBe('<p style="color: rgb(1, 2, 3)">Zev</p>')
    expect(getContext).not.toHaveBeenCalled()
  })
})
