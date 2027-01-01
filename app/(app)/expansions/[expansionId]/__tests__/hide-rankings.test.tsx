import { Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ExpansionDetailPage from '../_client'
import { formatMoment } from '@/utils/date'

// "Hide rankings until the deadline" on the phase cards (GH #626).

const FUTURE = '2099-12-30T20:00:00.000Z'
const NAME = 'Hide rankings until the deadline'

const state = vi.hoisted(() => ({
  expansion: {} as Record<string, unknown>,
  deadlinesFail: false,
  notify: vi.fn(),
  guild: { loading: false, activeGuild: { id: 'guild-1', game: 'classic' }, hasPermission: () => true },
}))
const fetchMock = vi.fn()

vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => state.guild }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification: state.notify }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('swr', () => ({ useSWRConfig: () => ({ mutate: vi.fn() }) }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    rpc: async () => ({
      data: [{ expansion_id: 'exp-1', expansion_name: 'Classic', raid_start_date: null, is_current: true }],
      error: null,
    }),
    from: (table: string) => {
      let columns = ''
      const answer = () => {
        if (table === 'raid_tiers') {
          return {
            data: [1, 2].map(phase => ({
              id: `tier-${phase}`, name: `Raid ${phase}`, phase,
              is_guild_active: true, master_sheet_visible: true, list_mode: 'known',
            })),
            error: null,
          }
        }
        // The save reads the deadlines on their own first.
        if (state.deadlinesFail && columns === 'phase_deadlines') return { data: null, error: { message: 'down' } }
        return { data: state.expansion, error: null }
      }
      const builder: Record<string, unknown> = {
        select: (value: string) => { columns = value; return builder },
        eq: () => builder,
        single: async () => answer(),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve),
      }
      return builder
    },
  }),
}))

beforeEach(() => {
  state.expansion = { phase_deadlines: {}, current_phase: 2, phase_groups: null, deadline_hidden_phases: [] }
  state.deadlinesFail = false
  state.notify.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function renderPage() {
  const params = Object.assign(Promise.resolve({ expansionId: 'exp-1' }), {
    status: 'fulfilled', value: { expansionId: 'exp-1' },
  })
  render(<Suspense fallback={null}><ExpansionDetailPage params={params} /></Suspense>)
  return screen.findAllByRole('switch', { name: NAME })
}
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body })
const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body)

describe('Hide rankings until the deadline', () => {
  it('is off by default and says nothing extra', async () => {
    const [phase1] = await renderPage()
    expect(phase1).not.toBeChecked()
    expect(screen.queryByText(/Raiders can't see/)).not.toBeInTheDocument()
  })

  it('turns on for its phase, then says when raiders can see the rankings', async () => {
    state.expansion.phase_deadlines = { '1': FUTURE }
    fetchMock.mockResolvedValue(answer(200, { deadline_hidden_phases: [1] }))
    const [phase1, phase2] = await renderPage()
    fireEvent.click(phase1)

    expect(await screen.findByText(
      `Raiders can't see these rankings until ${formatMoment(FUTURE)}. Raids with Ranks on open then.`,
    )).toBeInTheDocument()
    expect(sentBody()).toEqual({ hideRankingsUntilDeadline: { phase: 1, enabled: true } })
    expect(phase1).toBeChecked()
    expect(phase2).not.toBeChecked()
  })

  it('saves an old deadline without a timezone as the moment the officer sees', async () => {
    state.expansion.phase_deadlines = { '1': '2099-12-30T20:00', '2': '2099-12-31T20:00' }
    fetchMock.mockResolvedValue(answer(200, { deadline_hidden_phases: [1] }))
    const [phase1] = await renderPage()
    fireEvent.click(phase1)
    const moment = new Date(2099, 11, 30, 20, 0).toISOString()
    expect(await screen.findByText(new RegExp(`until ${formatMoment(moment)}`))).toBeInTheDocument()
    // Phase 2 is not part of this change.
    expect(sentBody().phaseDeadlines).toEqual({ '1': moment, '2': '2099-12-31T20:00' })
  })

  it('without a deadline, says the rankings stay hidden until one is set', async () => {
    state.expansion.deadline_hidden_phases = [1]
    const [phase1] = await renderPage()
    expect(phase1).toBeChecked()
    expect(phase1).toHaveAccessibleDescription("Raiders can't see these rankings. Set a submission deadline to open them.")
  })

  it('after the deadline, says raiders can see them', async () => {
    state.expansion.deadline_hidden_phases = [1]
    state.expansion.phase_deadlines = { '1': '2020-01-01T00:00:00.000Z' }
    await renderPage()
    expect(screen.getByText('The deadline has passed, so raiders can see raids with Ranks on.')).toBeInTheDocument()
  })

  it('shows merged phases as one, naming whose deadline counts', async () => {
    Object.assign(state.expansion, { deadline_hidden_phases: [1, 2], phase_groups: [[1, 2]], phase_deadlines: { '1': FUTURE } })
    const switches = await renderPage()
    for (const control of switches) expect(control).toBeChecked()
    expect(screen.getAllByText(/That's the Phase 1 deadline, because the phases share one list\./)).toHaveLength(1)
  })

  it('stays off and says so when the save fails', async () => {
    fetchMock.mockResolvedValue(answer(500, { error: 'Failed to update expansion' }))
    const [phase1] = await renderPage()
    fireEvent.click(phase1)
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith('error', "Couldn't change when rankings show. Try again."))
    expect(phase1).not.toBeChecked()
  })
})

describe('Submission deadline', () => {
  const deadlineField = () => document.querySelector<HTMLInputElement>('input[type="datetime-local"]')!

  const type = (value: string) => fireEvent.change(deadlineField(), { target: { value } })
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

  it('is saved as one moment, whatever timezone raiders are in', async () => {
    fetchMock.mockResolvedValue(answer(200, {}))
    await renderPage()
    type('2099-12-30T20:00')
    fireEvent.blur(deadlineField())
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(sentBody()).toEqual({ phaseDeadlines: { '1': new Date(2099, 11, 30, 20, 0).toISOString() } })
  })

  it('is saved once, after a pause in typing, without leaving the field', async () => {
    fetchMock.mockResolvedValue(answer(200, {}))
    await renderPage()
    for (const value of ['2099-01-30T20:00', '2099-12-30T20:00', '2099-12-30T21:00']) type(value)
    expect(fetchMock).not.toHaveBeenCalled()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 })
    await pause(700)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(sentBody()).toEqual({ phaseDeadlines: { '1': new Date(2099, 11, 30, 21, 0).toISOString() } })
  })

  it('does not save a half-typed date that is in the past, which would open hidden rankings', async () => {
    state.expansion.deadline_hidden_phases = [1]
    state.expansion.phase_deadlines = { '1': FUTURE }
    fetchMock.mockResolvedValue(answer(200, {}))
    await renderPage()
    type('2020-01-30T20:00')
    await pause(900)
    expect(fetchMock).not.toHaveBeenCalled()
    // Finishing the date replaces it.
    type('2099-12-31T20:00')
    fireEvent.blur(deadlineField())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(sentBody()).toEqual({ phaseDeadlines: { '1': new Date(2099, 11, 31, 20, 0).toISOString() } })
  })

  it('saves a past date once the officer leaves the field', async () => {
    fetchMock.mockResolvedValue(answer(200, {}))
    await renderPage()
    type('2020-01-30T20:00')
    fireEvent.blur(deadlineField())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(sentBody()).toEqual({ phaseDeadlines: { '1': new Date(2020, 0, 30, 20, 0).toISOString() } })
  })

  it('never saves a year that was not finished', async () => {
    await renderPage()
    for (const value of ['0002-12-30T20:00', '0020-12-30T20:00', '0202-12-30T20:00']) type(value)
    fireEvent.blur(deadlineField())
    await pause(20)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not wipe the other phases when the saved deadlines cannot be read', async () => {
    await renderPage()
    state.deadlinesFail = true
    type('2099-12-30T20:00')
    fireEvent.blur(deadlineField())
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith('error', "Couldn't update phase deadline. Try again."))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
