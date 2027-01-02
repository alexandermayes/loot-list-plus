import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { VacationBank } from '@/lib/attendance/vacation-bank'
import { VacationWeeksCard } from '../VacationWeeksCard'

const showNotification = vi.fn()
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))

const zevvi = { character_id: 'zev', name: 'Zevvi', class_color: '#3FC7EB', banked: 1, streak: 0, taken: [], missed: ['2026-12-22'] }
const aldra = { character_id: 'ald', name: 'Aldra', class_color: null, banked: 0, streak: 5, taken: [{ id: 'off-1', week_start: '2027-01-05' }], missed: [] }
const bank = (over: Partial<VacationBank> = {}): VacationBank =>
  ({ rules: { weeksRequired: 8, maxBanked: 1 }, this_week: '2026-12-29', raiders: [aldra, zevvi], ...over })

const fetchMock = vi.fn()
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response
/** One answer per method, so a test only says what it changes. */
const serve = (answers: Partial<Record<'GET' | 'POST' | 'DELETE', Response>>) => fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
  const response = answers[(init?.method ?? 'GET') as 'GET']
  if (!response) throw new Error('network down')
  return response
})
const sent = (method: string) => fetchMock.mock.calls.filter(([, init]) => init?.method === method).map(([, init]) => JSON.parse(init.body))

const onChange = vi.fn()
const show = (over: Partial<React.ComponentProps<typeof VacationWeeksCard>> = {}) =>
  render(<VacationWeeksCard guildId="g1" characterId="zev" canManage onChange={onChange} {...over} />)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllGlobals())

describe('Vacation weeks for a raider', () => {
  it('shows their own first and everyone else on request, with nothing to change', async () => {
    serve({ GET: answer(200, bank()) })
    const user = userEvent.setup()
    show({ canManage: false })
    expect(await screen.findByText('· 1 week banked')).toBeVisible()
    expect(screen.getByText(/Make every raid for 8 weeks in a row to bank a week off/)).toHaveTextContent('Ask an officer when you want to use one.')
    expect(screen.getByText('· 5 of 8 weeks toward one')).not.toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Everyone else' }))
    expect(screen.getByText('· 5 of 8 weeks toward one')).toBeVisible()
    expect(screen.getByText('On vacation Jan 5 to Jan 11')).toBeVisible()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it.each([
    [{ banked: 0, streak: 0 }, { weeksRequired: 8, maxBanked: 1 }, '· 0 of 8 weeks toward one'],
    [{ banked: 0, streak: 0 }, { weeksRequired: 1, maxBanked: 1 }, '· 0 of 1 week toward one'],
    [{ banked: 1, streak: 3 }, { weeksRequired: 8, maxBanked: 2 }, '· 1 week banked, 3 of 8 weeks toward the next'],
    [{ banked: 2, streak: 0 }, { weeksRequired: 8, maxBanked: 2 }, '· 2 weeks banked'],
  ])('says what %o is worth (%#)', async (has, rules, text) => {
    serve({ GET: answer(200, bank({ rules, raiders: [{ ...zevvi, ...has }] })) })
    show()
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('says it could not load, never that nothing is banked, and tries again', async () => {
    serve({ GET: answer(500, {}) })
    const user = userEvent.setup()
    show()
    expect(await screen.findByText("Couldn't load vacation weeks. Check your connection and try again.")).toBeInTheDocument()
    expect(screen.queryByText(/banked|toward/)).not.toBeInTheDocument()
    serve({ GET: answer(200, bank()) })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('· 1 week banked')).toBeInTheDocument()
  })
})

describe('Vacation weeks for an officer', () => {
  it('offers a week only to raiders who have one banked', async () => {
    serve({ GET: answer(200, bank()) })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Everyone else' }))
    expect(screen.getByRole('button', { name: 'Use a vacation week for Zevvi' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Use a vacation week for Aldra' })).not.toBeInTheDocument()
  })

  it('uses a banked week, then reads the bank and the scores again', async () => {
    serve({ GET: answer(200, bank()), POST: answer(201, { id: 'off-2' }) })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Use a vacation week for Zevvi' }))
    const dialog = screen.getByRole('dialog', { name: 'Use a vacation week for Zevvi' })
    expect(dialog).toHaveTextContent('Raids they miss that week count as made. They have 1 week banked.')
    const save = within(dialog).getByRole('button', { name: 'Use week' })
    expect(save).toBeDisabled()

    const week = within(dialog).getByRole('combobox', { name: 'Week' })
    expect(within(within(week).getByRole('group', { name: 'Weeks they missed a raid' })).getAllByRole('option').map(o => o.textContent)).toEqual(['Dec 22 to Dec 28'])
    const later = within(within(week).getByRole('group', { name: 'This week and later' })).getAllByRole('option')
    expect(later).toHaveLength(13)
    expect(later[0]).toHaveTextContent('Dec 29 to Jan 4 (this week)')

    await user.selectOptions(week, 'Dec 22 to Dec 28')
    await user.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent('POST')).toEqual([{ guild_id: 'g1', character_id: 'zev', week_start: '2026-12-22' }])
    expect(showNotification).toHaveBeenCalledWith('success', 'Zevvi is on vacation Dec 22 to Dec 28')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.filter(([, init]) => !init?.method)).toHaveLength(2)
  })

  it.each([
    ['what to change when the server refuses', answer(409, { error: 'Zevvi has no vacation week banked.' }), 'Zevvi has no vacation week banked.'],
    ['that it failed when the server breaks', answer(500, { error: 'Internal server error' }), "Couldn't save the vacation week. Try again."],
    ['that it failed with no connection', undefined, "Couldn't save the vacation week. Check your connection and try again."],
  ])('keeps the dialog open and says %s', async (_name, POST, message) => {
    serve({ GET: answer(200, bank()), ...(POST && { POST }) })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Use a vacation week for Zevvi' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Week' }), '2026-12-29')
    await user.click(screen.getByRole('button', { name: 'Use week' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('combobox', { name: 'Week' })).toHaveValue('2026-12-29')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not offer a week they already have', async () => {
    serve({ GET: answer(200, bank({ raiders: [{ ...zevvi, taken: [{ id: 'off-3', week_start: '2027-01-05' }] }] })) })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Use a vacation week for Zevvi' }))
    expect(screen.queryByRole('option', { name: 'Jan 5 to Jan 11' })).not.toBeInTheDocument()
  })

  it('takes a week back after naming the raider, the week and what happens', async () => {
    serve({ GET: answer(200, bank()), DELETE: answer(200, { success: true }) })
    const user = userEvent.setup()
    show({ characterId: 'ald' })
    await user.click(await screen.findByRole('button', { name: "Take back Aldra's vacation week of Jan 5 to Jan 11" }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent("Take back Aldra's vacation week of Jan 5 to Jan 11? Any raid they missed that week counts as missed again, and the week goes back in their bank.")
    expect(sent('DELETE')).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Take back week' }))
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    expect(sent('DELETE')).toEqual([{ guild_id: 'g1', id: 'off-1' }])
  })

  it('says so when a week could not be taken back', async () => {
    serve({ GET: answer(200, bank()), DELETE: answer(500, {}) })
    const user = userEvent.setup()
    show({ characterId: 'ald' })
    await user.click(await screen.findByRole('button', { name: /^Take back Aldra/ }))
    await user.click(screen.getByRole('button', { name: 'Take back week' }))
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('error', "Couldn't take back Aldra's vacation week. Check your connection and try again."))
    expect(onChange).not.toHaveBeenCalled()
  })
})
