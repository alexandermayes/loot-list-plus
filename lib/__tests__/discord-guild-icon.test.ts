// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { discordGuildIconUrl, fetchDiscordGuildIcon } from '@/lib/discord-guild-icon'

describe('discordGuildIconUrl', () => {
  it('builds a png URL, and a gif URL for an animated icon', () => {
    expect(discordGuildIconUrl('123', 'abc')).toBe('https://cdn.discordapp.com/icons/123/abc.png?size=256')
    expect(discordGuildIconUrl('123', 'a_abc')).toBe('https://cdn.discordapp.com/icons/123/a_abc.gif?size=256')
  })

  it.each([[null], [undefined], ['']])('is null for a server with no icon (%j)', (hash) => {
    expect(discordGuildIconUrl('123', hash)).toBeNull()
  })
})

describe('fetchDiscordGuildIcon', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('DISCORD_BOT_TOKEN', 'test-token')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('returns the current icon', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ icon: 'new' })))
    expect(await fetchDiscordGuildIcon('123')).toEqual({
      ok: true,
      iconUrl: 'https://cdn.discordapp.com/icons/123/new.png?size=256',
    })
  })

  it('tells a server with no icon apart from no answer', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ icon: null })))
    expect(await fetchDiscordGuildIcon('123')).toEqual({ ok: true, iconUrl: null })

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }))
    expect(await fetchDiscordGuildIcon('123')).toEqual({ ok: false })

    fetchMock.mockRejectedValueOnce(new Error('timeout'))
    expect(await fetchDiscordGuildIcon('123')).toEqual({ ok: false })
  })

  it('never calls Discord without a token or with an id that is not a number', async () => {
    expect(await fetchDiscordGuildIcon('123/../456')).toEqual({ ok: false })
    vi.stubEnv('DISCORD_BOT_TOKEN', '')
    expect(await fetchDiscordGuildIcon('123')).toEqual({ ok: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
