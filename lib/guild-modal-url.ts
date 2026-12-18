import type { GameVersion } from '@/domain/expansion/game'

/** The query param GuildModalFromUrl reads to open a guild dialog. */
export const GUILD_MODAL_PARAM = 'openGuildModal'

/** The dashboard, with the create guild dialog open. */
export function createGuildModalPath(game?: GameVersion): string {
  return `/overview?${GUILD_MODAL_PARAM}=create${game ? `&game=${game}` : ''}`
}

/** The dashboard, with the join dialog open on the user's Discord servers. */
export const DISCORD_JOIN_MODAL_PATH = `/overview?${GUILD_MODAL_PARAM}=discord`
