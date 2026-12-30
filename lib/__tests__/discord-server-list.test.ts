import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetDiscordServers, loadDiscordServers } from '@/lib/discord-server-list'

const KEY = 'discord_servers_user-1'
const server = (id: string) => ({ id, name: `Server ${id}`, icon: null, owner: true, permissions: '8' })
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body })
const keep = (ids: string[], ageMinutes: number) =>
  localStorage.setItem(KEY, JSON.stringify({ data: ids.map(server), timestamp: Date.now() - ageMinutes * 60_000 }))

const fetchMock = vi.fn()

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('loadDiscordServers', () => {
  it('reads the list once, then uses the kept one', async () => {
    fetchMock.mockResolvedValue(reply(200, { guilds: [server('1')] }))
    expect(await loadDiscordServers('user-1')).toEqual({ ok: true, servers: [server('1')] })
    expect(await loadDiscordServers('user-1')).toEqual({ ok: true, servers: [server('1')] })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['the kept list is older than 15 minutes', ['1'], 16, {}],
    ['the kept list is empty', [], 0, {}],
    ['a fresh list is asked for', ['1'], 0, { fresh: true }],
  ])('asks Discord when %s', async (_name, ids, age, options) => {
    keep(ids, age)
    fetchMock.mockResolvedValue(reply(200, { guilds: [server('2')] }))
    expect(await loadDiscordServers('user-1', options)).toEqual({ ok: true, servers: [server('2')] })
  })

  it('falls back to an old list on a rate limit, unless a fresh one was asked for', async () => {
    keep(['1'], 16)
    fetchMock.mockResolvedValue(reply(429, { error: 'Slow down' }))
    expect(await loadDiscordServers('user-1')).toEqual({ ok: true, servers: [server('1')] })
    expect(await loadDiscordServers('user-1', { fresh: true })).toEqual({ ok: false, error: 'Slow down', expired: false })
    expect(localStorage.getItem(KEY)).not.toBeNull()
  })

  it('marks an expired sign-in and drops the kept list', async () => {
    keep(['1'], 16)
    fetchMock.mockResolvedValue(reply(403, { error: 'Expired', code: 'discord_token_expired' }))
    expect(await loadDiscordServers('user-1')).toEqual({ ok: false, error: 'Expired', expired: true })
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('reports a lost connection as a failure, not an empty list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockRejectedValue(new Error('offline'))
    expect(await loadDiscordServers('user-1')).toMatchObject({ ok: false, expired: false })
  })

  it('ignores a kept list it cannot read', async () => {
    localStorage.setItem(KEY, '{nope')
    fetchMock.mockResolvedValue(reply(200, { guilds: [server('1')] }))
    expect(await loadDiscordServers('user-1')).toEqual({ ok: true, servers: [server('1')] })
  })
})

describe('forgetDiscordServers', () => {
  it('drops only that user', () => {
    keep(['1'], 0)
    localStorage.setItem('discord_servers_user-2', 'x')
    forgetDiscordServers('user-1')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(localStorage.getItem('discord_servers_user-2')).toBe('x')
  })
})
