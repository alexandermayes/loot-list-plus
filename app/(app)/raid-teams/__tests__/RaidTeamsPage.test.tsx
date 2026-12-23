import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import RaidTeamsPage from '../_client'

// A roster that could not be read must never look like an empty one, and
// saving over one would take everybody off the team.

const showNotification = vi.hoisted(() => vi.fn())
vi.mock('@/app/contexts/GuildContext', () => {
  const value = { activeGuild: { id: 'guild-1', name: 'Guild' }, hasPermission: () => true, loading: false }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn() }
  return { useRouter: () => router }
})
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('@/domain/guild/feature-flags', async (original) => ({ ...(await original<object>()), hasFeature: () => true }))

const team = (id: string, name: string) => ({ id, name, color_hex: '#888888', is_default: false, rolling_weeks_override: null, raid_days_override: null })
const member = (id: string, name: string) => ({ id: `row-${id}`, character_id: id, role: 'Member', character: { id, name, class: null } })

let failing: string[] = []
let writes: string[] = []
let moveResult: { assigned: number; kept_dates: string[] }

beforeEach(() => {
  failing = []
  writes = []
  moveResult = { assigned: 1, kept_dates: [] }
  showNotification.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method) writes.push(`${init.method} ${url} ${init.body}`)
    const ok = !failing.some(part => url.includes(part))
    const body = url.startsWith('/api/raid-teams?') ? { teams: [team('a', 'Alpha'), team('b', 'Bravo')] }
      : url.endsWith('/assign-events') ? moveResult
      : url === '/api/raid-teams/a/members' ? { members: [member('1', 'Aldra'), member('2', 'Borin')] }
      : url === '/api/raid-teams/b/members' ? { members: [member('3', 'Corva')] }
      : { members: [{ characters: [{ id: '1', name: 'Aldra', class: null }, { id: '2', name: 'Borin', class: null }, { id: '3', name: 'Corva', class: null }] }] }
    return { ok, status: ok ? 200 : 500, json: async () => (ok ? body : { error: 'boom' }) }
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('RaidTeamsPage', () => {
  it('says which roster did not load, keeps the others, and offers no way to edit it', async () => {
    failing = ['/api/raid-teams/a/']
    const user = userEvent.setup()
    render(<RaidTeamsPage />)

    expect(await screen.findByText("Couldn't load this team's members")).toBeInTheDocument()
    expect(screen.getByText('Corva')).toBeInTheDocument()
    expect(screen.queryByText('0 members')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Members' }).map(b => (b as HTMLButtonElement).disabled)).toEqual([true, false])

    failing = []
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Aldra')).toBeInTheDocument()
  })

  it('does not say there are no teams when they could not be read', async () => {
    failing = ['/api/raid-teams?']
    render(<RaidTeamsPage />)
    expect(await screen.findByText("Couldn't load raid teams")).toBeInTheDocument()
    expect(screen.queryByText('No raid teams yet')).not.toBeInTheDocument()
  })

  it('closes the roster window when the guild could not be read, instead of offering an empty list to save', async () => {
    failing = ['/api/guild-members']
    const user = userEvent.setup()
    render(<RaidTeamsPage />)
    await user.click((await screen.findAllByRole('button', { name: 'Members' }))[0])

    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('error', "Couldn't load guild members"))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save roster' })).not.toBeInTheDocument())
    expect(writes).toEqual([])
  })

  it('opens the roster with the team ticked', async () => {
    const user = userEvent.setup()
    render(<RaidTeamsPage />)
    await user.click((await screen.findAllByRole('button', { name: 'Members' }))[0])
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('2 selected')).toBeInTheDocument()
  })

  it("says which other teams a character is on, and leaves those alone when it adds them", async () => {
    const user = userEvent.setup()
    render(<RaidTeamsPage />)
    await user.click((await screen.findAllByRole('button', { name: 'Members' }))[0])
    const dialog = await screen.findByRole('dialog')
    const corva = await within(dialog).findByRole('checkbox', { name: /Corva.*Also on Bravo/ })
    expect(within(dialog).getAllByText(/Also on/)).toHaveLength(1)

    await user.click(corva)
    await user.click(within(dialog).getByRole('button', { name: 'Save roster' }))
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('success', 'Roster updated for Alpha'))
    expect(writes).toEqual(['POST /api/raid-teams/a/members {"character_ids":["3"]}'])
  })

  async function pressMove(name: string) {
    const user = userEvent.setup()
    render(<RaidTeamsPage />)
    await user.click((await screen.findAllByRole('button', { name: 'Events' }))[0])
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name }))
    return user
  }

  it('closes the move window when every event moved', async () => {
    await pressMove('Move all events from Bravo')
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('success', '1 event moved to Alpha'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(writes).toEqual(['POST /api/raid-teams/a/assign-events {"mode":"from_team","from_team_id":"b"}'])
  })

  it('counts the events that stayed and names their dates', async () => {
    moveResult = { assigned: 6, kept_dates: ['2026-12-08', '2026-12-15'] }
    const user = await pressMove('Move all unassigned events')

    const result = await screen.findByText('6 events moved to Alpha. 2 stayed where they were, because Alpha already has a raid on these dates:')
    expect(result.parentElement).toHaveFocus()
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Tue, Dec 8, 2026', 'Tue, Dec 15, 2026'])
    expect(showNotification).not.toHaveBeenCalled()

    // The next move starts from the choices again, not from the old result.
    await user.click(screen.getAllByRole('button', { name: 'Close' })[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getAllByRole('button', { name: 'Events' })[1])
    expect(await screen.findByRole('button', { name: 'Move all unassigned events' })).toBeInTheDocument()
  })

  it('does not say an event moved when none did', async () => {
    moveResult = { assigned: 0, kept_dates: ['2026-12-08'] }
    await pressMove('Move all unassigned events')
    expect(await screen.findByText('No events moved, because Alpha already has a raid on this date:')).toBeInTheDocument()
  })
})
