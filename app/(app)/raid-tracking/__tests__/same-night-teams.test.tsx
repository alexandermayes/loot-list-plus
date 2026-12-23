import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import RaidTrackingPage from '../_client'

// Two teams raid on the same Thursday, and the guild has backups on no team.
// Raid Tracking used to show one raid day per date, so an officer could record
// Thursday for one team only, and the other team's saved marks were hidden.
//
// Aldra raids with Red, Borin with Blue, and Cass is a backup on no team.

type Row = Record<string, unknown>

const THURSDAY = '2026-12-17'
const THURSDAY_LABEL = 'Thursday, December 17, 2026'

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  teamId: null as string | null,
  /** While set, reads of saved attendance wait for it. */
  attendanceRead: null as Promise<void> | null,
}))

vi.mock('@/app/contexts/GuildContext', () => {
  const value = {
    user: { id: 'user-a' },
    activeGuild: { id: 'guild-1', name: 'Guild', subscription_tier: 'pro', created_at: '2026-01-01' },
    currentExpansion: {
      expansion_id: 'exp-1', expansion_name: 'Classic', raid_days_per_week: 1, first_raid_day: 2, raid_start_date: '2026-12-08',
    },
    loading: false,
    hasPermission: () => true,
  }
  return { useGuildContext: () => value }
})
vi.mock('@/app/hooks/useRaidTeam', async () => {
  const { useState } = await import('react')
  const thursdays = { raid_days_per_week: 1, first_raid_day: 4 }
  const teams = [
    { id: 'red', name: 'Red', raid_days_override: thursdays, schedule_history: null },
    { id: 'blue', name: 'Blue', raid_days_override: thursdays, schedule_history: null },
  ]
  return {
    useRaidTeam: () => {
      const [activeTeamId, setTeam] = useState(db.teamId)
      return {
        activeTeamId, setTeam, teams, hasTeams: true, loading: false, loadFailed: false, retry: () => {},
        activeTeam: teams.find(team => team.id === activeTeamId) ?? null,
      }
    },
  }
})
vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})
vi.mock('@/app/components/ItemLink', () => ({ default: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/utils/analytics/client', () => ({ trackClientEvent: vi.fn() }))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  return { useRouter: () => router }
})
vi.mock('next/dynamic', async () => {
  const { lazy, Suspense } = await import('react')
  return {
    default: (loader: () => Promise<unknown>) => {
      const Loaded = lazy(async () => {
        const loaded = await loader()
        return (typeof loaded === 'function' ? { default: loaded } : loaded) as { default: React.ComponentType<object> }
      })
      const Dynamic = (props: object) => <Suspense fallback={null}><Loaded {...props} /></Suspense>
      return Dynamic
    },
  }
})
vi.mock('@/utils/supabase/client', () => {
  const from = (table: string) => {
    let rows = db.tables[table] ?? []
    const keep = (test: (row: Row) => boolean) => { rows = rows.filter(test); return chain }
    const chain: Record<string, unknown> = {
      eq: (column: string, value: unknown) => keep(row => !(column in row) || row[column] === value),
      neq: (column: string, value: unknown) => keep(row => row[column] !== value),
      in: (column: string, values: unknown[]) => keep(row => values.includes(row[column])),
      is: (column: string, value: unknown) => keep(row => (row[column] ?? null) === value),
      not: (column: string, _operator: string, value: unknown) => keep(row => (row[column] ?? null) !== value),
      range: (start: number, end: number) => { rows = rows.slice(start, end + 1); return chain },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(table === 'attendance_records' ? db.attendanceRead : null)
        .then(() => ({ data: rows, error: null })).then(resolve),
    }
    for (const method of ['select', 'order', 'limit']) chain[method] = () => chain
    return chain
  }
  const client = { from }
  return { createClient: () => client }
})

const event = (id: string, team: string | null, extra: Row = {}): Row => ({
  id, guild_id: 'guild-1', raid_date: THURSDAY, raid_team_id: team, is_skipped: false, skip_reason: null, is_bonus: false, notes: null, wcl_report_code: null, ...extra,
})
const member = (id: string, name: string) => ({ user_id: `user-${id}`, role: 'Member', characters: [{ id, name, class: { name: 'Mage', color_hex: '#3FC7EB' } }] })
const teamOf: Record<string, string> = { aldra: 'red', borin: 'blue' }

/** The server's side of a save: a raider's marks go on their own team's raid that night, made if it is missing. */
function saveAttendance(records: Row[]) {
  for (const record of records) {
    const source = db.tables.raid_events.find(e => e.id === record.raid_event_id)!
    const team = teamOf[record.character_id as string]
    let target = source
    if (team && source.raid_team_id !== team) {
      target = db.tables.raid_events.find(e => e.raid_date === source.raid_date && e.raid_team_id === team)
        ?? event(`event-${team}`, team, { raid_date: source.raid_date })
      if (!db.tables.raid_events.includes(target)) db.tables.raid_events.push(target)
    }
    db.tables.attendance_records = [
      ...db.tables.attendance_records.filter(r => r.raid_event_id !== target.id || r.character_id !== record.character_id),
      { ...record, raid_event_id: target.id },
    ]
  }
}

const bulkSaves = () => vi.mocked(fetch).mock.calls
  .filter(([url, init]) => url === '/api/attendance/bulk' && init?.method === 'POST')
  .flatMap(([, init]) => (JSON.parse(String(init?.body)).records as Row[]).map(r => `${r.character_id} on ${r.raid_event_id}`))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18, 12) })
  db.teamId = null
  db.attendanceRead = null
  db.tables = {
    raid_events: [event('event-red', 'red'), event('event-blue', 'blue')],
    raid_team_members: [
      { guild_id: 'guild-1', character_id: 'aldra', raid_team_id: 'red' },
      { guild_id: 'guild-1', character_id: 'borin', raid_team_id: 'blue' },
    ],
    attendance_records: [],
    loot_history: [],
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0]
    const body = init?.body ? JSON.parse(String(init.body)) : null
    if (path === '/api/attendance/bulk' && init?.method === 'POST') saveAttendance(body.records)
    const answers: Record<string, unknown> = {
      '/api/guild-settings': { settings: { raid_days_per_week: 1, first_raid_day: 2, use_signups: false } },
      '/api/guild-members': { members: [member('aldra', 'Aldra'), member('borin', 'Borin'), member('cass', 'Cass')] },
      '/api/raid-events/ensure': { events: [...db.tables.raid_events] },
    }
    return { ok: true, status: 200, json: async () => answers[path] ?? {} }
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const thursdays = () => screen.queryAllByRole('button', { name: THURSDAY_LABEL })
/** The raid card of one team, just clicked open. Its saved marks may still be loading. */
async function clickOpen(team: string) {
  const toggle = await screen.findByRole('button', { name: new RegExp(`(Show|Hide) raiders for ${team}`) })
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle)
  return toggle.closest('.overflow-hidden') as HTMLElement
}
/** The raid card of one team, open and ready to mark: raiders show once the saved marks are read. */
async function openCard(team: string) {
  const card = await clickOpen(team)
  await within(card).findAllByRole('button', { name: /^Actions for/ })
  return card
}
const raidersOn = (card: HTMLElement) => within(card).getAllByRole('button', { name: /^Actions for/ })
  .map(button => button.getAttribute('aria-label')!.replace('Actions for ', ''))
const markAll = (card: HTMLElement) => fireEvent.click(within(card).getByRole('button', { name: 'Mark all attended' }))

describe('two teams raiding on the same night, in the All teams view', () => {
  it('shows a raid for each team, with its own raiders and the backups', async () => {
    render(<RaidTrackingPage />)
    const red = await openCard('Red')
    const blue = await openCard('Blue')
    expect(thursdays()).toHaveLength(2)
    expect(raidersOn(red)).toEqual(['Aldra', 'Cass'])
    expect(raidersOn(blue)).toEqual(['Borin', 'Cass'])
    expect(within(red).getByText('Not on this team')).toBeInTheDocument()
  })

  it("records both teams' attendance, and still shows it after a reload", async () => {
    const { unmount } = render(<RaidTrackingPage />)
    markAll(await openCard('Red'))
    markAll(await openCard('Blue'))
    // A backup is marked by name, never by "Mark all attended".
    await waitFor(() => expect(bulkSaves()).toEqual(['aldra on event-red', 'borin on event-blue']))

    unmount()
    render(<RaidTrackingPage />)
    for (const team of ['Red', 'Blue']) {
      const card = await openCard(team)
      expect(await within(card).findByText(/1 attended/)).toBeInTheDocument()
      expect(within(card).getAllByText('Attended')).toHaveLength(1)
    }
  })

  it('marks a backup on the team they filled in for', async () => {
    render(<RaidTrackingPage />)
    const blue = await openCard('Blue')
    fireEvent.click(within(blue).getByRole('button', { name: 'Cass' }))
    await waitFor(() => expect(bulkSaves()).toEqual(['cass on event-blue']))
  })

  it('lists a raider on both teams on both cards, and keeps a mark on the card it was made on', async () => {
    db.tables.raid_team_members.push(
      { guild_id: 'guild-1', character_id: 'cass', raid_team_id: 'red' }, { guild_id: 'guild-1', character_id: 'cass', raid_team_id: 'blue' },
    )
    const { unmount } = render(<RaidTrackingPage />)
    expect(raidersOn(await openCard('Red'))).toEqual(['Aldra', 'Cass'])
    const blue = await openCard('Blue')
    expect(raidersOn(blue)).toEqual(['Borin', 'Cass'])
    expect(screen.queryByText('Not on this team')).not.toBeInTheDocument()
    fireEvent.click(within(blue).getByRole('button', { name: 'Cass' }))
    await waitFor(() => expect(bulkSaves()).toEqual(['cass on event-blue']))

    unmount()
    render(<RaidTrackingPage />)
    expect(await within(await openCard('Blue')).findByText(/1 attended/)).toBeInTheDocument()
    expect(within(await openCard('Red')).queryByText(/1 attended/)).not.toBeInTheDocument()
  })

  it("shows the second team's raid once an import files raiders under it", async () => {
    db.tables.raid_events = [event('event-red', 'red')]
    render(<RaidTrackingPage />)
    const red = await openCard('Red')
    expect(thursdays()).toHaveLength(1)
    // Blue has no raid day yet, so its raider can still be marked from here.
    expect(raidersOn(red)).toEqual(['Aldra', 'Borin', 'Cass'])

    fireEvent.click(within(red).getByRole('button', { name: /Import/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(`${THURSDAY_LABEL}, Red`)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByPlaceholderText(/Paste character names/), { target: { value: 'Aldra\nBorin' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Import/ }))

    const blue = await openCard('Blue')
    expect(raidersOn(blue)).toEqual(['Borin', 'Cass'])
    expect(within(blue).getByText(/1 attended/)).toBeInTheDocument()
    expect(thursdays()).toHaveLength(2)
  })
})

describe('a card opened before its saved marks have loaded', () => {
  /** Holds back every attendance read from now on, until the returned function is called. */
  function holdAttendance() {
    let release = () => {}
    db.attendanceRead = new Promise<void>(resolve => { release = resolve })
    return () => release()
  }
  /** Clicks a raider in the moment their row appears, before anything else can run. */
  const clickOnSight = (card: HTMLElement, raider: string) => new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      const row = within(card).queryByRole('button', { name: raider })
      if (!row) return
      observer.disconnect()
      fireEvent.click(row)
      resolve()
    })
    observer.observe(card, { childList: true, subtree: true })
  })

  it('offers nobody to mark until then, instead of dropping the click', async () => {
    render(<RaidTrackingPage />)
    await openCard('Red')
    const release = holdAttendance()
    const blue = await clickOpen('Blue')
    expect(within(blue).getByTestId('raid-member-list-skeleton')).toBeInTheDocument()
    expect(within(blue).queryByRole('button', { name: 'Cass' })).not.toBeInTheDocument()
    expect(within(blue).queryByRole('button', { name: 'Mark all attended' })).not.toBeInTheDocument()

    release()
    fireEvent.click(await within(blue).findByRole('button', { name: 'Cass' }))
    await waitFor(() => expect(bulkSaves()).toEqual(['cass on event-blue']))
    expect(within(blue).queryByTestId('raid-member-list-skeleton')).not.toBeInTheDocument()
  })

  it('saves a click made the moment the raiders appear', async () => {
    render(<RaidTrackingPage />)
    await openCard('Red')
    const release = holdAttendance()
    const blue = await clickOpen('Blue')
    const clicked = clickOnSight(blue, 'Cass')
    release()
    await clicked
    await waitFor(() => expect(bulkSaves()).toEqual(['cass on event-blue']))
  })
})

describe('one team selected', () => {
  it("shows that team's raid only, with no team name on the card", async () => {
    db.teamId = 'blue'
    render(<RaidTrackingPage />)
    expect(await screen.findByRole('button', { name: 'Actions for Borin' })).toBeInTheDocument()
    expect(thursdays()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Hide raiders' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Aldra' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Cass' })).not.toBeInTheDocument()
  })
})
