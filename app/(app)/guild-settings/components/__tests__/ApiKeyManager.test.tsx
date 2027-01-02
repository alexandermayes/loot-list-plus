import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ApiKeyManager from '../ApiKeyManager'

// A key is shown once and opens the guild's loot history, so an officer must
// see it, be able to take it back, and never mistake a failed load for "none".

const KEY = `llp_${'a'.repeat(44)}ab12`
const SITE = { id: 'k1', name: 'Guild website', key_hint: 'ab12', created_at: '2027-01-02T12:00:00Z', last_used_at: null }

const showNotification = vi.fn()
const fetchMock = vi.fn()
const guild = { current: { id: 'g1', subscription_tier: 'pro' } }
const canManage = { current: true }

vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => ({ activeGuild: guild.current, hasPermission: () => canManage.current }),
}))
vi.mock('@/app/components/UpgradeModal', () => ({
  default: ({ open, source }: { open: boolean; source: string }) => (open ? <div role="dialog">Premium from {source}</div> : null),
}))

const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response

/** One answer per method, so a test only says what it changes. */
function serve(answers: Partial<Record<'GET' | 'POST' | 'DELETE', Response>>) {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
    const response = answers[(init?.method ?? 'GET') as 'GET']
    if (!response) throw new Error('network down')
    return response
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  guild.current = { id: 'g1', subscription_tier: 'pro' }
  canManage.current = true
})
afterEach(() => vi.unstubAllGlobals())

describe('API keys card', () => {
  it('shows nothing and asks for nothing without the Manage settings permission', () => {
    canManage.current = false
    const { container } = render(<ApiKeyManager />)
    expect(container).toBeEmptyDOMElement()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('makes a key, shows it once and forgets it', async () => {
    serve({ GET: answer(200, { keys: [] }), POST: answer(201, { key: KEY, api_key: SITE }) })
    const user = userEvent.setup()
    render(<ApiKeyManager />)
    expect(await screen.findByText('No API keys')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create key' }))
    const dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: 'Create key' })
    expect(submit).toBeDisabled()
    serve({ GET: answer(200, { keys: [SITE] }), POST: answer(201, { key: KEY, api_key: SITE }) })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Guild website{Enter}')

    expect(await screen.findByDisplayValue(KEY)).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls.find(call => call[1]?.method === 'POST')![1].body)).toEqual({ guild_id: 'g1', name: 'Guild website' })
    await user.click(screen.getByRole('button', { name: 'Copy key' }))
    expect(await navigator.clipboard.readText()).toBe(KEY)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByDisplayValue(KEY)).not.toBeInTheDocument())
    expect(screen.getByText('Guild website')).toBeInTheDocument()
    expect(screen.getByText(/Not used yet\./)).toBeInTheDocument()
  })

  it('keeps the name and says what the server said when a key is refused', async () => {
    serve({ GET: answer(200, { keys: [SITE] }), POST: answer(409, { error: 'A guild can have 5 keys.' }) })
    const user = userEvent.setup()
    render(<ApiKeyManager />)
    await user.click(await screen.findByRole('button', { name: 'Create key' }))
    const name = await screen.findByRole('textbox', { name: 'Name' })
    await user.type(name, 'Sixth{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('A guild can have 5 keys.')
    expect(name).toHaveValue('Sixth')
  })

  it('names the key and what stops before deleting it', async () => {
    serve({ GET: answer(200, { keys: [SITE] }), DELETE: answer(200, { success: true }) })
    const user = userEvent.setup()
    render(<ApiKeyManager />)
    await user.click(await screen.findByRole('button', { name: 'Delete Guild website' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Delete Guild website? Anything that uses this key stops getting your loot history')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    serve({ GET: answer(200, { keys: [] }), DELETE: answer(200, { success: true }) })
    await user.click(within(dialog).getByRole('button', { name: 'Delete key' }))
    expect(await screen.findByText('No API keys')).toBeInTheDocument()
    expect(fetchMock.mock.calls[1]).toEqual(['/api/guild-api-keys?guild_id=g1&id=k1', { method: 'DELETE' }])
  })

  it('says a failed load failed, and tries again', async () => {
    serve({ GET: answer(500, { error: 'Internal server error' }) })
    const user = userEvent.setup()
    render(<ApiKeyManager />)
    expect(await screen.findByText(/Couldn't load your API keys/)).toBeInTheDocument()
    expect(screen.queryByText('No API keys')).not.toBeInTheDocument()
    serve({ GET: answer(200, { keys: [SITE] }) })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Guild website')).toBeInTheDocument()
  })

  it('offers Premium to a free guild instead of a key it could not use', async () => {
    guild.current = { id: 'g1', subscription_tier: 'free' }
    serve({ GET: answer(200, { keys: [] }) })
    const user = userEvent.setup()
    render(<ApiKeyManager />)
    expect(screen.queryByRole('button', { name: 'Create key' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "See what's in Premium" }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Premium from guild_api')
  })

  it('lets a guild whose Premium ended see that its keys are off, and delete them', async () => {
    guild.current = { id: 'g1', subscription_tier: 'free' }
    serve({ GET: answer(200, { keys: [SITE] }) })
    render(<ApiKeyManager />)
    expect(await screen.findByText(/so these keys are off/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Guild website' })).toBeInTheDocument()
  })
})
