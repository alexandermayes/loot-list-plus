import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Skeleton, SkeletonText, LoadingRegion } from '../skeleton'
import { Skeleton as ReexportedSkeleton } from '../skeletons'
import { Spinner, LoadingSpinner } from '../loading-spinner'
import { Button } from '../button'

describe('loading primitives (DESIGN.md Loading)', () => {
  it('a skeleton bone is decoration: hidden from assistive technology, drawn by the shared .skeleton style', () => {
    const { container } = render(<Skeleton className="h-4 w-20" data-testid="bone" />)
    const bone = screen.getByTestId('bone')

    expect(bone).toHaveAttribute('aria-hidden', 'true')
    expect(bone.className).toContain('skeleton')
    expect(bone.className).not.toContain('animate-pulse')
    expect(container.querySelectorAll('[data-skeleton]')).toHaveLength(1)
  })

  it('skeletons.tsx hands out the same bone, so there is one look app-wide', () => {
    expect(ReexportedSkeleton).toBe(Skeleton)
  })

  it('SkeletonText draws one line box per line and shortens the last of several', () => {
    const { container } = render(<SkeletonText lines={3} className="text-sm" />)
    const bones = container.querySelectorAll('[data-skeleton]')

    expect(bones).toHaveLength(3)
    expect(bones[2].className).toContain('w-3/5')
    expect(bones[0].className).not.toContain('w-3/5')
  })

  it('LoadingRegion is a busy status that names what is loading', () => {
    render(
      <LoadingRegion label="Loading attendance">
        <Skeleton />
      </LoadingRegion>
    )
    const region = screen.getByRole('status')

    expect(region).toHaveAttribute('aria-busy', 'true')
    expect(region).toHaveTextContent('Loading attendance')
  })

  it('Spinner is hidden from assistive technology and never uses animate-spin', () => {
    const { container } = render(<Spinner />)
    const svg = container.querySelector('svg')!

    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg.getAttribute('class')).toContain('animate-spinner')
    expect(svg.getAttribute('class')).not.toContain('animate-spin ')
  })

  it('LoadingSpinner announces its line, or a plain "Loading" when it has none', () => {
    const { rerender } = render(<LoadingSpinner text="Searching Blizzard…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Searching Blizzard…')

    rerender(<LoadingSpinner />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })
})

describe('Button loading', () => {
  it('a busy button is disabled, marked busy, and keeps its label for screen readers', () => {
    render(<Button loading>Record loot</Button>)
    const button = screen.getByRole('button', { name: 'Record loot' })

    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.querySelector('[data-spinner]')).not.toBeNull()
  })

  it('without loadingText the label stays in place (invisible) so the width does not change', () => {
    render(<Button loading>Record loot</Button>)
    const label = screen.getByText('Record loot')

    expect(label.className).toContain('opacity-0')
  })

  it('loadingText replaces the label beside the spinner', () => {
    render(<Button loading loadingText="Importing raids…">Import</Button>)

    expect(screen.getByRole('button', { name: 'Importing raids…' })).toBeDisabled()
    expect(screen.queryByText('Import')).toBeNull()
  })

  it('a button that is not loading carries no busy state and no spinner', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })

    expect(button).not.toHaveAttribute('aria-busy')
    expect(button).toBeEnabled()
    expect(button.querySelector('[data-spinner]')).toBeNull()
  })

  it('asChild keeps its single child untouched while loading', () => {
    render(
      <Button asChild loading>
        <a href="/overview">Go</a>
      </Button>
    )
    const link = screen.getByRole('link', { name: 'Go' })

    expect(link).toHaveAttribute('aria-busy', 'true')
    expect(link.querySelector('[data-spinner]')).toBeNull()
  })
})
