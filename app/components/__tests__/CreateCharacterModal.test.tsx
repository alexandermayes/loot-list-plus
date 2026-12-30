import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CreateCharacterModal } from '../CreateCharacterModal'
import { useNotification } from '@/app/contexts/NotificationContext'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { trackClientEvent } from '@/utils/analytics/client'
import { hasFeature } from '@/domain/guild/feature-flags'

const GUILD = { id: 'guild-1', name: 'Test Guild' }
const CHARACTER = { id: 'char-1', name: 'Thrall' }

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: vi.fn() }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: vi.fn() }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/domain/guild/feature-flags', () => ({ hasFeature: vi.fn(() => false) }))
// The embedded BattlenetCharacterPickerModal calls useRouter.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

// createBrowserClient throws without NEXT_PUBLIC_SUPABASE_* env vars, so the
// client is a table-aware stand-in: one class, one spec, no Battle.net link.
vi.mock('@/utils/supabase/client', () => {
  const tables: Record<string, { data: unknown; error: unknown }> = {
    wow_classes: { data: [{ id: 'class-1', name: 'Warrior', color_hex: '#c79c6e' }], error: null },
    class_specs: { data: [{ id: 'spec-1', class_id: 'class-1', name: 'Arms' }], error: null },
    battlenet_accounts: { data: null, error: null },
  }
  function from(table: string) {
    const result = tables[table] ?? { data: null, error: null }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      single: () => Promise.resolve(result),
      then: (onResolve: (v: unknown) => unknown, onReject: (e: unknown) => unknown) =>
        Promise.resolve(result).then(onResolve, onReject),
    }
    return chain
  }
  return {
    createClient: () => ({
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
      from,
    }),
  }
})

/** Minimal Response stand-in: the modal only reads ok, status and json(). */
function reply(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

type Answer = { status: number; body: unknown } | 'reject'

interface Harness {
  members?: { characters: { name: string }[] }[]
  attach?: Answer
  teamAdd?: Answer
  setActive?: Answer
  raidTeams?: Array<{ id: string; name: string; color_hex: string }>
}

interface Recorded {
  url: string
  method: string
  body: unknown
}

let requests: Recorded[] = []
let permissions: string[] = []
let userCharacters: Array<{ id: string; name: string }> = []
let showNotification: Mock<(type: string, message: string, duration?: number) => void>
let refreshCharacters: Mock<() => Promise<void>>
let onClose: Mock<() => void>
let reload: Mock<() => void>
const originalLocation = window.location

/** Routes fetch by URL and method; the guild attach, raid team and active character answers are per test. */
function routeFetch(h: Harness) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    requests.push({ url, method, body })

    if (url.startsWith('/api/guild-members')) return reply(200, { members: h.members ?? [] })
    if (url.startsWith('/api/raid-teams?')) return reply(200, { teams: h.raidTeams ?? [] })
    if (url === '/api/characters' && method === 'POST') return reply(201, { character: CHARACTER })
    if (url === `/api/characters/${CHARACTER.id}/guilds` && method === 'POST') {
      const attach = h.attach ?? { status: 201, body: { membership: { id: 'm-1' } } }
      if (attach === 'reject') throw new TypeError('Failed to fetch')
      return reply(attach.status, attach.body)
    }
    if (url === '/api/user/active-character' && method === 'PUT') {
      const setActive = h.setActive ?? { status: 200, body: {} }
      if (setActive === 'reject') throw new TypeError('Failed to fetch')
      return reply(setActive.status, setActive.body)
    }
    if (url.startsWith('/api/raid-teams/') && method === 'POST') {
      const teamAdd = h.teamAdd ?? { status: 200, body: { success: true, added: 1 } }
      if (teamAdd === 'reject') throw new TypeError('Failed to fetch')
      return reply(teamAdd.status, teamAdd.body)
    }
    return reply(404, { error: 'unrouted in test' })
  })
}

const requestsTo = (url: string, method: string) => requests.filter(r => r.url === url && r.method === method)

function renderModal(h: Harness = {}) {
  vi.stubGlobal('fetch', routeFetch(h))
  render(<CreateCharacterModal isOpen onClose={onClose} />)
}

/** Fills the form the way a user does and submits it. */
async function submit(options: { raidTeam?: string; name?: string } = {}) {
  const user = userEvent.setup()
  await user.type(screen.getByPlaceholderText('e.g. Zevinall'), options.name ?? 'Thrall')
  const [classSelect] = await screen.findAllByRole('combobox')
  await screen.findByRole('option', { name: 'Warrior' })
  await user.selectOptions(classSelect, 'Warrior')
  const specSelect = (await screen.findAllByRole('combobox'))[1]
  await user.selectOptions(specSelect, 'Arms')
  if (options.raidTeam) {
    // Class, spec, then the raid team select once the teams have loaded.
    await screen.findByRole('option', { name: options.raidTeam })
    const selects = await screen.findAllByRole('combobox')
    await user.selectOptions(selects[selects.length - 1], options.raidTeam)
  }
  await user.click(screen.getByRole('button', { name: /Create character/ }))
}

beforeEach(() => {
  requests = []
  permissions = ['manage_roster']
  userCharacters = []
  showNotification = vi.fn()
  refreshCharacters = vi.fn(async () => {})
  onClose = vi.fn()
  reload = vi.fn()
  vi.mocked(useGuildContext).mockImplementation(() => ({
    activeGuild: GUILD,
    userCharacters,
    refreshCharacters,
    switchCharacter: vi.fn(),
    currentExpansion: null,
    hasPermission: (permission: string) => permissions.includes(permission),
  }) as never)
  vi.mocked(useNotification).mockReturnValue({ showNotification } as never)
  vi.mocked(hasFeature).mockReturnValue(false)
  vi.mocked(trackClientEvent).mockReset()
  // jsdom's location is not writable, so swap in a copy whose reload is a spy.
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...originalLocation, reload, href: 'http://localhost/dashboard' },
  })
})

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, writable: true, value: originalLocation })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('CreateCharacterModal guild attach', () => {
  it('never reads or clears a pending_guild_join sessionStorage hint', async () => {
    // regression for #356: the modal read a sessionStorage key nothing wrote
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    renderModal()

    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    expect(getItem).not.toHaveBeenCalledWith('pending_guild_join')
    expect(removeItem).not.toHaveBeenCalledWith('pending_guild_join')
  })

  it('attaches the new character to the active guild as a manual join', async () => {
    renderModal()

    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    const [attach] = requestsTo(`/api/characters/${CHARACTER.id}/guilds`, 'POST')
    expect(attach.body).toEqual({ guild_id: GUILD.id, joined_via: 'manual' })
  })

  it('on a successful attach sets the active character in the guild and reloads once', async () => {
    renderModal()

    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    const [put] = requestsTo('/api/user/active-character', 'PUT')
    expect(put.body).toEqual({ character_id: CHARACTER.id, guild_id: GUILD.id })
    expect(showNotification).not.toHaveBeenCalledWith('warning', expect.anything(), expect.anything())
    expect(showNotification).not.toHaveBeenCalledWith('warning', expect.anything())
  })
})

describe('CreateCharacterModal when the guild attach is refused or fails', () => {
  const ATTACH_URL = `/api/characters/${CHARACTER.id}/guilds`

  it('warns with the guild name and reason on 403, keeps the character active without a guild, and does not reload', async () => {
    // regression for #356: a refused attach (403) was only logged, so the user never learned why
    renderModal({ attach: { status: 403, body: { error: 'You are not a member of this guild' } } })

    await submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    expect(showNotification).toHaveBeenCalledTimes(1)
    const [type, message] = showNotification.mock.calls[0]
    expect(type).toBe('warning')
    expect(message).toContain('Test Guild')
    expect(message).toContain('not a member')
    expect(reload).not.toHaveBeenCalled()
    const [put] = requestsTo('/api/user/active-character', 'PUT')
    expect(put.body).toEqual({ character_id: CHARACTER.id })
    expect(put.body).not.toHaveProperty('guild_id')
    expect(refreshCharacters).toHaveBeenCalledTimes(1)
    expect(trackClientEvent).toHaveBeenCalledWith('character_created')
  })

  it('repeats the server error in the warning on any other failure and does not reload', async () => {
    renderModal({ attach: { status: 500, body: { error: 'Failed to add character to guild' } } })

    await submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    const [type, message] = showNotification.mock.calls[0]
    expect(type).toBe('warning')
    expect(message).toContain('Test Guild')
    expect(message).toContain('Failed to add character to guild')
    expect(reload).not.toHaveBeenCalled()
    const [put] = requestsTo('/api/user/active-character', 'PUT')
    expect(put.body).not.toHaveProperty('guild_id')
  })

  it('falls back to a generic warning when the attach request itself fails and does not reload', async () => {
    renderModal({ attach: 'reject' })

    await submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    expect(showNotification).toHaveBeenCalledTimes(1)
    const [type, message] = showNotification.mock.calls[0]
    expect(type).toBe('warning')
    expect(message).toContain('Test Guild')
    expect(message).toContain('Try again from the character settings.')
    expect(reload).not.toHaveBeenCalled()
    const [put] = requestsTo('/api/user/active-character', 'PUT')
    expect(put.body).not.toHaveProperty('guild_id')
  })

  it('skips the raid team step when the attach failed', async () => {
    vi.mocked(hasFeature).mockReturnValue(true)
    renderModal({
      attach: { status: 403, body: { error: 'You are not a member of this guild' } },
      raidTeams: [{ id: 'team-1', name: 'Team One', color_hex: '#fff' }],
    })

    await submit({ raidTeam: 'Team One' })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    expect(requestsTo(ATTACH_URL, 'POST')).toHaveLength(1)
    expect(requests.some(r => r.url.startsWith('/api/raid-teams/') && r.method === 'POST')).toBe(false)
  })

  it('still adds to the raid team on a successful attach', async () => {
    vi.mocked(hasFeature).mockReturnValue(true)
    renderModal({ raidTeams: [{ id: 'team-1', name: 'Team One', color_hex: '#fff' }] })

    await submit({ raidTeam: 'Team One' })
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    const [teamPost] = requestsTo('/api/raid-teams/team-1/members', 'POST')
    expect(teamPost.body).toEqual({ character_ids: [CHARACTER.id] })
  })
})

describe('CreateCharacterModal raid team', () => {
  const raidTeams = [{ id: 'team-1', name: 'Team One', color_hex: '#fff' }]

  beforeEach(() => {
    vi.mocked(hasFeature).mockReturnValue(true)
  })

  it('offers no raid team to someone who cannot manage the roster, and still creates the character', async () => {
    permissions = []
    renderModal({ raidTeams })

    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    expect(screen.queryByText('Raid team')).not.toBeInTheDocument()
    expect(requests.some(r => r.url.startsWith('/api/raid-teams'))).toBe(false)
    expect(showNotification).not.toHaveBeenCalled()
  })

  it.each([
    ['is refused', { status: 403, body: { error: 'Officers only' } }],
    ['fails on the server', { status: 500, body: { error: "Couldn't add members to Team One. Try again." } }],
    ['never reaches the server', 'reject'],
  ] as const)('says so and does not reload when the team add %s', async (_case, teamAdd) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderModal({ raidTeams, teamAdd })

    await submit({ raidTeam: 'Team One' })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    // A reload would wipe the warning before anyone could read it.
    expect(reload).not.toHaveBeenCalled()
    expect(showNotification.mock.calls).toEqual([
      ['warning', 'Character created, but not added to Team One. Add them on the Raid Teams page.', 10000],
    ])
    // The character is in the guild, so it still becomes the active one there.
    const [put] = requestsTo('/api/user/active-character', 'PUT')
    expect(put.body).toEqual({ character_id: CHARACTER.id, guild_id: GUILD.id })
    expect(refreshCharacters).toHaveBeenCalledTimes(1)
    expect(trackClientEvent).toHaveBeenCalledWith('character_created')
  })
})

describe('CreateCharacterModal when the character is not set as active', () => {
  const failures = [
    ['is refused', { status: 404, body: { error: 'Character not found or unauthorized' } }],
    ['fails on the server', { status: 500, body: { error: 'Failed to update active character' } }],
    ['never reaches the server', 'reject'],
  ] as const
  const WARNING = ['warning', 'Character created, but not set as active. Switch to it in the character selector.', 10000]

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it.each(failures)('says so and does not reload when the request %s', async (_case, setActive) => {
    userCharacters = [{ id: 'char-0', name: 'Borin' }]
    renderModal({ setActive })

    await submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    // A reload would wipe the warning before anyone could read it.
    expect(reload).not.toHaveBeenCalled()
    expect(showNotification.mock.calls).toEqual([WARNING])
    expect(refreshCharacters).toHaveBeenCalledTimes(1)
    expect(trackClientEvent).toHaveBeenCalledWith('character_created')
  })

  it.each(failures)('stays quiet for a first character, which is active anyway, when the request %s', async (_case, setActive) => {
    renderModal({ setActive })

    await submit()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    expect(showNotification).not.toHaveBeenCalled()
  })

  it.each(failures)('shows only the guild warning when the character is not in the guild either and the request %s', async (_case, setActive) => {
    // The selector cannot switch to a character outside the guild.
    userCharacters = [{ id: 'char-0', name: 'Borin' }]
    renderModal({ attach: { status: 500, body: { error: 'Failed to add character to guild' } }, setActive })

    await submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification.mock.calls[0][1]).toContain('not added to Test Guild')
    expect(reload).not.toHaveBeenCalled()
  })

  it('names both problems when the raid team add fails too', async () => {
    vi.mocked(hasFeature).mockReturnValue(true)
    userCharacters = [{ id: 'char-0', name: 'Borin' }]
    renderModal({ raidTeams: [{ id: 'team-1', name: 'Team One', color_hex: '#fff' }], teamAdd: 'reject', setActive: 'reject' })

    await submit({ raidTeam: 'Team One' })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))

    expect(showNotification.mock.calls).toEqual([
      ['warning', 'Character created, but not added to Team One. Add them on the Raid Teams page.', 10000],
      WARNING,
    ])
    expect(refreshCharacters).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('CreateCharacterModal character name', () => {
  it('creates a WoW Forever character with a first and last name (regression for #638)', async () => {
    renderModal()

    await submit({ name: 'asha  brightvale' })
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    const [create] = requestsTo('/api/characters', 'POST')
    expect(create.body).toMatchObject({ name: 'Asha Brightvale' })
  })

  it('says which part of the name is too long and sends nothing', async () => {
    renderModal()

    await submit({ name: 'Asha Abcdefghijklm' })

    expect(await screen.findByText('First and last name must each be 12 letters or less')).toBeInTheDocument()
    expect(requestsTo('/api/characters', 'POST')).toEqual([])
  })

  it('finds a full name already in the guild even when typed with extra spaces', async () => {
    renderModal({ members: [{ characters: [{ name: 'Asha Brightvale' }] }] })

    await submit({ name: 'asha   brightvale' })

    expect(await screen.findByText('A character with this name already exists in the guild')).toBeInTheDocument()
    expect(requestsTo('/api/characters', 'POST')).toEqual([])
  })
})
