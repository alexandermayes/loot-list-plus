import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import LootSubmissionsContent from '../LootSubmissionsContent'

// What an officer can trust on the review page: a note survives a failed save,
// a list that did not load cannot be judged, and nothing is called empty or
// deleted while the page does not know what is in it.

const hoisted = vi.hoisted(() => {
  type Result = { data: unknown; error: { message: string } | null }
  const state = {
    tables: {} as Record<string, Result | Promise<Result>>,
    review: { ok: true, body: {} as Record<string, unknown> },
    countsOk: true,
    notes: {} as Record<string, string> | null,
    /** Set to hold back the answer for one list's note. */
    noteGates: {} as Record<string, Promise<void>>,
    team: { activeTeamId: null as string | null },
  }
  const supabase = {
    from: (table: string) => {
      const link: Record<string, unknown> = {}
      for (const method of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit', 'single', 'maybeSingle']) link[method] = () => link
      link.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(state.tables[table] ?? { data: null, error: null }).then(resolve, reject)
      return link
    },
  }
  return { state, supabase, showNotification: vi.fn(), setTeam: vi.fn(), router: { push: vi.fn() }, fetch: vi.fn() }
})

vi.mock('next/navigation', () => ({ useRouter: () => hoisted.router }))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => hoisted.supabase }))
vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    activeGuild: { id: 'guild-1', name: 'Test guild', active_expansion_id: 'exp-1' },
    loading: false,
    hasPermission: () => true,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: hoisted.showNotification }) }))
vi.mock('@/app/hooks/useRaidTeam', () => ({
  useRaidTeam: () => ({ activeTeamId: hoisted.state.team.activeTeamId, teams: [], hasTeams: false, setTeam: hoisted.setTeam }),
}))
vi.mock('@/app/hooks/usePendingSubmissionCount', () => ({ notifySubmissionChanged: vi.fn() }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))

const { state } = hoisted
const submission = (id: string, name: string, status = 'pending', resubmission_count = 0) => ({
  id, status, resubmission_count, submitted_at: '2026-12-01T00:00:00Z', review_notes: null,
  character_id: `char-${id}`, expansion_id: 'exp-1', phase: 1,
  character: { name, class: { name: 'Mage', color_hex: '#3FC7EB' } },
})
const FAILED = { data: null, error: { message: 'boom' } }
const detail = { rank: 50, slot: 1, removed_at: null, loot_item: { id: 'item-1', name: 'Test Blade', boss_name: 'Boss', item_slot: 'Weapon', wowhead_id: 1, classification: null, kind: 'item', need_key: null, raid_tier_id: 't1', raid_tier: null } }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  hoisted.showNotification.mockClear()
  hoisted.setTeam.mockClear()
  state.review = { ok: true, body: {} }
  state.countsOk = true
  state.notes = {}
  state.noteGates = {}
  state.team.activeTeamId = null
  state.tables = {
    expansions: { data: { id: 'exp-1', name: 'Classic', phase_groups: null }, error: null },
    raid_tiers: { data: [{ name: 'Molten Core', phase: 1 }], error: null },
    loot_submissions: { data: [submission('a', 'Aldra'), submission('b', 'Borin')], error: null },
    loot_submission_items: { data: [detail], error: null },
  }
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  hoisted.fetch.mockReset().mockImplementation(async (url: string) => {
    if (url.includes('/notes')) {
      const notes = state.notes
      await state.noteGates[new URL(url, 'http://localhost').searchParams.get('submission_id') ?? '']
      return { ok: notes !== null, json: async () => ({ notes }) }
    }
    if (url.includes('item-counts')) return { ok: state.countsOk, json: async () => ({ a: 3, b: 4 }) }
    return { ok: state.review.ok, json: async () => state.review.body }
  })
  vi.stubGlobal('fetch', hoisted.fetch)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function openList(name: string) {
  await userEvent.click(await screen.findByText(name))
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => expect(within(dialog).queryAllByText(/Test Blade|Couldn't load this list/).length).toBeGreaterThan(0))
  return dialog
}

describe('LootSubmissionsContent review dialog (LS-02)', () => {
  it('is named after the raider, fills the screen on a phone and closes on Escape', async () => {
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    expect(dialog).toHaveAccessibleName('Loot List review for Aldra Mage')
    expect(dialog).toHaveClass('h-dvh', 'max-h-[100dvh]', 'sm:h-auto', 'sm:max-h-[85vh]')
    expect(dialog).not.toHaveClass('max-h-[95vh]')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it.each([
    ['item', detail, ['Rank', 'Item #1', 'Item #2']],
    ['five-need', { ...detail, loot_item: { ...detail.loot_item, name: 'Test Blade need', kind: 'need', need_key: 'trinket' } }, ['Rank', 'Need']],
  ])('heads the columns of an %s list with what they hold', async (_label, row, headings) => {
    state.tables.loot_submission_items = { data: [row], error: null }
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    expect(within(dialog).getAllByRole('columnheader').map(th => th.textContent)).toEqual(headings)
  })
})

describe('LootSubmissionsContent rejection note', () => {
  it.each([
    ['a first submission', 0, 'Reject'],
    ['a resubmitted list', 1, 'Reject changes'],
  ])('stays with the open dialog when rejecting %s fails', async (_label, count, button) => {
    state.tables.loot_submissions = { data: [submission('a', 'Aldra', 'pending', count)], error: null }
    state.review = { ok: false, body: { error: 'Server is down' } }
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    await userEvent.type(within(dialog).getByRole('textbox'), 'Swap rank 50')
    await userEvent.click(within(dialog).getByRole('button', { name: button }))
    await waitFor(() => expect(hoisted.showNotification).toHaveBeenCalledWith('error', 'Server is down'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Review notes/ })).toHaveValue('Swap rank 50')

    state.review = { ok: true, body: {} }
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: button }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('comes back when the list is closed and opened again, and stays off other lists', async () => {
    render(<LootSubmissionsContent />)
    let dialog = await openList('Aldra')
    await userEvent.type(within(dialog).getByRole('textbox'), 'Swap rank 50')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    dialog = await openList('Borin')
    expect(within(dialog).getByRole('textbox')).toHaveValue('')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    dialog = await openList('Aldra')
    expect(within(dialog).getByRole('textbox')).toHaveValue('Swap rank 50')
  })
})

describe('LootSubmissionsContent failed reads', () => {
  it('says the lists did not load instead of "No submissions yet", and retries', async () => {
    const lists = state.tables.loot_submissions
    state.tables.loot_submissions = FAILED
    render(<LootSubmissionsContent />)
    expect(await screen.findByText(/Couldn't load Loot Lists/)).toBeInTheDocument()
    expect(screen.queryByText('No submissions yet')).not.toBeInTheDocument()
    state.tables.loot_submissions = lists
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Aldra')).toBeInTheDocument()
  })

  it.each(['loot_submission_items', 'loot_submission_snapshots'])('blocks the decision when %s did not load', async table => {
    state.tables[table] = FAILED
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    await userEvent.type(within(dialog).getByRole('textbox'), 'note')
    expect(within(dialog).getByRole('button', { name: 'Approve' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Reject' })).toBeDisabled()
  })

  it('leaves the count out when it could not be read, rather than showing 0', async () => {
    state.countsOk = false
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    expect(screen.queryByText(/0 items/)).not.toBeInTheDocument()
  })

  it('says 1 item, not 1 items', async () => {
    hoisted.fetch.mockImplementation(async () => ({ ok: true, json: async () => ({ a: 1, b: 4 }) }))
    render(<LootSubmissionsContent />)
    expect(await screen.findByText(/^1 item • Submitted/)).toBeInTheDocument()
    expect(screen.getByText(/^4 items • Submitted/)).toBeInTheDocument()
  })
})

describe('LootSubmissionsContent filters and bulk delete', () => {
  it('offers a way back when the filters hide every list', async () => {
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    await userEvent.type(screen.getByPlaceholderText('Search raiders...'), 'zzz')
    expect(screen.getByText('No lists match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show all lists' }))
    expect(await screen.findByText('Aldra')).toBeInTheDocument()
  })

  it('names how many lists a bulk delete covers', async () => {
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    await userEvent.click(screen.getByRole('button', { name: 'Delete all' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Delete 2 lists' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Keep lists' })).toBeInTheDocument()
  })

  it('shows no lists and allows no bulk delete until the picked team is known', async () => {
    state.team.activeTeamId = 'team-1'
    let answer!: (r: { data: unknown; error: null }) => void
    state.tables.raid_team_members = new Promise(resolve => { answer = resolve })
    render(<LootSubmissionsContent />)
    const deleteAll = await screen.findByRole('button', { name: 'Delete all' })
    expect(deleteAll).toBeDisabled()
    expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
    answer({ data: [{ character_id: 'char-b' }], error: null })
    expect(await screen.findByText('Borin')).toBeInTheDocument()
    expect(screen.queryByText('Aldra')).not.toBeInTheDocument()
    expect(deleteAll).toBeEnabled()
  })
})

describe('LootSubmissionsContent won items', () => {
  const award = (wowhead_id: number) => ({ awarded_date: '2026-12-18', loot_item: { id: `award-${wowhead_id}`, wowhead_id, kind: 'item' } })

  it('marks an item the raider already won, in the table and on the phone card', async () => {
    state.tables.loot_history = { data: [award(1)], error: null }
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    expect(await within(dialog).findAllByText('Won Dec 18')).toHaveLength(2)
  })

  it('leaves an item open when the award was for something else', async () => {
    state.tables.loot_history = { data: [award(2)], error: null }
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    expect(within(dialog).queryByText(/^Won/)).not.toBeInTheDocument()
  })

  it('still opens the list for review when the awards did not load', async () => {
    state.tables.loot_history = FAILED
    render(<LootSubmissionsContent />)
    const dialog = await openList('Aldra')
    expect(within(dialog).getAllByText('Test Blade').length).toBeGreaterThan(0)
    expect(within(dialog).queryByText(/^Won/)).not.toBeInTheDocument()
  })
})

describe('LootSubmissionsContent note from the raider', () => {
  it('marks the list and shows the note in its review dialog only', async () => {
    state.notes = { a: 'Swapped my ring.\nBiS changed.' }
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    expect(screen.getAllByText('Has a note')).toHaveLength(1)
    let dialog = await openList('Aldra')
    const note = within(dialog).getByRole('region', { name: 'Note from Aldra' })
    expect(note).toHaveTextContent('Swapped my ring. BiS changed.')
    expect(within(note).getByText(/Swapped/)).toHaveClass('whitespace-pre-wrap', 'break-words')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    dialog = await openList('Borin')
    expect(within(dialog).queryByText(/Note from|Couldn't load notes/)).not.toBeInTheDocument()
  })

  it.each([['another note', 'Second note'], ['no note', null]])('shows what came with a resubmission sent while the page was open: %s', async (_label, resent) => {
    state.notes = { a: 'First note' }
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    state.notes = resent ? { a: resent } : {}
    const dialog = await openList('Aldra')
    expect(within(dialog).queryByText('First note')).not.toBeInTheDocument()
    if (resent) expect(within(dialog).getByText(resent)).toBeInTheDocument()
    // The card follows, since a list can be approved from it.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryAllByText('Has a note')).toHaveLength(resent ? 1 : 0)
  })

  it('ignores a late note for a list that is no longer open', async () => {
    let release = () => {}
    state.noteGates.a = new Promise(resolve => { release = resolve })
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    state.notes = { a: 'From Aldra', b: 'From Borin' }
    await userEvent.click(screen.getByText('Aldra'))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }))
    const dialog = await openList('Borin')
    expect(within(dialog).getByText('From Borin')).toBeInTheDocument()
    await act(async () => { release() })
    expect(within(dialog).getByText('From Borin')).toBeInTheDocument()
    expect(within(dialog).queryByText('From Aldra')).not.toBeInTheDocument()
  })

  it('never falls back to the note the page loaded with when the current one cannot be read', async () => {
    state.notes = { a: 'First note' }
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    state.notes = null
    const dialog = await openList('Aldra')
    expect(within(dialog).getByText(/^Couldn't load notes from raiders/)).toBeInTheDocument()
    expect(within(dialog).queryByText('First note')).not.toBeInTheDocument()
    state.notes = { a: 'Second note' }
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(await within(dialog).findByText('Second note')).toBeInTheDocument()
  })

  it('says when notes could not be read, still allows a decision, and retries', async () => {
    state.notes = null
    render(<LootSubmissionsContent />)
    await screen.findByText('Aldra')
    expect(screen.getAllByText("Notes didn't load")).toHaveLength(2)
    const dialog = await openList('Aldra')
    expect(within(dialog).getByText(/^Couldn't load notes from raiders/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Approve' })).toBeEnabled()
    state.notes = { a: 'Swapped my ring.' }
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(await within(dialog).findByText('Swapped my ring.')).toBeInTheDocument()
    expect(screen.queryByText("Notes didn't load")).not.toBeInTheDocument()
  })
})
