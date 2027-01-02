import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import GuildSettingsContent from '../GuildSettingsContent'

const showNotification = vi.fn()
const signInWithOAuth = vi.fn((_args: { provider: string; options: { redirectTo: string; scopes: string } }) =>
  Promise.resolve({ data: null, error: null as { message: string } | null }),
)

const OWNER = 'user-owner'
const context = {
  user: { id: OWNER },
  loading: false,
  isOfficer: true,
  hasPermission: () => true,
  activeGuild: {} as Record<string, unknown>,
}

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => context }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithOAuth: (args: Parameters<typeof signInWithOAuth>[0]) => signInWithOAuth(args) },
  }),
}))
vi.mock('@/app/hooks/use-api', () => ({
  useGuildMembers: () => ({ data: { members: [] } }),
  useRaidTiers: () => ({ data: { tiers: [] } }),
}))
vi.mock('@/app/components/RealmSelector', () => ({ default: () => null }))
vi.mock('../InviteCodeManager', () => ({ default: () => null }))
vi.mock('../MemberManager', () => ({ default: () => null }))
vi.mock('../RoleManager', () => ({ default: () => null }))
vi.mock('../ExpansionManager', () => ({ default: () => null }))
vi.mock('../ApiKeyManager', () => ({ default: () => null }))
vi.mock('../BillingSection', () => ({ BillingSection: () => null }))
vi.mock('../SetYourFiveSendRow', () => ({ SetYourFiveSendRow: () => null }))

const EXPIRED = { error: 'Discord connection expired. Log in again to reconnect.', code: 'discord_token_expired' }
const RATE_LIMITED = { error: 'Discord rate limit reached. Wait a moment and try again.' }
const NOT_MANAGER = { error: 'You can only link a Discord server where you have the Manage Server permission.' }
const SERVERS = {
  guilds: [
    { id: '111', name: 'Old Server', icon: null, owner: true, permissions: '8' },
    { id: '222', name: 'New Server', icon: 'abc', owner: true, permissions: '8' },
  ],
}

type Reply = { ok: boolean; status: number; json: () => Promise<unknown> }
const reply = (status: number, body: unknown): Reply => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
})

let replies: { servers: Reply[]; info: Reply; bot: Record<string, Reply> }
const calls = (path: string) => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith(path))
const savedBodies = () => calls('/api/guilds/info').map(([, init]) => JSON.parse(String(init?.body)))

function setGuild(serverId: string | null, createdBy = OWNER) {
  context.activeGuild = {
    id: 'guild-1',
    name: 'Onslaught',
    realm: 'Faerlina',
    faction: 'Horde',
    game: 'classic',
    icon_url: 'https://cdn.discordapp.com/icons/111/old.png?size=256',
    created_by: createdBy,
    discord_server_id: serverId,
    active_expansion_id: null,
  }
}

const save = () => screen.getByRole('button', { name: 'Save changes' })
const picker = () => screen.findByRole('combobox', { name: 'Discord server' })
const integration = () => screen.getByRole('heading', { name: 'Discord integration' }).closest('.overflow-hidden') as HTMLElement

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/guild-settings')
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  setGuild(null)
  replies = {
    servers: [reply(200, SERVERS)],
    info: reply(200, { success: true }),
    bot: {
      '111': reply(200, { name: 'Old Server', iconUrl: null }),
      '222': reply(200, { name: 'New Server', iconUrl: null }),
    },
  }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url === '/api/discord-servers') return replies.servers.length > 1 ? replies.servers.shift() : replies.servers[0]
    if (url.startsWith('/api/discord/guild-icon')) return replies.bot[new URL(url, 'http://x').searchParams.get('serverId')!]
    if (url === '/api/guilds/info') return replies.info
    if (url.startsWith('/api/discord/channels')) return reply(200, { channels: [{ id: 'c1', name: 'loot', type: 0, position: 0 }] })
    return reply(200, {})
  }))
})

afterEach(() => vi.unstubAllGlobals())

describe('Guild settings, Discord server, for the owner', () => {
  it('links a server to a guild that has none', async () => {
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    expect(screen.getByText('No server linked')).toBeInTheDocument()
    expect(within(integration()).getByText(/Link a Discord server in guild information above/)).toBeInTheDocument()
    // The list is only read when it is asked for.
    expect(calls('/api/discord-servers')).toHaveLength(0)
    expect(save()).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    expect(await picker()).toHaveFocus()
    expect(await picker()).toHaveValue('')
    expect(save()).toBeDisabled()

    await user.selectOptions(await picker(), 'New Server')
    expect(screen.getByText('Not linked yet. Save changes to link it.')).toBeInTheDocument()
    expect(calls('/api/guilds/info')).toHaveLength(0)

    await user.click(save())
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('success', 'Guild settings saved. Discord server linked.'))
    expect(savedBodies()).toEqual([{
      guild_id: 'guild-1',
      name: 'Onslaught',
      realm: 'Faerlina',
      faction: 'Horde',
      discord_server_id: '222',
      icon_url: 'https://cdn.discordapp.com/icons/222/abc.png?size=256',
    }])
  })

  it('names the linked server, and warns about the summary channel before a switch', async () => {
    setGuild('111')
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    expect(await screen.findByText('Old Server')).toBeInTheDocument()
    expect(await within(integration()).findByRole('option', { name: '#loot' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Change server' }))
    expect(await picker()).toHaveValue('111')
    await user.selectOptions(await picker(), 'New Server')
    expect(screen.getByText(/then pick the raid summary channel again/)).toBeInTheDocument()
    expect(save()).toBeEnabled()

    // Going back to the linked server is not a change.
    await user.selectOptions(await picker(), 'Old Server')
    expect(save()).toBeDisabled()
  })

  it('forgets the pick on Cancel', async () => {
    setGuild('111')
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Change server' }))
    await user.selectOptions(await picker(), 'New Server')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('combobox', { name: 'Discord server' })).not.toBeInTheDocument()
    expect(await screen.findByText('Old Server')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change server' })).toHaveFocus()
    expect(save()).toBeDisabled()
  })

  it('leaves the link out of a save that changes something else', async () => {
    setGuild('111')
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.type(screen.getByRole('textbox', { name: 'Guild Name' }), '!')
    await user.click(save())
    await waitFor(() => expect(savedBodies()).toHaveLength(1))
    expect(savedBodies()[0]).toMatchObject({ name: 'Onslaught!' })
    expect(savedBodies()[0]).not.toHaveProperty('discord_server_id')
  })

  it('names a linked server that is not in the list, instead of showing another as linked', async () => {
    setGuild('333')
    replies.bot['333'] = reply(200, { name: 'Someone Else', iconUrl: null })
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    expect(await screen.findByText('Someone Else')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change server' }))
    expect(await picker()).toHaveDisplayValue('Someone Else (linked now)')
  })

  it('says when the bot is missing, offers to add it, and looks again', async () => {
    setGuild('111')
    replies.bot['111'] = reply(403, { error: 'Bot is not in this Discord server.' })
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    expect(await screen.findByText(/LootList\+ Bot isn't in this server/)).toBeInTheDocument()
    expect(screen.getByText('Server linked')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add the bot' })).toHaveAttribute('href', expect.stringContaining('discord.com/oauth2/authorize'))

    replies.bot['111'] = reply(200, { name: 'Old Server', iconUrl: null })
    await user.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByText('Old Server')).toBeInTheDocument()
    expect(screen.queryByText(/LootList\+ Bot isn't in this server/)).not.toBeInTheDocument()
  })

  it('does not blame a missing bot when Discord gives no answer', async () => {
    setGuild('111')
    replies.bot['111'] = reply(500, { error: 'Failed to fetch Discord server icon' })
    render(<GuildSettingsContent />)

    expect(await screen.findByText("Couldn't read this server from Discord.")).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add the bot' })).not.toBeInTheDocument()
  })
})

describe('Guild settings, Discord server, when the list cannot be read', () => {
  it('offers to reconnect an expired sign-in, and comes back to this field', async () => {
    replies.servers = [reply(403, EXPIRED)]
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(EXPIRED.error)

    await user.click(screen.getByRole('button', { name: 'Reconnect Discord' }))
    expect(signInWithOAuth).toHaveBeenCalledTimes(1)
    const { provider, options } = signInWithOAuth.mock.calls[0][0]
    expect(provider).toBe('discord')
    expect(options.scopes).toBe('identify guilds')
    expect(new URL(options.redirectTo).searchParams.get('next')).toBe('/guild-settings?linkDiscord=1')
  })

  it('opens the picker after the reconnect, and uses the param up', async () => {
    window.history.replaceState(null, '', '/guild-settings?linkDiscord=1#discord')
    render(<GuildSettingsContent />)

    expect(await picker()).toHaveFocus()
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/guild-settings#discord')
  })

  it('says so when Discord limits the reads, and lets the owner try again', async () => {
    replies.servers = [reply(429, RATE_LIMITED), reply(200, SERVERS)]
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(RATE_LIMITED.error)
    expect(screen.queryByRole('button', { name: 'Reconnect Discord' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await picker()).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('tells an empty list apart from a failed one', async () => {
    replies.servers = [reply(200, { guilds: [] }), reply(429, RATE_LIMITED), reply(200, SERVERS)]
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    expect(await screen.findByText(/Discord shows no servers you can link/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Once a read fails, the last empty answer no longer counts.
    await user.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(RATE_LIMITED.error)
    expect(screen.queryByText(/Discord shows no servers you can link/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await picker()).toBeInTheDocument()
  })

  it('drops the pick when a refreshed list no longer has it', async () => {
    replies.servers = [reply(200, SERVERS), reply(200, { guilds: [SERVERS.guilds[0]] })]
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    await user.selectOptions(await picker(), 'New Server')
    await user.click(screen.getByRole('button', { name: 'Refresh servers' }))

    await waitFor(() => expect(screen.queryByRole('option', { name: 'New Server' })).not.toBeInTheDocument())
    expect(await picker()).toHaveValue('')
    expect(save()).toBeDisabled()
  })
})

describe('Guild settings, Discord server, when the save is refused', () => {
  it.each([
    ['an expired sign-in', 403, EXPIRED, true],
    ['a rate limit', 429, RATE_LIMITED, false],
    ['a server the owner does not manage', 403, NOT_MANAGER, false],
  ])('explains %s beside the picker and keeps the pick', async (_name, status, body, reconnect) => {
    replies.info = reply(status, body)
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    await user.selectOptions(await picker(), 'New Server')
    await user.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent(`${body.error} Nothing was saved.`)
    expect(showNotification).not.toHaveBeenCalledWith('success', expect.anything())
    expect(await picker()).toHaveValue('222')
    expect(save()).toBeEnabled()
    expect(screen.queryAllByRole('button', { name: 'Reconnect Discord' })).toHaveLength(reconnect ? 1 : 0)
  })

  it('leaves other failures to the usual message', async () => {
    replies.info = reply(500, { error: 'Failed to update guild information' })
    const user = userEvent.setup()
    render(<GuildSettingsContent />)

    await user.click(screen.getByRole('button', { name: 'Choose server' }))
    await user.selectOptions(await picker(), 'New Server')
    await user.click(save())

    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('error', 'Failed to update guild information'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Guild settings, Discord server, for an officer who is not the owner', () => {
  it('shows the linked server with nothing to change', async () => {
    setGuild('111', 'someone-else')
    render(<GuildSettingsContent />)

    expect(await screen.findByText('Old Server')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change server' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })

  it('sends them to the owner when nothing is linked, even from a reconnect link', () => {
    window.history.replaceState(null, '', '/guild-settings?linkDiscord=1')
    setGuild(null, 'someone-else')
    render(<GuildSettingsContent />)

    expect(screen.getByText('No server linked')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose server' })).not.toBeInTheDocument()
    expect(within(integration()).getByText(/Ask the guild owner to link one/)).toBeInTheDocument()
    expect(calls('/api/discord-servers')).toHaveLength(0)
  })

  it('does not offer to add the bot', async () => {
    setGuild('111', 'someone-else')
    replies.bot['111'] = reply(404, { error: 'Discord server not found.' })
    render(<GuildSettingsContent />)

    expect(await screen.findByText(/LootList\+ Bot isn't in this server/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add the bot' })).not.toBeInTheDocument()
  })
})
