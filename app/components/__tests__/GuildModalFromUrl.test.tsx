import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import GuildModalFromUrl from '../GuildModalFromUrl'

const state = vi.hoisted(() => ({ user: null as { id: string } | null }))

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => ({ user: state.user }) }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: vi.fn() }) }))
// Like Next's own hook, this re-renders when pushState or replaceState changes the URL.
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react')
  const subscribe = (onChange: () => void) => {
    window.addEventListener('test:urlchange', onChange)
    return () => window.removeEventListener('test:urlchange', onChange)
  }
  return {
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})
vi.mock('../ForeverAnnouncementModal', () => ({ default: () => <p>announcement</p> }))
vi.mock('../CreateGuildModal', () => ({
  CreateGuildModal: ({ isOpen, onClose, initialGame }: { isOpen: boolean; onClose: () => void; initialGame: string }) =>
    isOpen ? <button onClick={onClose}>create {initialGame}</button> : null,
}))
vi.mock('../JoinGuildModal', () => ({
  JoinGuildModal: ({ open, initialView }: { open: boolean; initialView: string }) => (open ? <p>join {initialView}</p> : null),
}))

beforeEach(() => {
  state.user = { id: 'user-1' }
  window.history.replaceState(null, '', '/overview')
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method].bind(window.history)
    vi.spyOn(window.history, method).mockImplementation((...args) => {
      original(...args)
      window.dispatchEvent(new Event('test:urlchange'))
    })
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GuildModalFromUrl', () => {
  it('shows only the announcement when no dialog is asked for', () => {
    render(<GuildModalFromUrl />)
    expect(screen.getByText('announcement')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it.each([
    ['&game=classic', 'create classic'],
    ['&game=forever', 'create forever'],
    ['', 'create forever'],
  ])('opens the create dialog for create%s', async (query, label) => {
    window.history.replaceState(null, '', `/overview?openGuildModal=create${query}`)
    render(<GuildModalFromUrl />)
    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument()
  })

  it('uses up its own params and keeps the rest', async () => {
    window.history.replaceState(null, '', '/loot-list?tab=a&openGuildModal=discord&game=classic#top')
    render(<GuildModalFromUrl />)
    expect(await screen.findByText('join discord')).toBeInTheDocument()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/loot-list?tab=a#top')
  })

  it('never puts the announcement on top of the dialog, or after closing it', async () => {
    window.history.replaceState(null, '', '/overview?openGuildModal=create')
    render(<GuildModalFromUrl />)
    const dialog = await screen.findByRole('button', { name: 'create forever' })
    expect(screen.queryByText('announcement')).not.toBeInTheDocument()
    await userEvent.click(dialog)
    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument())
    expect(screen.queryByText('announcement')).not.toBeInTheDocument()
  })

  it('opens again when the same link is followed twice on one page', async () => {
    render(<GuildModalFromUrl />)
    const followLink = () =>
      act(() => window.history.pushState(null, '', '/overview?openGuildModal=create&game=classic'))

    followLink()
    await userEvent.click(await screen.findByRole('button', { name: 'create classic' }))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(window.location.search).toBe('')

    followLink()
    expect(await screen.findByRole('button', { name: 'create classic' })).toBeInTheDocument()
    expect(window.location.search).toBe('')
  })

  it('waits for the signed-in user', async () => {
    state.user = null
    window.history.replaceState(null, '', '/overview?openGuildModal=create')
    const { rerender } = render(<GuildModalFromUrl />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(window.location.search).toBe('?openGuildModal=create')
    state.user = { id: 'user-1' }
    rerender(<GuildModalFromUrl />)
    expect(await screen.findByRole('button', { name: 'create forever' })).toBeInTheDocument()
  })
})
