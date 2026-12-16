import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen } from '@testing-library/react'
import { Modal, ModalTitle } from '@/components/ui/modal'
import NotificationContainer from '@/app/components/NotificationContainer'
import { NotificationProvider, useNotification } from '../NotificationContext'

let notify: ReturnType<typeof useNotification>['showNotification']
const wrapper = ({ children }: { children: ReactNode }) => (
  <NotificationProvider>{children}<NotificationContainer /></NotificationProvider>
)

beforeEach(() => {
  vi.useFakeTimers()
  notify = renderHook(() => useNotification(), { wrapper }).result.current.showNotification
})
afterEach(() => vi.useRealTimers())

describe('notifications', () => {
  it('shows one message when several requests fail the same way', () => {
    act(() => { for (let i = 0; i < 4; i++) notify('error', "Couldn't load rankings.") })
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('keeps errors up longer than confirmations, and starts over when one repeats', () => {
    act(() => { notify('success', 'Saved'); notify('error', 'Failed') })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(screen.queryByText('Saved')).toBeNull()
    act(() => notify('error', 'Failed'))
    act(() => { vi.advanceTimersByTime(6000) })
    expect(screen.getByText('Failed')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(4000) })
    expect(screen.queryByText('Failed')).toBeNull()
  })

  it('stays usable while a dialog makes the rest of the page inert', () => {
    render(<Modal open onClose={() => {}}><ModalTitle>Dialog</ModalTitle></Modal>)
    expect(screen.getByRole('status').closest('[inert]')).toBeNull()
  })
})
