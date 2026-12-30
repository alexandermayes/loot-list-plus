/** The CDN URL for a Discord server's icon hash, or null for a server with no icon. */
export function discordGuildIconUrl(serverId: string, iconHash: unknown): string | null {
  if (typeof iconHash !== 'string' || iconHash === '') return null
  const extension = iconHash.startsWith('a_') ? 'gif' : 'png'
  return `https://cdn.discordapp.com/icons/${serverId}/${iconHash}.${extension}?size=256`
}
