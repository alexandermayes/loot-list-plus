import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CountBadge } from '../count-badge'

describe('CountBadge', () => {
  it.each([
    [1, '1'],
    [99, '99'],
    [100, '99+'],
  ])('shows %i as %s', (count, label) => {
    render(<CountBadge count={count} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  // One digit is only a circle while the minimum width equals the height.
  it('keeps its minimum width equal to its height', () => {
    render(<CountBadge count={1} className="ml-auto bg-warning text-warning-foreground" />)
    const classes = screen.getByText('1').className.split(/\s+/)
    expect(classes).toEqual(expect.arrayContaining(['h-5', 'min-w-5', 'text-11', 'bg-warning']))
    expect(classes).not.toContain('bg-accent')
  })
})
