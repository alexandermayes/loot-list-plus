import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '../admin'
import { createServiceRoleClient } from '../service-role'

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({})) }))

const URL = 'https://project.supabase.test'

describe.each([
  ['createServiceRoleClient', createServiceRoleClient],
  ['createAdminClient', createAdminClient],
])('%s key choice', (_name, create) => {
  beforeEach(() => {
    vi.mocked(createClient).mockClear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL)
    vi.stubEnv('SUPABASE_SECRET_KEY', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('uses the Vercel-managed key when both are set', () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'managed')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'by-hand')
    create()
    expect(createClient).toHaveBeenCalledWith(URL, 'managed', expect.anything())
  })

  it('falls back to the hand-set key when the managed one is blank', () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'by-hand')
    create()
    expect(createClient).toHaveBeenCalledWith(URL, 'by-hand', expect.anything())
  })

  it('throws without building a client when neither is set', () => {
    expect(() => create()).toThrow()
    expect(createClient).not.toHaveBeenCalled()
  })
})
