import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import LootSettingsContent from '../LootSettingsContent'
import { LOOT_STYLE_PRESETS } from '@/domain/guild/loot-style-presets'

// Milliseconds each page render blocks for, to stand in for a slow device.
const renderCost = vi.hoisted(() => ({ ms: 0 }))

// One stable object: the page reloads its data whenever activeGuild changes
// identity, so a fresh object per render would loop forever.
const guildContext = vi.hoisted(() => {
  const forGuild = (id: string) => ({
    activeGuild: { id, active_expansion_id: null },
    activeMember: { id: 'member-1' },
    loading: false,
    isOfficer: true,
    hasPermission: () => true,
  })
  return { forGuild, value: forGuild('guild-1') }
})
vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => guildContext.value }))
vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})
vi.mock('@/app/components/ExpansionGuard', () => ({
  ExpansionGuard: ({ children }: { children: ReactNode }) => {
    const end = performance.now() + renderCost.ms
    while (performance.now() < end) {
      // Busy on purpose: a timer would let the page's own timers run on time.
    }
    return <>{children}</>
  },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))

// The page lazy-loads its modals and tabs. Run each loader on first render so
// the real SettingsModal mounts, without importing the tabs this test never opens.
vi.mock('next/dynamic', async () => {
  const React = await import('react')
  return {
    default: (loader: () => Promise<unknown>) => {
      function Lazy(props: Record<string, unknown>) {
        const [Component, setComponent] = React.useState<React.ComponentType<Record<string, unknown>> | null>(null)
        React.useEffect(() => {
          let live = true
          void loader().then((mod) => {
            const resolved = (typeof mod === 'function' ? mod : (mod as { default: unknown }).default) as React.ComponentType<Record<string, unknown>>
            if (live) setComponent(() => resolved)
          })
          return () => {
            live = false
          }
        }, [])
        return Component ? <Component {...props} /> : null
      }
      return Lazy
    },
  }
})

// Every table read resolves to an empty result; the page only needs the
// settings route and the empty class, spec and role lists.
vi.mock('@/utils/supabase/client', () => {
  function from() {
    const result = { data: [], error: null }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: () => chain,
      single: () => Promise.resolve({ data: null, error: null }),
      then: (onResolve: (v: unknown) => unknown, onReject: (e: unknown) => unknown) =>
        Promise.resolve(result).then(onResolve, onReject),
    }
    return chain
  }
  return { createClient: () => ({ from }) }
})

interface Recorded {
  url: string
  method: string
  body: { guild_id: string; settings: Record<string, unknown> } | undefined
}

let requests: Recorded[] = []

// An existing guild: no preset chosen and one knob moved off every preset.
const STORED_SETTINGS = {
  ...LOOT_STYLE_PRESETS.reward_attendance.knobs,
  max_attendance_bonus: 3,
  loot_style: null,
  decimal_places: 2,
  rank_modifiers: {},
  role_modifiers: {},
}

// Each settings GET takes the next status in the list; the last one repeats.
// Saves work unless given their own statuses.
function installFetch(options: { stored?: Record<string, unknown>; statuses?: number[]; saveStatuses?: number[] } = {}) {
  const stored = options.stored ?? STORED_SETTINGS
  const statuses = [...(options.statuses ?? [200])]
  const saveStatuses = [...(options.saveStatuses ?? [])]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      requests.push({ url, method, body })

      if (url.startsWith('/api/guild-settings') && method === 'GET') {
        const status = statuses.length > 1 ? statuses.shift()! : statuses[0]
        return {
          ok: status === 200,
          status,
          statusText: '',
          json: async () => ({ settings: stored }),
        }
      }
      if (url === '/api/guild-settings' && method === 'PUT') {
        const status = saveStatuses.shift() ?? 200
        return { ok: status === 200, status, json: async () => ({ success: status === 200 }) }
      }
      return { ok: true, status: 200, json: async () => ({}) }
    }),
  )
}

beforeEach(() => {
  requests = []
  renderCost.ms = 0
  guildContext.value = guildContext.forGuild('guild-1')
  installFetch()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openSettingsModal(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Loot settings/ }))
}

describe('LootSettingsContent loot style autosave', () => {
  it('sends the preset knobs and loot_style in one autosaved PUT after the officer confirms', async () => {
    const user = userEvent.setup()
    render(<LootSettingsContent />)

    await openSettingsModal(user)

    await user.click(await screen.findByRole('radio', { name: /Officers decide/ }))
    await user.click(await screen.findByRole('button', { name: 'Use Officers decide, score advises' }))

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1))
    const put = requests.find((r) => r.method === 'PUT')!
    expect(put.url).toBe('/api/guild-settings')
    expect(put.body?.guild_id).toBe('guild-1')
    expect(put.body?.settings.loot_style).toBe('officers_decide')
    for (const [key, value] of Object.entries(LOOT_STYLE_PRESETS.officers_decide.knobs)) {
      expect(put.body?.settings[key], key).toBe(value)
    }
  })

  it('saves nothing when nobody edits, even when the page renders slowly', async () => {
    renderCost.ms = 150
    render(<LootSettingsContent />)
    await screen.findByRole('button', { name: /Loot settings/ })

    // Longer than the 800 ms autosave delay plus the slow renders.
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(requests.filter((r) => r.method === 'GET')).not.toHaveLength(0)
    expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(0)
  })

  it('keeps the stored loot_style in the autosave of a later knob edit', async () => {
    installFetch({ stored: { ...STORED_SETTINGS, ...LOOT_STYLE_PRESETS.officers_decide.knobs, loot_style: 'officers_decide' } })
    const user = userEvent.setup()
    render(<LootSettingsContent />)
    await openSettingsModal(user)

    // A matching preset collapses Fine-tune; open it and change one general setting.
    await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))
    await user.selectOptions(screen.getByDisplayValue('Two decimals (e.g., 42.50)'), '1')

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1))
    const settings = requests.find((r) => r.method === 'PUT')!.body?.settings
    expect(settings?.decimal_places).toBe(1)
    expect(settings?.loot_style).toBe('officers_decide')
  })

  it.each([
    ['sends the stored team attendance setting back', { combined_team_attendance: true }, true],
    // The column is added just before the code that uses it goes live.
    ['leaves it out when the database has no such column', {}, undefined],
  ])('%s with a later edit', async (_name, stored, sent) => {
    installFetch({ stored: { ...STORED_SETTINGS, ...stored } })
    const user = userEvent.setup()
    render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.selectOptions(await screen.findByDisplayValue('Two decimals (e.g., 42.50)'), '1')

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1))
    const settings = requests.find((r) => r.method === 'PUT')!.body!.settings
    expect(settings.decimal_places).toBe(1)
    expect('combined_team_attendance' in settings).toBe(sent !== undefined)
    expect(settings.combined_team_attendance).toBe(sent)
  })

  it.each([
    ['sends the stored vacation week rules back', { vacation_weeks_enabled: true, vacation_weeks_required: 10, vacation_weeks_max_banked: 2 }],
    ['leaves them out when the database has no such columns', {}],
  ])('%s with a later edit', async (_name, stored) => {
    installFetch({ stored: { ...STORED_SETTINGS, ...stored } })
    const user = userEvent.setup()
    render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.selectOptions(await screen.findByDisplayValue('Two decimals (e.g., 42.50)'), '1')

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1))
    const settings = requests.find((r) => r.method === 'PUT')!.body!.settings
    expect(Object.fromEntries(Object.entries(settings).filter(([field]) => field.startsWith('vacation_weeks')))).toEqual(stored)
  })

  it('saves an edit made just before leaving the page', async () => {
    installFetch({ stored: { ...STORED_SETTINGS, ...LOOT_STYLE_PRESETS.officers_decide.knobs, loot_style: 'officers_decide' } })
    const user = userEvent.setup()
    const { unmount } = render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))
    await user.selectOptions(screen.getByDisplayValue('Two decimals (e.g., 42.50)'), '1')
    unmount()

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(1))
    expect(requests.find((r) => r.method === 'PUT')!.body?.settings.decimal_places).toBe(1)
  })

  it('tries a failed save again on leaving, but never over a newer one', async () => {
    const stored = { ...STORED_SETTINGS, ...LOOT_STYLE_PRESETS.officers_decide.knobs, loot_style: 'officers_decide' }
    const decimals = () => requests.filter((r) => r.method === 'PUT').map((r) => r.body?.settings.decimal_places)
    const user = userEvent.setup()

    installFetch({ stored, saveStatuses: [500] })
    const alone = render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))
    await user.selectOptions(screen.getByDisplayValue('Two decimals (e.g., 42.50)'), '1')
    await waitFor(() => expect(decimals()).toEqual([1]), { timeout: 2000 })
    alone.unmount()
    await waitFor(() => expect(decimals()).toEqual([1, 1]))

    // The first save is still out when the second edit is queued behind it, then it fails.
    requests = []
    installFetch({ stored })
    const answered = fetch
    let failFirst: (() => void) | undefined
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await answered(input, init)
      if (init?.method !== 'PUT' || failFirst) return response
      await new Promise<void>((resolve) => { failFirst = resolve })
      return { ok: false, status: 500, json: async () => ({}) }
    }))
    const { unmount } = render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))
    await user.selectOptions(screen.getByDisplayValue('Two decimals (e.g., 42.50)'), '1')
    await waitFor(() => expect(failFirst).toBeDefined(), { timeout: 2000 })
    await user.selectOptions(screen.getByDisplayValue('One decimal (e.g., 42.5)'), '0')
    await new Promise((resolve) => setTimeout(resolve, 1000))
    failFirst!()
    await waitFor(() => expect(decimals()).toEqual([1, 0]))
    unmount()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(decimals()).toEqual([1, 0])
  })

  it("never saves one guild's settings into another whose own did not load", async () => {
    installFetch({ stored: { ...STORED_SETTINGS, ...LOOT_STYLE_PRESETS.officers_decide.knobs, loot_style: 'officers_decide' }, statuses: [200, 503] })
    const user = userEvent.setup()
    const { rerender } = render(<LootSettingsContent />)
    await openSettingsModal(user)
    await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))

    guildContext.value = guildContext.forGuild('guild-2')
    rerender(<LootSettingsContent />)
    await openSettingsModal(user).catch(() => {})
    await screen.findByText("Couldn't load your loot style.")
    const decimals = screen.queryByDisplayValue('Two decimals (e.g., 42.50)')
    if (!decimals) await user.click(await screen.findByRole('button', { name: /Fine-tune/ }))
    await user.selectOptions(screen.getByDisplayValue('Two decimals (e.g., 42.50)'), '1')
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(0)
  })

  it('shows the load error, saves nothing, and Retry loading it loads the stored style', async () => {
    installFetch({
      stored: { ...STORED_SETTINGS, ...LOOT_STYLE_PRESETS.even_rotation.knobs, loot_style: 'even_rotation' },
      statuses: [503, 200],
    })
    const user = userEvent.setup()
    render(<LootSettingsContent />)
    await screen.findByRole('button', { name: /Loot settings/ })
    await openSettingsModal(user)

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText("Couldn't load your loot style.")).toBeInTheDocument()
    // Defaults must never be written over a row we could not read.
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(0)

    await user.click(within(alert).getByRole('button', { name: 'Retry loading it' }))

    await waitFor(() => expect(screen.queryByText("Couldn't load your loot style.")).not.toBeInTheDocument())
    expect(screen.getByRole('radio', { name: /Even rotation/ })).toBeChecked()
  })
})
