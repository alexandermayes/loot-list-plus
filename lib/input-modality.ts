/**
 * Tells the design system whether the person is using a pointer or a keyboard.
 *
 * Browsers match `:focus-visible` on every text field and select, even when a
 * mouse put the focus there, and on whatever a dialog hands focus back to after
 * Escape. So `:focus-visible` alone draws the orange ring for mouse users.
 *
 * `<html data-input-modality="pointer">` is what turns the ring off: see the
 * `focus-visible` variant in tailwind.config.js and the matching rule in
 * app/globals.css. With no attribute (first load, or no JavaScript) the ring
 * shows, so a keyboard user is never left without it.
 */
export const INPUT_MODALITY_ATTR = 'data-input-modality'

export type InputModality = 'pointer' | 'keyboard'

export function trackInputModality(win: Window = window): () => void {
  const root = win.document.documentElement
  const set = (modality: InputModality) => {
    if (root.getAttribute(INPUT_MODALITY_ATTR) !== modality) {
      root.setAttribute(INPUT_MODALITY_ATTR, modality)
    }
  }

  const onPointerDown = () => set('pointer')

  // Only Tab means "I am moving around by keyboard". Typing in a field, Escape
  // to close a dialog and arrow keys to scroll are all things a mouse user does.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      set('keyboard')
    }
  }

  // Capture on window: runs before any handler that moves focus or stops the event.
  win.addEventListener('pointerdown', onPointerDown, true)
  win.addEventListener('keydown', onKeyDown, true)
  return () => {
    win.removeEventListener('pointerdown', onPointerDown, true)
    win.removeEventListener('keydown', onKeyDown, true)
    root.removeAttribute(INPUT_MODALITY_ATTR)
  }
}
