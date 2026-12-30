import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { replaceOklchColors } from '@/lib/screenshot-colors'
import { FeedbackModal } from '../FeedbackModal'

const { html2canvas, showNotification } = vi.hoisted(() => ({
  html2canvas: vi.fn(),
  showNotification: vi.fn(),
}))
vi.mock('html2canvas', () => ({ default: html2canvas }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))

describe('FeedbackModal screenshot', () => {
  beforeEach(() => {
    html2canvas.mockReset()
    showNotification.mockReset()
  })
  afterEach(() => vi.restoreAllMocks())

  it('has html2canvas swap out the oklch class colours it cannot read', async () => {
    html2canvas.mockResolvedValue({ toDataURL: () => 'data:image/png;base64,AAAA' })
    render(<FeedbackModal isOpen onClose={vi.fn()} />)

    expect(await screen.findByAltText('Screenshot')).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(html2canvas).toHaveBeenCalledWith(
      document.body,
      expect.objectContaining({ onclone: replaceOklchColors }),
    )
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('leaves its own dialog and backdrop out of the picture, and nothing else', async () => {
    html2canvas.mockResolvedValue({ toDataURL: () => 'data:image/png;base64,AAAA' })
    render(<main><p>Guild settings</p><FeedbackModal isOpen onClose={vi.fn()} /></main>)
    await screen.findByAltText('Screenshot')

    const { ignoreElements } = html2canvas.mock.calls[0][1]
    const ignored = [...document.querySelectorAll('*')].filter(ignoreElements)
    expect(ignored).toHaveLength(1)
    expect(ignored[0]).toContainElement(screen.getByRole('dialog'))
    expect(ignored[0]).not.toContainElement(screen.getByText('Guild settings'))
  })

  it('still says so when the capture fails, and leaves the form usable', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    html2canvas.mockRejectedValue(new Error('no canvas'))
    render(<FeedbackModal isOpen onClose={vi.fn()} />)

    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith('warning', expect.stringContaining("Couldn't capture screenshot")),
    )
    expect(error).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('No screenshot captured')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })
})
