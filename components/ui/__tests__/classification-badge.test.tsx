import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ClassificationBadge } from '../classification-badge'

// The fill colours are too faint as text in light mode, so each badge must use
// the matching *-text colour. __tests__/token-contrast.test.ts measures those.
describe('ClassificationBadge', () => {
  it.each([
    ['Reserved', 'destructive'],
    ['Limited', 'warning'],
    ['Unlimited', 'success'],
  ] as const)('%s uses the contrast-safe %s text on a 15%% fill', (classification, status) => {
    render(<ClassificationBadge classification={classification} />)
    const classes = screen.getByText(classification).className.split(/\s+/)
    expect(classes).toContain(`text-${status}-text`)
    expect(classes).toContain(`bg-${status}/15`)
    expect(classes).not.toContain(`text-${status}`)
    expect(classes).toContain('text-11')
  })
})
