import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CreateReserveRunModal } from '../CreateReserveRunModal'
import { FOREVER_RAID_ICON } from '@/utils/raidIcons'

// Hoisted mutable state so per-test values can be set before render while the
// vi.mock factories below (which vitest hoists to the top of the module) can
// still close over the same object.
const { guildState, tiersState, slowTierRender } = vi.hoisted(() => ({
  guildState: { activeGuild: null as { id: string; game?: string; active_expansion_id: string } | null },
  tiersState: {
    tiers: [] as { id: string; name: string; phase: number | null; list_mode?: 'known' | 'discovery' }[],
    eqArgs: [] as unknown[][],
  },
  slowTierRender: { tierName: null as string | null },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

// Applies the list_mode filter the way the database would (the column defaults
// to 'known'), so a missing filter shows up as a Discovery raid on screen.
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => {
        let listMode: unknown = null
        const query = {
          eq: (...args: unknown[]) => {
            tiersState.eqArgs.push(args)
            if (args[0] === 'list_mode') listMode = args[1]
            return query
          },
          order: () =>
            Promise.resolve({
              data: tiersState.tiers.filter((tier) => listMode === null || (tier.list_mode ?? 'known') === listMode),
              error: null,
            }),
        }
        return query
      },
    }),
  }),
}))

vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => ({ activeGuild: guildState.activeGuild }),
}))

vi.mock('@/app/contexts/NotificationContext', () => ({
  useNotification: () => ({ showNotification: vi.fn() }),
}))

vi.mock('@/utils/analytics/client', () => ({
  trackClientEvent: vi.fn(),
}))

vi.mock('@/app/components/ReserveItemPicker', () => ({
  default: () => null,
}))

// Delegates to the actual module for every raid name except the one armed by
// slowTierRender, so the other three tests render identically to today.
// getRaidIcon runs while rendering the commit that sets selectedTierId, so
// busy-waiting here makes that scheduler task overrun React's 5ms slice;
// React then yields before running the commit's passive effects, leaving the
// 'load items when tier changes' effect pending, the same state a loaded CI
// runner hit in PR #337.
vi.mock('@/utils/raidIcons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/raidIcons')>()
  return {
    ...actual,
    getRaidIcon: (name: string, game?: 'classic' | 'forever') => {
      if (slowTierRender.tierName === name) {
        slowTierRender.tierName = null
        const deadline = performance.now() + 30
        while (performance.now() < deadline) {
          // busy-wait
        }
      }
      return actual.getRaidIcon(name, game)
    },
  }
})

describe('CreateReserveRunModal, Forever vs Classic wording (EW-C8, EW-C9)', () => {
  beforeEach(() => {
    tiersState.tiers = []
    tiersState.eqArgs = []
    guildState.activeGuild = null
    slowTierRender.tierName = null
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ success: true, items: [] }) } as Response)
    ))
  })

  /**
   * This file's afterEach runs BEFORE the root-level afterEach registered in
   * vitest.setup.ts (RTL cleanup()). If this afterEach restores the real
   * fetch first, the component is still mounted when cleanup() runs next;
   * unmounting flushes any pending passive effect, so a still-pending 'load
   * items when tier changes' effect calls Node's real fetch with a relative
   * URL ("Failed to parse URL from /api/reserve-runs/items?raid_tier_id=t1",
   * the PR #337 CI flake). Unmounting while fetch is still stubbed removes
   * that window entirely.
   */
  function teardown() {
    cleanup()
    vi.unstubAllGlobals()
  }

  afterEach(teardown)

  it('Forever guild with no raid tiers: shows the raid-only step 1 copy and the Forever empty state, no Classic tiles, no "expansion" wording', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = []

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText('Not available for WoW Forever yet')).toBeInTheDocument()
    expect(screen.getByText('Pick a raid to get started')).toBeInTheDocument()

    expect(tiersState.eqArgs).toContainEqual(['expansion_id', 'exp-f'])

    for (const label of ['Classic', 'TBC', 'WotLK', 'Cata', 'MoP']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument()
    }

    expect(document.body.textContent?.toLowerCase()).not.toContain('expansion')
  })

  // The API answers 400 for a Discovery raid, so offering one was a dead end:
  // the officer filled in the whole form before being refused.
  it('Forever guild with only Discovery raids: offers none of them and says reserves are not available', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = [
      { id: 't1', name: 'Barrow Deeps', phase: 1, list_mode: 'discovery' },
      { id: 't2', name: 'Hyjal Summit', phase: 1, list_mode: 'discovery' },
    ]

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText('Not available for WoW Forever yet')).toBeInTheDocument()
    expect(screen.queryByText('Barrow Deeps')).not.toBeInTheDocument()
    expect(screen.queryByText('Hyjal Summit')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('Forever guild with a Known and a Discovery raid: offers only the Known one', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = [
      { id: 't1', name: 'Barrow Deeps', phase: 1, list_mode: 'discovery' },
      { id: 't2', name: "Onyxia's Lair", phase: 1, list_mode: 'known' },
    ]

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText("Onyxia's Lair")).toBeInTheDocument()
    expect(screen.queryByText('Barrow Deeps')).not.toBeInTheDocument()
  })

  it('Forever guild with a raid tier: shows the tier without clicking any tile', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = [{ id: 't1', name: 'Test Raid', phase: 1 }]

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText('Test Raid')).toBeInTheDocument()
  })

  it('Guild object with no game field behaves like Classic: shows the Expansion tiles and, after picking one, the Classic empty state', async () => {
    guildState.activeGuild = { id: 'g1', active_expansion_id: 'exp-c' } as unknown as { id: string; active_expansion_id: string }
    tiersState.tiers = []

    const user = userEvent.setup()
    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    expect(screen.getByText('Pick an expansion and raid to get started')).toBeInTheDocument()
    expect(screen.getByText('Expansion')).toBeInTheDocument()
    for (const label of ['Classic', 'TBC', 'WotLK', 'Cata', 'MoP']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }

    expect(tiersState.eqArgs).toHaveLength(0)

    await user.click(screen.getByText('Classic'))

    expect(await screen.findByText('No raid data available for this expansion yet.')).toBeInTheDocument()
  })

  // D-04 as amended 2026-10-14: the tier icon resolves by the guild's game, so
  // a Forever "Onyxia's Lair" tier never borrows the Classic Onyxia art.
  it('Forever guild: an "Onyxia\'s Lair" tier icon is the neutral icon, never the Classic Onyxia art', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = [{ id: 't1', name: "Onyxia's Lair", phase: 1 }]

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    const tierButton = (await screen.findByText("Onyxia's Lair")).closest('button')
    const icon = tierButton?.querySelector('img')
    expect(icon).not.toBeNull()
    expect(icon?.getAttribute('src')).not.toContain('achievement_boss_onyxia')
    expect(icon?.getAttribute('src')).toContain(FOREVER_RAID_ICON)
  })

  it('Guild object with no game field: an "Onyxia\'s Lair" tier icon is the Classic Onyxia art', async () => {
    guildState.activeGuild = { id: 'g1', active_expansion_id: 'exp-c' } as unknown as { id: string; active_expansion_id: string }
    tiersState.tiers = [{ id: 't1', name: "Onyxia's Lair", phase: 1 }]

    const user = userEvent.setup()
    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)
    await user.click(screen.getByText('Classic'))

    const tierButton = (await screen.findByText("Onyxia's Lair")).closest('button')
    expect(tierButton?.querySelector('img')?.getAttribute('src')).toContain('achievement_boss_onyxia')
  })

  it('teardown unmounts while fetch is still stubbed, so a pending tier effect never reaches the real fetch', async () => {
    guildState.activeGuild = { id: 'g1', game: 'forever', active_expansion_id: 'exp-f' }
    tiersState.tiers = [{ id: 't1', name: 'Test Raid', phase: 1 }]
    slowTierRender.tierName = 'Test Raid'

    const fetchMock = globalThis.fetch as Mock

    render(<CreateReserveRunModal open={true} onClose={vi.fn()} />)

    // Not findByText/waitFor: RTL's async wrapper drains with a
    // setTimeout(0) afterwards, which can let the pending effect run first
    // and would make this guard non-deterministic.
    await new Promise<void>((resolve) => {
      if (screen.queryByText('Test Raid')) {
        resolve()
        return
      }
      const observer = new MutationObserver(() => {
        if (screen.queryByText('Test Raid')) {
          observer.disconnect()
          resolve()
        }
      })
      observer.observe(document.body, { subtree: true, childList: true, characterData: true })
    })

    // If this ever fails after a React upgrade, the scheduler no longer
    // leaves the effect pending and this guard must be re-derived, not
    // deleted.
    expect(fetchMock).not.toHaveBeenCalledWith('/api/reserve-runs/items?raid_tier_id=t1')

    teardown()

    expect(fetchMock).toHaveBeenCalledWith('/api/reserve-runs/items?raid_tier_id=t1')
  })
})
