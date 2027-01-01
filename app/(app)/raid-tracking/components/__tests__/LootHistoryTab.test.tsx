import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import LootHistoryTab from '../LootHistoryTab'

const context = vi.hoisted(() => ({
  canManageLoot: true,
  showNotification: vi.fn(),
  expansions: {} as { guildExpansions: { expansion_id: string; expansion_name: string }[] },
  /** What the read of the raids answers next. */
  raids: (async () => ({ data: null, error: null })) as () => Promise<unknown>,
}))

vi.mock('@/app/contexts/GuildContext', () => {
  const activeGuild = { id: 'guild-1' }
  return { useGuildContext: () => ({ activeGuild, hasPermission: () => context.canManageLoot }) }
})
vi.mock('@/app/contexts/ExpansionContext', () => ({ useExpansionData: () => context.expansions }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: context.showNotification }) }))
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))
vi.mock('@/utils/supabase/client', () => {
  const query = { select: () => query, in: () => query, order: () => context.raids() }
  const client = { from: () => query }
  return { createClient: () => client }
})

const ERROR = "Couldn't load loot history. Try again."
const EMPTY = 'No loot awards found'
const LISTS_ERROR = "Couldn't load phases and raids. Try again."

const expansion = (id: string, name: string) => ({ guildExpansions: [{ expansion_id: id, expansion_name: name }] })
const raids = async () => ({
  data: [
    { id: 'tier-1', name: 'Molten Core', expansion_id: 'exp-1', phase: 1 },
    { id: 'tier-2', name: 'Blackwing Lair', expansion_id: 'exp-1', phase: 2 },
  ],
  error: null,
})
const raidsFailed = async () => ({ data: null, error: { message: 'boom' } })

const award = (id: string) => ({
  id, item_name: `Item ${id}`, character_id: 'char-a', character_name: 'Aldra', awarded_date: '2026-12-01',
  boss_name: 'Ragnaros', raid_tier_name: 'Molten Core',
})
const loot = (ids: string[], total = ids.length) => ({ ok: true, json: async () => ({ data: ids.map(award), pagination: { total } }) })
const failed = () => ({ ok: false, json: async () => ({ error: 'Internal server error' }) })

/** What the route answers next. */
let answer: (params: URLSearchParams) => unknown
const requests = () => vi.mocked(fetch).mock.calls.map(([url]) => new URLSearchParams(String(url).split('?')[1]))
const lastRequest = () => Object.fromEntries(requests().at(-1)!)

const seen = (id: string) => screen.queryAllByText(`Item ${id}`).length > 0
const shows = (id: string) => waitFor(() => expect(seen(id)).toBe(true))
const tryAgain = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
const loadMore = () => fireEvent.click(screen.getByRole('button', { name: 'Load More' }))
const choose = async (name: string, option: string, value: string) => {
  await screen.findByRole('option', { name: option })
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
}
const search = (value: string) => fireEvent.change(screen.getByPlaceholderText('Character name...'), { target: { value } })

/** An answer that arrives when the test says so. */
function later(response: unknown) {
  let arrive = () => {}
  const promise = new Promise(resolve => { arrive = () => resolve(response) })
  return { promise, arrive: () => act(async () => arrive()) }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  context.canManageLoot = true
  context.showNotification.mockClear()
  context.expansions = expansion('exp-1', 'Classic')
  context.raids = raids
  answer = () => loot(['1', '2'])
  vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(new URLSearchParams(url.split('?')[1]))))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the first load', () => {
  it.each([
    ['answers with an error', failed],
    ['never reaches the server', () => { throw new TypeError('Failed to fetch') }],
  ])('shows an error, not an empty history, when it %s, and loads on a retry', async (_how, failure) => {
    answer = failure
    render(<LootHistoryTab activeTeamId={null} />)
    expect(await screen.findByText(ERROR)).toBeInTheDocument()
    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument()
    // "0 awards" would say the same thing as the empty state.
    expect(screen.queryByText('Total Awards')).not.toBeInTheDocument()

    answer = () => loot(['1'])
    tryAgain()
    await shows('1')
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
    expect(screen.getByText('Total Awards')).toBeInTheDocument()
  })

  it('shows the error again when the retry fails too', async () => {
    answer = failed
    render(<LootHistoryTab activeTeamId={null} />)
    await screen.findByText(ERROR)
    tryAgain()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
    expect(await screen.findByText(ERROR)).toBeInTheDocument()
  })

  it('keeps the empty state for a history that is empty', async () => {
    answer = () => loot([])
    render(<LootHistoryTab activeTeamId={null} />)
    expect(await screen.findByText(EMPTY)).toBeInTheDocument()
    expect(screen.getByText('Loot awards show up here after items are distributed in raid.')).toBeInTheDocument()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()

    await choose('Phase', 'Phase 1', '1')
    expect(await screen.findByText('Try adjusting your filters.')).toBeInTheDocument()
  })

  it('asks once', async () => {
    vi.useFakeTimers()
    render(<LootHistoryTab activeTeamId={null} />)
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(seen('1')).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('asks for nothing without the permission to manage loot', async () => {
    context.canManageLoot = false
    vi.useFakeTimers()
    render(<LootHistoryTab activeTeamId={null} />)
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('a changed filter', () => {
  const CHANGES: [string, (rerender: (ui: React.ReactElement) => void) => unknown, Record<string, string>][] = [
    ['team', rerender => rerender(<LootHistoryTab activeTeamId="blue" />), { raid_team_id: 'blue' }],
    ['phase', () => choose('Phase', 'Phase 2', '2'), { phase: '2' }],
    ['raid', () => choose('Raid', 'Blackwing Lair · Classic', 'tier-2'), { raid_tier_id: 'tier-2' }],
    ['search', () => search('Borin'), { character: 'Borin' }],
    ['date', () => fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: '2026-12-01' } }), { from: '2026-12-01' }],
  ]

  it.each(CHANGES)('does not leave the rows from before on screen when it fails: %s', async (_filter, change, params) => {
    const { rerender } = render(<LootHistoryTab activeTeamId="red" />)
    await shows('1')

    answer = failed
    await change(rerender)
    expect(await screen.findByText(ERROR)).toBeInTheDocument()
    expect(seen('1')).toBe(false)
    expect(screen.queryByText('Total Awards')).not.toBeInTheDocument()

    answer = () => loot(['3'])
    tryAgain()
    await shows('3')
    expect(lastRequest()).toMatchObject({ ...params, offset: '0' })
  })

  it('keeps a search in focus while it fails and loads again', async () => {
    render(<LootHistoryTab activeTeamId={null} />)
    await shows('1')
    const input = screen.getByPlaceholderText('Character name...')
    input.focus()

    answer = failed
    search('Bor')
    await screen.findByText(ERROR)
    const next = later(loot(['3']))
    answer = () => next.promise
    search('Borin')
    await waitFor(() => expect(lastRequest().character).toBe('Borin'))
    expect(input).toHaveFocus()
    await next.arrive()
    expect(seen('3')).toBe(true)
  })

  it.each([
    ['rows', () => loot(['9'])],
    ['failure', failed],
  ])('ignores an older answer that arrives last: %s', async (_kind, older) => {
    const slow = later(older())
    answer = params => params.get('raid_team_id') === 'red' ? slow.promise : loot(['3'])
    const { rerender } = render(<LootHistoryTab activeTeamId="red" />)
    rerender(<LootHistoryTab activeTeamId="blue" />)
    await shows('3')

    await slow.arrive()
    expect(seen('3')).toBe(true)
    expect(seen('9')).toBe(false)
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
  })
})

describe('Load More', () => {
  it('keeps the rows when it fails, and can be pressed again', async () => {
    answer = () => loot(['1', '2'], 3)
    render(<LootHistoryTab activeTeamId={null} />)
    await shows('1')

    answer = failed
    loadMore()
    await waitFor(() => expect(context.showNotification).toHaveBeenCalledWith('error', ERROR))
    expect(seen('1') && seen('2')).toBe(true)
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()

    answer = () => loot(['3'], 3)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Load More' })).toBeEnabled())
    loadMore()
    await shows('3')
    expect(seen('1') && seen('2')).toBe(true)
    expect(lastRequest().offset).toBe('2')
  })

  it('does not add its rows to another filter\'s', async () => {
    const slow = later(loot(['9'], 3))
    answer = params => params.get('raid_team_id') === 'blue' ? loot(['3'], 5) : params.get('offset') === '0' ? loot(['1', '2'], 3) : slow.promise
    const { rerender } = render(<LootHistoryTab activeTeamId="red" />)
    await shows('1')
    loadMore()
    rerender(<LootHistoryTab activeTeamId="blue" />)
    await shows('3')

    await slow.arrive()
    expect(seen('9')).toBe(false)
    expect(screen.getByRole('button', { name: 'Load More' })).toBeEnabled()
  })

  it('waits for the new filter\'s rows', async () => {
    const slow = later(loot(['3']))
    answer = params => params.get('raid_team_id') === 'blue' ? slow.promise : loot(['1', '2'], 3)
    const { rerender } = render(<LootHistoryTab activeTeamId="red" />)
    await shows('1')
    rerender(<LootHistoryTab activeTeamId="blue" />)
    expect(screen.getByRole('button', { name: 'Load More' })).toBeDisabled()
    await slow.arrive()
    expect(seen('3')).toBe(true)
  })
})

describe('the Phase and Raid lists', () => {
  const options = (name: string) => screen.getAllByRole('option').filter(option => option.closest('select')?.getAttribute('aria-label') === name).map(option => option.textContent)
  const listsRetry = () => screen.getByText(LISTS_ERROR).parentElement!.querySelector('button')!

  it('say so when they did not load, keep the history usable, and load on a retry', async () => {
    context.raids = raidsFailed
    render(<LootHistoryTab activeTeamId={null} />)
    expect(await screen.findByText(LISTS_ERROR)).toBeInTheDocument()
    expect(seen('1') && seen('2')).toBe(true)
    expect(screen.getByText('Total Awards')).toBeInTheDocument()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
    answer = () => loot(['3'])
    search('Borin')
    await shows('3')

    context.raids = raids
    fireEvent.click(listsRetry())
    await waitFor(() => expect(screen.queryByText(LISTS_ERROR)).not.toBeInTheDocument())
    expect(options('Phase')).toEqual(['All phases', 'Phase 1', 'Phase 2'])
    expect(options('Raid')).toEqual(['All raids', 'Molten Core · Classic', 'Blackwing Lair · Classic'])
  })

  it('still say so when the retry fails too, and can be tried again', async () => {
    context.raids = raidsFailed
    render(<LootHistoryTab activeTeamId={null} />)
    await screen.findByText(LISTS_ERROR)
    const slow = later({ data: null, error: { message: 'boom' } })
    context.raids = () => slow.promise as Promise<unknown>
    fireEvent.click(listsRetry())
    expect(listsRetry()).toBeDisabled()
    await slow.arrive()
    expect(listsRetry()).toBeEnabled()
  })

  it('say nothing when there are no raids', async () => {
    context.raids = async () => ({ data: [], error: null })
    render(<LootHistoryTab activeTeamId={null} />)
    await shows('1')
    expect(options('Raid')).toEqual(['All raids'])
    expect(screen.queryByText(LISTS_ERROR)).not.toBeInTheDocument()
  })

  it('load with the history when both failed', async () => {
    answer = failed
    context.raids = raidsFailed
    render(<LootHistoryTab activeTeamId={null} />)
    await screen.findByText(ERROR)
    expect(screen.getByText(LISTS_ERROR)).toBeInTheDocument()

    answer = () => loot(['1'])
    context.raids = raids
    fireEvent.click(screen.getByText(ERROR).parentElement!.querySelector('button')!)
    await shows('1')
    await waitFor(() => expect(screen.queryByText(LISTS_ERROR)).not.toBeInTheDocument())
    expect(options('Phase')).toContain('Phase 2')
  })

  it('never offer another guild\'s raids, and keep the guild\'s own', async () => {
    const { rerender } = render(<LootHistoryTab activeTeamId={null} />)
    await screen.findByRole('option', { name: 'Phase 2' })

    context.raids = raidsFailed
    context.expansions = expansion('exp-1', 'Classic')
    rerender(<LootHistoryTab activeTeamId={null} />)
    await screen.findByText(LISTS_ERROR)
    expect(options('Phase')).toContain('Phase 2')

    context.expansions = expansion('exp-2', 'Other')
    rerender(<LootHistoryTab activeTeamId={null} />)
    await waitFor(() => expect(options('Phase')).toEqual(['All phases']))
    expect(options('Raid')).toEqual(['All raids'])
  })

  it.each([
    ['raids', raids],
    ['failure', raidsFailed],
  ])('ignore an older answer that arrives last: %s', async (_kind, older) => {
    const slow = later(await older())
    context.raids = () => slow.promise as Promise<unknown>
    const { rerender } = render(<LootHistoryTab activeTeamId={null} />)
    context.raids = async () => ({ data: [{ id: 'tier-9', name: 'Naxxramas', expansion_id: 'exp-2', phase: 6 }], error: null })
    context.expansions = expansion('exp-2', 'Other')
    rerender(<LootHistoryTab activeTeamId={null} />)
    await screen.findByRole('option', { name: 'Phase 6' })

    await slow.arrive()
    expect(options('Phase')).toEqual(['All phases', 'Phase 6'])
    expect(screen.queryByText(LISTS_ERROR)).not.toBeInTheDocument()
  })

  it('say so in a raider\'s loot too, which offers the same phases', async () => {
    context.raids = raidsFailed
    render(<LootHistoryTab activeTeamId={null} />)
    await screen.findByText(LISTS_ERROR)
    fireEvent.click(screen.getAllByRole('button', { name: 'Aldra' })[0])
    expect(await screen.findByRole('dialog')).toHaveTextContent(LISTS_ERROR)
  })
})
