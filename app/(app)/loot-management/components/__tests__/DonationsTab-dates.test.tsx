import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import DonationsTab from '../DonationsTab'

const guild = vi.hoisted(() => ({ activeGuild: { id: 'guild-1' }, hasPermission: () => true }))
const notification = vi.hoisted(() => ({ showNotification: () => {} }))
vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => guild }))
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => notification }))

/** The days the donations on the page were logged under. */
let days: string[]
/** What the page saved. */
const saved = () => vi.mocked(fetch).mock.calls
  .filter(([, init]) => init?.method === 'POST')
  .map(([, init]) => JSON.parse(String(init!.body)).awarded_at)

const open = async () => {
  render(<DonationsTab />)
  await waitFor(() => expect(screen.getAllByText('Aldra').length).toBeGreaterThan(0))
}
/** The instant on the clock, seen from a time zone. */
const at = (instant: string, zone: string) => {
  vi.stubEnv('TZ', zone)
  vi.setSystemTime(new Date(instant))
}

// The evening of Dec 17 in the US is already Dec 18 in UTC.
const EVENING = '2026-12-18T02:00:00Z'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  days = ['2026-12-17']
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
    ok: true,
    json: async () => {
      if (url.startsWith('/api/guild-settings')) return { settings: { donation_bonuses_enabled: true } }
      if (url.startsWith('/api/guild-members')) return { members: [{ user_id: 'user-1', role: 'Member', characters: [{ id: 'char-a', name: 'Aldra' }] }] }
      return {
        data: days.map((day, i) => ({
          id: `donation-${i}`, guild_id: 'guild-1', character_id: 'char-a', character_name: 'Aldra',
          points: 5, kind: 'gold', amount_text: null, note: null, awarded_at: day,
        })),
        pagination: { total: days.length },
      }
    },
  })))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe.each([
  ['America/Los_Angeles', '2026-12-17'],
  ['America/New_York', '2026-12-17'],
  ['UTC', '2026-12-18'],
  ['Pacific/Auckland', '2026-12-18'],
])('donation dates in %s', (zone, today) => {
  beforeEach(() => at(EVENING, zone))

  it('shows the day a donation was logged under', async () => {
    await open()
    // Once in the phone list and once in the table.
    expect(screen.getAllByText('Dec 17, 2026')).toHaveLength(2)
  })

  it('logs a new donation under the officer\'s own day', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Log donation' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByDisplayValue(today)).toBeInTheDocument()
    await dialog.findByRole('option', { name: 'Aldra' })
    fireEvent.change(dialog.getAllByRole('combobox')[0], { target: { value: 'char-a' } })
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '5' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Log donation' }))
    await waitFor(() => expect(saved()).toEqual([today]))
  })

  it('revokes a donation under the officer\'s own day', async () => {
    await open()
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke donation' }))
    await waitFor(() => expect(saved()).toEqual([today]))
  })
})

describe('donations this week', () => {
  const thisWeek = () => screen.getByText('This week').parentElement!.lastElementChild!.textContent

  it('counts one from six days ago, at any hour of the day', async () => {
    days = ['2026-12-11', '2026-12-09']
    at(EVENING, 'America/Los_Angeles')
    await open()
    expect(thisWeek()).toBe('1')
  })
})
