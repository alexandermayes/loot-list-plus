import { NextResponse, after } from 'next/server'
import { guildHasPaidAccess } from '@/utils/feature-gate'
import { createTypedServiceRoleClient } from '@/utils/supabase/typed-service-role'
import { trackApiError } from '@/utils/analytics/server'
import { hashGuildApiKey, readBearerKey } from '@/lib/guild-api/keys'
import { parseLootHistoryQuery, readLootHistoryPage } from '@/lib/guild-api/loot-history'

export const dynamic = 'force-dynamic'

/** last_used_at only has to say whether a key is still in use, so write it once an hour at most. */
const LAST_USED_EVERY_MS = 60 * 60 * 1000

const answer = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * GET /api/v1/loot-history
 *
 * A guild's loot history for its own tools (GH #271). Read only.
 *
 * Authorization: Bearer <key>, a key an officer made in Guild settings. The key
 * decides the guild: nothing in the request can name another one. The guild
 * needs Premium, checked on every request before any of its loot is read.
 *
 * Query: from, to (YYYY-MM-DD, both included), limit (1 to 500, 100 if left
 * out), cursor (next_cursor of the page before). proxy.ts limits each address
 * to 60 requests a minute.
 */
export async function GET(request: Request) {
  try {
    const key = readBearerKey(request.headers.get('authorization'))
    if (!key) {
      return answer({ error: 'Send your API key as "Authorization: Bearer <key>"', code: 'invalid_key' }, 401)
    }

    const supabase = createTypedServiceRoleClient()
    const { data: apiKey, error: keyError } = await supabase
      .from('guild_api_keys')
      .select('id, guild_id, last_used_at, guilds(name)')
      .eq('key_hash', hashGuildApiKey(key))
      .maybeSingle()
    if (keyError) throw new Error(`Failed to read the API key: ${keyError.message}`)
    if (!apiKey) {
      return answer({ error: 'This API key does not exist or was deleted', code: 'invalid_key' }, 401)
    }

    if (!(await guildHasPaidAccess(supabase, apiKey.guild_id, 'guild_api'))) {
      return answer({ error: 'The API needs LootList+ Premium, and this guild does not have it', code: 'premium_required' }, 403)
    }

    const parsed = parseLootHistoryQuery(new URL(request.url).searchParams)
    if ('error' in parsed) return answer({ error: parsed.error, code: 'invalid_request' }, 400)

    const { awards, nextCursor } = await readLootHistoryPage(supabase, apiKey.guild_id, parsed.query)

    const now = new Date()
    if (!apiKey.last_used_at || now.getTime() - Date.parse(apiKey.last_used_at) > LAST_USED_EVERY_MS) {
      after(async () => {
        const { error } = await supabase.from('guild_api_keys').update({ last_used_at: now.toISOString() }).eq('id', apiKey.id)
        if (error) console.error('Failed to save when an API key was last used:', error)
      })
    }

    return answer({ guild: { id: apiKey.guild_id, name: apiKey.guilds.name }, data: awards, next_cursor: nextCursor })
  } catch (error) {
    console.error('Error in GET /api/v1/loot-history:', error)
    trackApiError('unknown', 'GET /api/v1/loot-history', error instanceof Error ? error : new Error(String(error)))
    return answer({ error: 'Internal server error', code: 'server_error' }, 500)
  }
}
