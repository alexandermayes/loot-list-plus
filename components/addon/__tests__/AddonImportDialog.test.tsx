import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddonImportDialog } from '../AddonImportDialog'

vi.mock('@/app/contexts/NotificationContext', () => ({
  useNotification: () => ({ showNotification: vi.fn() }),
}))

function stubImportResponse(awards: Record<string, number>) {
  vi.stubGlobal('fetch', vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ data: { awards, attendance: { processed: 1, errors: 0 } } }),
    } as Response)
  ))
}

async function runImport() {
  render(<AddonImportDialog open onClose={() => {}} />)
  await userEvent.type(screen.getByPlaceholderText(/Paste the text from the addon here/), 'LLP1E:1:abc')
  await userEvent.click(screen.getByRole('button', { name: 'Add results' }))
  return screen.findByText('Loot awards')
}

describe('AddonImportDialog loot awards row (GH #295 COPY-1)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows "{processed - n} added, {n} already recorded" when some awards were already recorded', async () => {
    stubImportResponse({ processed: 15, errors: 0, already_recorded: 3 })
    const label = await runImport()
    expect(label.parentElement).toHaveTextContent('12 added, 3 already recorded')
  })

  it('shows only "{processed} added" when nothing was already recorded', async () => {
    stubImportResponse({ processed: 15, errors: 0, already_recorded: 0 })
    const label = await runImport()
    expect(label.parentElement).toHaveTextContent('15 added')
    expect(label.parentElement).not.toHaveTextContent('already recorded')
  })

  it('treats an older response without already_recorded as zero', async () => {
    stubImportResponse({ processed: 4, errors: 1 })
    const label = await runImport()
    expect(label.parentElement).toHaveTextContent('4 added')
    expect(label.parentElement).toHaveTextContent('1 failed')
    expect(label.parentElement).not.toHaveTextContent('already recorded')
  })
})

describe('AddonImportDialog paste', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('adds the results as soon as the addon text is pasted, with one request', async () => {
    stubImportResponse({ processed: 2, errors: 0 })
    render(<AddonImportDialog open onClose={() => {}} />)
    await userEvent.click(screen.getByRole('textbox', { name: 'Text from the addon' }))
    await userEvent.paste('  LLP1E:1:abc\n')
    await screen.findByText('Loot awards')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toEqual({ importString: 'LLP1E:1:abc' })
  })

  it('sends the same text again for the ones that failed', async () => {
    stubImportResponse({ processed: 2, errors: 1 })
    render(<AddonImportDialog open onClose={() => {}} />)
    await userEvent.click(screen.getByRole('textbox', { name: 'Text from the addon' }))
    await userEvent.paste('LLP1E:1:abc')
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(JSON.parse(vi.mocked(fetch).mock.calls[1][1]?.body as string)).toEqual({ importString: 'LLP1E:1:abc' })
  })

  it('sends nothing when something else is pasted', async () => {
    stubImportResponse({ processed: 2, errors: 0 })
    render(<AddonImportDialog open onClose={() => {}} />)
    await userEvent.click(screen.getByRole('textbox', { name: 'Text from the addon' }))
    await userEvent.paste('LLP1:1:the-loot-lists')
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Text from the addon' })).toHaveValue('LLP1:1:the-loot-lists')
  })
})
