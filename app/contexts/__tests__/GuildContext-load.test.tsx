import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { GuildContextProvider, useGuildActions, useGuildData } from '../GuildContext'

// A failed read must not look like "you have no guild", and must never clear
// or replace the guild the person last had open.

const hoisted = vi.hoisted(() => {
  type Result = { data: unknown; error: unknown }
  const state = { tables: {} as Record<string, Result>, auth: {} as { data: { user: unknown }; error: unknown }, writes: [] as string[] }
  const supabase = {
    auth: {
      getUser: async () => state.auth,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table: string) => {
      const link: Record<string, unknown> = {}
      for (const method of ['select', 'eq', 'in', 'order', 'limit', 'single', 'maybeSingle']) link[method] = () => link
      for (const method of ['update', 'upsert', 'insert', 'delete']) link[method] = () => { state.writes.push(`${method} ${table}`); return link }
      link.then = (resolve: (r: Result) => unknown) => Promise.resolve(state.tables[table] ?? { data: null, error: null }).then(resolve)
      return link
    },
  }
  return { state, supabase, showNotification: vi.fn() }
})

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/overview' }))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => hoisted.supabase }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: hoisted.showNotification }) }))
vi.mock('@/app/(app)/PrefetchProvider', () => ({ usePrefetchedGuildData: () => null }))
vi.mock('posthog-js', () => ({ default: { group: vi.fn(), register: vi.fn(), unregister: vi.fn(), identify: vi.fn(), startSessionRecording: vi.fn() } }))

const { state } = hoisted
const FAILED = { data: null, error: { message: 'boom' } }
const guild = { id: 'guild-2', name: 'Second guild', created_by: 'other', guild_roles: [] }

function Probe() {
  const { activeGuild, loading, loadFailed } = useGuildData()
  const { refreshGuilds } = useGuildActions()
  return <button onClick={refreshGuilds}>{loading ? 'loading' : `${activeGuild?.name ?? 'none'} ${loadFailed ? 'failed' : 'ok'}`}</button>
}
const show = () => render(<GuildContextProvider><Probe /></GuildContextProvider>)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  hoisted.showNotification.mockClear()
  state.writes = []
  state.auth = { data: { user: { id: 'user-1' } }, error: null }
  state.tables = {
    characters: { data: [{ id: 'char-1', name: 'Aldra' }], error: null },
    user_active_characters: { data: { active_character_id: 'char-1', active_guild_id: 'guild-2' }, error: null },
    character_guild_memberships: { data: [{ id: 'm-1', character_id: 'char-1', guild_id: 'guild-2', role: 'Member', character: { name: 'Aldra' }, guild }], error: null },
  }
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('GuildContext loading', () => {
  it('opens the saved guild', async () => {
    show()
    expect(await screen.findByText('Second guild ok')).toBeInTheDocument()
    expect(state.writes).toEqual([])
  })

  it.each(['characters', 'user_active_characters', 'character_guild_memberships'])('reports a failed %s read, writes nothing, and recovers', async table => {
    const good = state.tables[table]
    state.tables[table] = FAILED
    show()
    expect(await screen.findByText('none failed')).toBeInTheDocument()
    expect(state.writes).toEqual([])
    state.tables[table] = good
    await userEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('Second guild ok')).toBeInTheDocument()
  })

  it('keeps the open guild when a later refresh fails or loses the network', async () => {
    show()
    await screen.findByText('Second guild ok')
    state.tables.character_guild_memberships = FAILED
    await userEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('Second guild failed')).toBeInTheDocument()
    state.auth = { data: { user: null }, error: Object.assign(new Error('offline'), { name: 'AuthRetryableFetchError' }) }
    await userEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(screen.getByText('Second guild failed')).toBeInTheDocument())
    expect(state.writes).toEqual([])
  })

  it('still clears a saved guild the person has really left', async () => {
    state.tables.character_guild_memberships = { data: [], error: null }
    show()
    expect(await screen.findByText('none ok')).toBeInTheDocument()
    expect(state.writes).toEqual(['update user_active_characters'])
  })
})
