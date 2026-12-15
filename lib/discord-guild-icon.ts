/**
 * Discord server icons, read with the bot token. Server-only.
 *
 * A server's icon URL contains the icon's hash, so it goes dead as soon as the
 * server changes its icon. Saved URLs therefore have to be re-read from Discord.
 */
const DISCORD_TIMEOUT_MS = 5000

export type DiscordGuildIconResult = { ok: true; iconUrl: string | null } | { ok: false }

/** The CDN URL for an icon hash, or null for a server with no icon. */
export function discordGuildIconUrl(serverId: string, iconHash: unknown): string | null {
  if (typeof iconHash !== 'string' || iconHash === '') return null
  const extension = iconHash.startsWith('a_') ? 'gif' : 'png'
  return `https://cdn.discordapp.com/icons/${serverId}/${iconHash}.${extension}?size=256`
}

/**
 * The server's current icon. Not ok when Discord gives no answer about it, for
 * example when the bot is not in the server, so callers can tell "no icon" from
 * "unknown" and keep what they have.
 */
export async function fetchDiscordGuildIcon(serverId: string): Promise<DiscordGuildIconResult> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token || !/^\d+$/.test(serverId)) return { ok: false }

  try {
    const response = await fetch(`https://discord.com/api/v10/guilds/${serverId}`, {
      headers: { Authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
    })
    if (!response.ok) return { ok: false }
    const guild = await response.json()
    return { ok: true, iconUrl: discordGuildIconUrl(serverId, guild.icon) }
  } catch (error) {
    console.error('Error fetching Discord server icon:', error)
    return { ok: false }
  }
}
