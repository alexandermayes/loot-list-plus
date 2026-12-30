import { describe, expect, it, vi } from 'vitest'
import { revalidateTag } from 'next/cache'
import { getCachedUserBundle, revalidateUserBundle } from '../user-bundle'
import { createServiceRoleClient } from '@/utils/supabase/service-role'

vi.mock('next/cache', () => ({ revalidateTag: vi.fn(), unstable_cache: vi.fn((load: unknown) => load) }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))

describe('revalidateUserBundle', () => {
  it('expires the bundle now instead of marking it stale, which would serve the old one once more', () => {
    revalidateUserBundle('user-1')
    expect(revalidateTag).toHaveBeenCalledWith('user-bundle:user-1', { expire: 0 })
  })
})

describe('getCachedUserBundle', () => {
  it('carries the Discord link, so a linked guild never renders as unlinked first', async () => {
    const selects: Record<string, string> = {}
    vi.mocked(createServiceRoleClient).mockReturnValue({
      from(table: string) {
        const result = { data: table === 'characters' ? [{ id: 'char-1' }] : [], error: null }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const query: any = {
          select: (columns: string) => { selects[table] = columns; return query },
          eq: () => query,
          in: () => query,
          order: () => query,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
        }
        return query
      },
    } as never)

    await getCachedUserBundle('user-1')

    const guildColumns = selects.character_guild_memberships.split('guild:guilds')[1]
    expect(guildColumns).toMatch(/\bdiscord_server_id\b/)
  })
})
