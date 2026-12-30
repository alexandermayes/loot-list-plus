/**
 * The Discord servers the signed-in user can link to a guild, for the pickers
 * in the create guild dialog and guild settings. Browser-only: the list is kept
 * in localStorage for 15 minutes, because Discord limits how often it can be read.
 */

/** The error code Discord-backed routes answer with once the Discord sign-in has run out. */
export const DISCORD_EXPIRED_CODE = 'discord_token_expired'

/** A server from GET /api/discord-servers: one the user owns or manages. */
export interface DiscordServer {
  id: string
  name: string
  icon: string | null
  owner: boolean
  permissions: string
}

export type DiscordServerList =
  | { ok: true; servers: DiscordServer[] }
  /** `expired`: only signing in with Discord again helps, a retry does not. */
  | { ok: false; error: string; expired: boolean }

/** Discord's page for adding LootList+ Bot to a server. */
export const DISCORD_BOT_INVITE_URL = 'https://discord.com/oauth2/authorize?client_id=1458757176171560980'

const FRESH_MS = 15 * 60 * 1000

const cacheKey = (userId: string) => `discord_servers_${userId}`

function readCache(userId: string): { data: DiscordServer[]; timestamp: number } | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? 'null')
    return Array.isArray(parsed?.data) ? parsed : null
  } catch {
    return null
  }
}

function writeCache(userId: string, servers: DiscordServer[]) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify({ data: servers, timestamp: Date.now() }))
  } catch {
    // Storage is full or blocked. The list still works, it is just read again next time.
  }
}

/** Drops the kept list, so the next load asks Discord and finds an expired sign-in. */
export function forgetDiscordServers(userId: string) {
  try {
    localStorage.removeItem(cacheKey(userId))
  } catch {
    // Storage is blocked, so nothing was kept.
  }
}

/**
 * Loads the user's servers.
 *
 * @param options.fresh - ask Discord even when a kept list is still good, for
 *   someone who just created a server or was given permission in one
 */
export async function loadDiscordServers(
  userId: string,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<DiscordServerList> {
  const cached = fresh ? null : readCache(userId)
  if (cached && cached.data.length > 0 && Date.now() - cached.timestamp < FRESH_MS) {
    return { ok: true, servers: cached.data }
  }

  try {
    const response = await fetch('/api/discord-servers')
    const data = await response.json()

    if (response.ok) {
      const servers: DiscordServer[] = data.guilds || []
      writeCache(userId, servers)
      return { ok: true, servers }
    }
    if (response.status === 429) {
      if (cached) return { ok: true, servers: cached.data }
    } else {
      forgetDiscordServers(userId)
    }
    return {
      ok: false,
      error: data.error || "Couldn't load Discord servers. Check your connection and try again.",
      expired: data.code === DISCORD_EXPIRED_CODE,
    }
  } catch (error) {
    console.error('Error fetching Discord servers:', error)
    return {
      ok: false,
      error: "Couldn't connect to Discord. Check your connection and try again.",
      expired: false,
    }
  }
}
