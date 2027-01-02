import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createTypedServiceRoleClient, type TypedServiceClient } from '@/utils/supabase/typed-service-role'
import { verifyPermission } from '@/utils/server-roles'
import { guildHasPaidAccess } from '@/utils/feature-gate'
import { logAudit } from '@/utils/audit/log'
import { trackApiError } from '@/utils/analytics/server'
import { GUILD_API_KEY_MAX_PER_GUILD, GUILD_API_KEY_NAME_MAX_LENGTH, generateGuildApiKey } from '@/lib/guild-api/keys'

/**
 * /api/guild-api-keys
 *
 * The keys for a guild's read-only API (GET /api/v1/loot-history, GH #271),
 * for officers who can manage settings. Making one needs Premium. Listing and
 * deleting don't, so a guild that stops paying can still clean up.
 */

// What the list shows. The hash never leaves the server.
const LISTED_COLUMNS = 'id, name, key_hint, created_at, last_used_at'

const fail = (error: string, status: number, code?: string) => NextResponse.json({ error, code }, { status })

function failUnexpectedly(route: string, error: unknown) {
  console.error(`Error in ${route}:`, error)
  trackApiError('unknown', route, error instanceof Error ? error : new Error(String(error)))
  return fail('Internal server error', 500)
}

async function authorize(guildId: unknown): Promise<{ userId: string; guildId: string; supabase: TypedServiceClient } | { response: NextResponse }> {
  const { user, error } = await getAuthenticatedUser()
  if (error || !user) return { response: fail('Unauthorized', 401) }
  if (typeof guildId !== 'string' || !guildId) return { response: fail('guild_id is required', 400) }

  const supabase = createTypedServiceRoleClient()
  const { hasPermission } = await verifyPermission(supabase, user.id, guildId, 'manage_settings')
  if (!hasPermission) return { response: fail('Only officers can manage API keys', 403) }
  return { userId: user.id, guildId, supabase }
}

export async function GET(request: NextRequest) {
  try {
    const access = await authorize(request.nextUrl.searchParams.get('guild_id'))
    if ('response' in access) return access.response

    const { data, error } = await access.supabase
      .from('guild_api_keys')
      .select(LISTED_COLUMNS)
      .eq('guild_id', access.guildId)
      .order('created_at', { ascending: true })
    if (error) throw new Error(`Failed to read API keys: ${error.message}`)
    return NextResponse.json({ keys: data ?? [] })
  } catch (error) {
    return failUnexpectedly('GET /api/guild-api-keys', error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const access = await authorize(body?.guild_id)
    if ('response' in access) return access.response
    const { userId, guildId, supabase } = access

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > GUILD_API_KEY_NAME_MAX_LENGTH) {
      return fail(`Name the key, in ${GUILD_API_KEY_NAME_MAX_LENGTH} characters or fewer.`, 400)
    }
    if (!(await guildHasPaidAccess(supabase, guildId, 'guild_api'))) {
      return fail('The API is a LootList+ Premium feature.', 403, 'premium_required')
    }

    const { count, error: countError } = await supabase
      .from('guild_api_keys')
      .select('id', { count: 'exact', head: true })
      .eq('guild_id', guildId)
    if (countError) throw new Error(`Failed to count API keys: ${countError.message}`)
    if ((count ?? 0) >= GUILD_API_KEY_MAX_PER_GUILD) {
      return fail(`A guild can have ${GUILD_API_KEY_MAX_PER_GUILD} keys. Delete one you no longer use first.`, 409)
    }

    const { key, keyHash, keyHint } = generateGuildApiKey()
    const { data, error } = await supabase
      .from('guild_api_keys')
      .insert({ guild_id: guildId, name, key_hash: keyHash, key_hint: keyHint, created_by: userId })
      .select(LISTED_COLUMNS)
      .single()
    if (error) throw new Error(`Failed to save an API key: ${error.message}`)

    await logAudit({
      supabase, guildId, tableName: 'guild_api_keys', recordId: data.id, action: 'INSERT', userId,
      newData: { name, key_hint: keyHint },
    })

    // The only time the key itself is ever sent.
    return NextResponse.json({ key, api_key: data }, { status: 201 })
  } catch (error) {
    return failUnexpectedly('POST /api/guild-api-keys', error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const access = await authorize(request.nextUrl.searchParams.get('guild_id'))
    if ('response' in access) return access.response
    const { userId, guildId, supabase } = access

    const id = request.nextUrl.searchParams.get('id')
    if (!id) return fail('id is required', 400)

    const { data, error } = await supabase
      .from('guild_api_keys')
      .delete()
      .eq('id', id)
      .eq('guild_id', guildId)
      .select('id, name, key_hint')
      .maybeSingle()
    if (error) throw new Error(`Failed to delete an API key: ${error.message}`)

    // Already gone is what the officer wanted.
    if (data) {
      await logAudit({
        supabase, guildId, tableName: 'guild_api_keys', recordId: data.id, action: 'DELETE', userId,
        oldData: { name: data.name, key_hint: data.key_hint },
      })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return failUnexpectedly('DELETE /api/guild-api-keys', error)
  }
}
