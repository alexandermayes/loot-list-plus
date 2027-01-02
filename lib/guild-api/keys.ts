/**
 * Keys for the read-only guild API (GH #271). Server only.
 *
 * A key is `llp_` and 48 hex characters. The database holds its sha256 hash, so
 * the key itself can be shown once, when it is made.
 */
import { createHash, randomBytes } from 'crypto'

export const GUILD_API_KEY_MAX_PER_GUILD = 5
export const GUILD_API_KEY_NAME_MAX_LENGTH = 60

const KEY_PATTERN = /^llp_[0-9a-f]{48}$/

export function hashGuildApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** A new key, with what the database keeps of it. */
export function generateGuildApiKey(): { key: string; keyHash: string; keyHint: string } {
  const key = `llp_${randomBytes(24).toString('hex')}`
  return { key, keyHash: hashGuildApiKey(key), keyHint: key.slice(-4) }
}

/** The key in an Authorization header, or null when there isn't one shaped like ours. */
export function readBearerKey(authorization: string | null): string | null {
  const key = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1]
  return key && KEY_PATTERN.test(key) ? key : null
}
