/** An `oklch()` colour in a computed style, where nothing is nested inside it. */
const OKLCH_COLOR = /oklch\([^()]*\)/g

/** Paints a colour on one pixel and reads it back, so the browser does the conversion. */
function toRgb(context: CanvasRenderingContext2D, color: string): string {
  context.clearRect(0, 0, 1, 1)
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
  return `rgba(${r}, ${g}, ${b}, ${a / 255})`
}

/**
 * Makes a page copy readable to html2canvas, which throws on `oklch()` and
 * would lose the whole screenshot. Class names use that colour as an inline
 * style (lib/class-text-color.ts).
 *
 * Pass the copy html2canvas hands to `onclone`, never the live page. Inline
 * styles are enough: html2canvas also writes the styles of icons and
 * pseudo-elements inline in its copy. An `oklch()` in a stylesheet is not covered.
 */
export function replaceOklchColors(clone: Document): void {
  const elements = clone.querySelectorAll<HTMLElement | SVGElement>('[style*="oklch"]')
  if (elements.length === 0) return

  const canvas = clone.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const view = clone.defaultView
  if (!context || !view) return

  // Parents come first, so a child that inherits the colour is already fixed.
  for (const element of elements) {
    const computed = view.getComputedStyle(element)
    for (const property of Array.from(element.style)) {
      const value = computed.getPropertyValue(property)
      if (!value.includes('oklch(')) continue
      element.style.setProperty(property, value.replace(OKLCH_COLOR, (color) => toRgb(context, color)))
    }
  }
}
