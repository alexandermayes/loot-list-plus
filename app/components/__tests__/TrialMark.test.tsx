import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { TrialMark } from '../TrialMark'

describe('TrialMark', () => {
  it('says what the mark means to a screen reader', () => {
    const { container } = render(<TrialMark />)
    expect(container.textContent).toBe('T (trial member)')
  })

  // The hidden text is absolutely positioned. Unless the mark contains it, a mark
  // inside the sheet's sideways scroller widens the whole page instead.
  it('contains its own screen-reader text', () => {
    const { container } = render(<TrialMark />)
    const mark = container.firstElementChild as HTMLElement
    expect(mark.className).toContain('relative')
    expect(mark.querySelector('.sr-only')).not.toBeNull()
  })
})
