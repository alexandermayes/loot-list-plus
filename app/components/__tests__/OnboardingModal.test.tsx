import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import OnboardingModal from '../OnboardingModal'
import { onboardingListMode, onboardingSlides } from '@/lib/onboarding'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))

async function toLastSlide(secondTitle: RegExp, lastTitle: RegExp) {
  next()
  await screen.findByRole('heading', { name: secondTitle })
  next()
  await screen.findByRole('heading', { name: lastTitle })
}

describe('OnboardingModal', () => {
  beforeEach(() => push.mockClear())

  it('names the dialog after the guild and starts the keyboard on Next', async () => {
    render(<OnboardingModal open onClose={vi.fn()} guildName="Big Yikes" />)

    expect(screen.getByRole('dialog', { name: 'Welcome to Big Yikes' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus())
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
  })

  it('ends a raider on their loot list', async () => {
    const onClose = vi.fn()
    render(<OnboardingModal open onClose={onClose} guildName="Big Yikes" />)

    await toLastSlide(/Tell us what you want/, /climb the list/)
    fireEvent.click(screen.getByRole('button', { name: 'Make my list' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(push).toHaveBeenCalledWith('/loot-list')
  })

  it('never talks about ranking 50 to 1 in a gear needs guild', async () => {
    render(<OnboardingModal open onClose={vi.fn()} listMode="needs" />)

    await toLastSlide(/Pick your five/, /climb the list/)
    expect(screen.getByRole('button', { name: 'Pick my five' })).toBeInTheDocument()
    const copy = onboardingSlides({ listMode: 'needs' }).map((s) => s.body).join(' ')
    expect(copy).not.toMatch(/50|rank/i)
  })

  it('ends an officer on invites', async () => {
    render(<OnboardingModal open onClose={vi.fn()} isOfficer canInvite />)

    await toLastSlide(/you approve/, /loot out/)
    fireEvent.click(screen.getByRole('button', { name: 'Invite my raiders' }))
    expect(push).toHaveBeenCalledWith('/guild-settings')
  })

  it('does not send an officer without settings access to Guild Settings', async () => {
    render(<OnboardingModal open onClose={vi.fn()} isOfficer />)

    await toLastSlide(/you approve/, /loot out/)
    expect(screen.queryByRole('button', { name: 'Invite my raiders' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open the Master Sheet' }))
    expect(push).toHaveBeenCalledWith('/master-sheet')
  })

  it('goes back a slide and keeps focus on a real control', async () => {
    render(<OnboardingModal open onClose={vi.fn()} guildName="Big Yikes" />)

    next()
    await screen.findByRole('heading', { name: /Tell us what you want/ })
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByRole('heading', { name: 'Welcome to Big Yikes' })
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()
  })

  it('closes without going anywhere', () => {
    const onClose = vi.fn()
    render(<OnboardingModal open onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
  })
})

describe('onboarding copy', () => {
  it('reads the list mode off the raids', () => {
    expect(onboardingListMode([])).toBe('ranked')
    expect(onboardingListMode([{ list_mode: 'known' }, {}])).toBe('ranked')
    expect(onboardingListMode([{ list_mode: 'discovery' }])).toBe('needs')
    expect(onboardingListMode([{ list_mode: 'discovery' }, { list_mode: 'known' }])).toBe('mixed')
  })

  it('uses no em dash and never says a score wins the item by itself', () => {
    for (const isOfficer of [true, false]) {
      for (const listMode of ['ranked', 'needs', 'mixed'] as const) {
        const text = onboardingSlides({ isOfficer, listMode })
          .map((s) => `${s.title} ${s.highlight} ${s.body}`)
          .join(' ')
        expect(text).not.toMatch(/—/)
        expect(text).not.toMatch(/highest score (wins|gets)/i)
        expect(text).toMatch(/award it/)
      }
    }
  })
})
