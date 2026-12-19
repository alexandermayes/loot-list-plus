import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import PlayerLootModal from '../PlayerLootModal'

vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/lib/wowhead', () => ({ refreshWowheadTooltips: vi.fn() }))

const ERROR = "Couldn't load this player's loot. Try again."
const EMPTY = 'No loot here yet'

const loot = (ids: string[]) => ({
  ok: true,
  json: async () => ({
    data: ids.map(id => ({ id, item_name: `Item ${id}`, awarded_date: '2026-12-01', raid_tier_name: 'Molten Core' })),
    pagination: { total: ids.length },
  }),
})
const failed = () => ({ ok: false, json: async () => ({ error: 'Internal server error' }) })

/** What the route answers next. */
let answer: (params: URLSearchParams) => unknown

const open = () => render(
  <PlayerLootModal open onClose={() => {}} guildId="guild-1" characterId="char-a" characterName="Aldra"
    classColor={null} availablePhases={[1, 2]} initialPhase="all" />,
)
const choosePhase = (value: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Phase' }), { target: { value } })
const tryAgain = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  answer = () => loot(['1', '2'])
  vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(new URLSearchParams(url.split('?')[1]))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('a player\'s loot', () => {
  it.each([
    ['answers with an error', failed],
    ['never reaches the server', () => { throw new TypeError('Failed to fetch') }],
  ])('shows an error, and claims nothing, when the load %s, and loads on a retry', async (_how, failure) => {
    answer = failure
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent(ERROR)
    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument()
    expect(screen.queryByText(/received/)).not.toBeInTheDocument()

    answer = () => loot(['1'])
    tryAgain()
    // The button has gone, so a keyboard user must not be dropped out of the dialog.
    expect(screen.getByRole('dialog')).toHaveFocus()
    expect(await screen.findByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('1 item received across all phases')).toBeInTheDocument()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
  })

  it('shows the error again when the retry fails too', async () => {
    answer = failed
    open()
    await screen.findByText(ERROR)
    tryAgain()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
    expect(await screen.findByText(ERROR)).toBeInTheDocument()
  })

  it('does not leave the items of the phase before on screen when a phase fails', async () => {
    open()
    await screen.findByText('Item 1')
    answer = failed
    choosePhase('2')
    expect(await screen.findByText(ERROR)).toBeInTheDocument()
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument()
    expect(screen.queryByText(/received/)).not.toBeInTheDocument()

    answer = params => loot([params.get('phase')!])
    tryAgain()
    expect(await screen.findByText('Item 2')).toBeInTheDocument()
  })

  it('keeps the empty state for a player with no loot', async () => {
    answer = () => loot([])
    open()
    expect(await screen.findByText(EMPTY)).toBeInTheDocument()
    expect(screen.getByText('This player has not been awarded any items.')).toBeInTheDocument()
    expect(screen.getByText('0 items received across all phases')).toBeInTheDocument()

    choosePhase('2')
    expect(await screen.findByText('No awards for this player in the selected phase.')).toBeInTheDocument()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
  })

  it.each([
    ['items', () => loot(['9'])],
    ['failure', failed],
  ])('ignores an older answer that arrives last: %s', async (_kind, older) => {
    let arrive = () => {}
    const slow = new Promise(resolve => { arrive = () => resolve(older()) })
    answer = params => params.get('phase') === '1' ? slow : loot(['3'])
    open()
    await screen.findByText('Item 3')
    choosePhase('1')
    choosePhase('2')
    await screen.findByText('Item 3')

    await act(async () => arrive())
    await waitFor(() => expect(screen.getByText('Item 3')).toBeInTheDocument())
    expect(screen.queryByText('Item 9')).not.toBeInTheDocument()
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument()
  })

  it.each(['America/Los_Angeles', 'America/New_York', 'UTC', 'Pacific/Auckland'])('shows the day an item was awarded, in %s', async zone => {
    vi.stubEnv('TZ', zone)
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone)
    answer = () => loot(['1'])
    open()
    await screen.findByText('Item 1')
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument()
  })
})
