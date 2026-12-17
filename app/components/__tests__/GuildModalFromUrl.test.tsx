import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import GuildModalFromUrl from '../GuildModalFromUrl'

const state = vi.hoisted(() => ({ user: null as { id: string } | null }))

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => ({ user: state.user }) }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: vi.fn() }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))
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
