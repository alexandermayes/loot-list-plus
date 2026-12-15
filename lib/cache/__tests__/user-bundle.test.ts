import { describe, expect, it, vi } from 'vitest'
import { revalidateTag } from 'next/cache'
import { revalidateUserBundle } from '../user-bundle'

vi.mock('next/cache', () => ({ revalidateTag: vi.fn(), unstable_cache: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))

describe('revalidateUserBundle', () => {
  it('expires the bundle now instead of marking it stale, which would serve the old one once more', () => {
    revalidateUserBundle('user-1')
    expect(revalidateTag).toHaveBeenCalledWith('user-bundle:user-1', { expire: 0 })
  })
})
