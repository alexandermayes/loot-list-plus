import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddonExportDialog } from '../AddonExportDialog'

const TEXT = 'LLP1:1:abc'

function answer(ok: boolean) {
  return { ok, status: ok ? 200 : 500, json: () => Promise.resolve({ exportString: TEXT, stats: { members: 25, items: 300 } }) } as Response
}

function setup(responses: Response[], writeText: () => Promise<void>) {
  const user = userEvent.setup()
  const write = vi.fn(writeText)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(responses.shift())))
  render(<AddonExportDialog open onClose={() => {}} guildId="guild-1" />)
  return { user, write }
}

describe('AddonExportDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('copies the loot lists by itself and says what to do in the game', async () => {
    const { write } = setup([answer(true)], () => Promise.resolve())
    expect(await screen.findByText(/^Copied\. In WoW, type \/llp/)).toBeInTheDocument()
    expect(write).toHaveBeenCalledWith(TEXT)
    expect(screen.getByText(/25 raiders and 300 items/)).toBeInTheDocument()
  })

  it('shows the text when the browser blocks the copy, without claiming it was copied', async () => {
    setup([answer(true)], () => Promise.reject(new Error('blocked')))
    expect(await screen.findByRole('textbox', { name: 'Loot lists for the addon' })).toHaveValue(TEXT)
    expect(screen.queryByText(/^Copied/)).toBeNull()
  })

  it('offers a retry when the lists could not be read', async () => {
    const { user } = setup([answer(false), answer(true)], () => Promise.resolve())
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/^Copied/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
