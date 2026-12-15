// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { getUserGuildRole } from '@/utils/server-roles'
import { fetchDiscordGuildIcon } from '@/lib/discord-guild-icon'
import { revalidateUserBundle } from '@/lib/cache/user-bundle'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ getUserGuildRole: vi.fn() }))
vi.mock('@/lib/discord-guild-icon', () => ({ fetchDiscordGuildIcon: vi.fn() }))
vi.mock('@/lib/cache/user-bundle', () => ({ revalidateUserBundle: vi.fn() }))
vi.mock('@/utils/cache', () => ({ getCached: (_key: string, fetchFn: () => unknown) => fetchFn() }))

const OLD = 'https://cdn.discordapp.com/icons/123/old.png?size=256'
const NEW = 'https://cdn.discordapp.com/icons/123/new.png?size=256'

function useGuild(
  guild: { discord_server_id: string | null; icon_url: string | null } | null,
  updateError: { message: string } | null = null,
) {
  const updates: { payload: unknown; id: unknown }[] = []
  vi.mocked(createServiceRoleClient).mockReturnValue({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: guild, error: guild ? null : { message: 'no row' } }),
        }),
      }),
      update: (payload: unknown) => ({
        eq: (_column: string, id: unknown) => {
          updates.push({ payload, id })
          return Promise.resolve({ error: updateError })
        },
      }),
    }),
  } as never)
  return updates
}

const post = (body: unknown) =>
  POST(new Request('http://localhost/api/guilds/refresh-icon', { method: 'POST', body: JSON.stringify(body) }) as never)

describe('POST /api/guilds/refresh-icon', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
    vi.mocked(getUserGuildRole).mockResolvedValue({ role: 'Raider', position: 10 })
    vi.mocked(fetchDiscordGuildIcon).mockResolvedValue({ ok: true, iconUrl: NEW })
  })

  it('refuses a signed-out caller, a missing guild id and a non-member, without asking Discord', async () => {
    const updates = useGuild({ discord_server_id: '123', icon_url: OLD })

    expect((await post({})).status).toBe(400)
    vi.mocked(getUserGuildRole).mockResolvedValueOnce(null)
    expect((await post({ guild_id: 'g1' })).status).toBe(403)
    vi.mocked(getAuthenticatedUser).mockResolvedValueOnce({ user: null, error: null } as never)
    expect((await post({ guild_id: 'g1' })).status).toBe(401)

    expect(fetchDiscordGuildIcon).not.toHaveBeenCalled()
    expect(updates).toEqual([])
  })

  it('saves and returns the current icon of the stored server, ignoring any other input', async () => {
    const updates = useGuild({ discord_server_id: ' 123 ', icon_url: OLD })

    const res = await post({ guild_id: 'g1', discord_server_id: '999', icon_url: 'https://evil.example/x.png' })

    expect(await res.json()).toEqual({ icon_url: NEW })
    expect(fetchDiscordGuildIcon).toHaveBeenCalledWith('123')
    expect(updates).toEqual([{ payload: { icon_url: NEW }, id: 'g1' }])
    expect(revalidateUserBundle).toHaveBeenCalledWith('user-1')
  })

  it('clears the saved logo when the server no longer has an icon', async () => {
    const updates = useGuild({ discord_server_id: '123', icon_url: OLD })
    vi.mocked(fetchDiscordGuildIcon).mockResolvedValue({ ok: true, iconUrl: null })

    expect(await (await post({ guild_id: 'g1' })).json()).toEqual({ icon_url: null })
    expect(updates).toEqual([{ payload: { icon_url: null }, id: 'g1' }])
  })

  it('keeps the saved logo when Discord gives no answer, such as a bot that is not in the server', async () => {
    const updates = useGuild({ discord_server_id: '123', icon_url: OLD })
    vi.mocked(fetchDiscordGuildIcon).mockResolvedValue({ ok: false })

    expect(await (await post({ guild_id: 'g1' })).json()).toEqual({ icon_url: OLD })
    expect(updates).toEqual([])
  })

  it('does not write when the saved logo is already current, and never asks Discord for an unlinked guild', async () => {
    let updates = useGuild({ discord_server_id: '123', icon_url: NEW })
    expect(await (await post({ guild_id: 'g1' })).json()).toEqual({ icon_url: NEW })
    expect(updates).toEqual([])

    vi.mocked(fetchDiscordGuildIcon).mockClear()
    updates = useGuild({ discord_server_id: null, icon_url: OLD })
    expect(await (await post({ guild_id: 'g1' })).json()).toEqual({ icon_url: OLD })
    expect(fetchDiscordGuildIcon).not.toHaveBeenCalled()
    expect(updates).toEqual([])
  })

  it('answers 500 when the guild cannot be read or the save fails', async () => {
    useGuild(null)
    expect((await post({ guild_id: 'g1' })).status).toBe(500)
    useGuild({ discord_server_id: '123', icon_url: OLD }, { message: 'nope' })
    expect((await post({ guild_id: 'g1' })).status).toBe(500)
  })
})
