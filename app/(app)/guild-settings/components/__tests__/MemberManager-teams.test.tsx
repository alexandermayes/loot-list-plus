import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SWRConfig } from 'swr'

import MemberManager from '../MemberManager'

// GH #619: a character can be on several teams, and each tick changes one of them.

const showNotification = vi.hoisted(() => vi.fn())
vi.mock('@/app/contexts/GuildContext', () => {
  const value = { activeGuild: { id: 'guild-1', name: 'Guild', subscription_tier: 'pro' }, user: { id: 'user-gm' } }
  return { useGuildContext: () => value }
})
vi.mock('@/app/contexts/NotificationContext', () => ({ useNotification: () => ({ showNotification }) }))
vi.mock('@/utils/supabase/client', () => {
  const tables: Record<string, unknown> = {
    raid_teams: [{ id: 'red', name: 'Red', color_hex: '#f00' }, { id: 'blue', name: 'Blue', color_hex: '#00f' }],
    guilds: { created_by: 'user-gm' },
    guild_roles: [{ id: '1', name: 'Member', color_hex: '#888', position: 0, is_default: true }],
  }
  const client = {
    from: (table: string) => {
      const chain: Record<string, unknown> = { then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: tables[table], error: null }).then(resolve) }
      for (const method of ['select', 'eq', 'order', 'single']) chain[method] = () => chain
      return chain
    },
  }
  return { createClient: () => client }
})

const RED = { id: 'red', name: 'Red', color: '#f00' }
const BLUE = { id: 'blue', name: 'Blue', color: '#00f' }
type Team = typeof RED
const character = (id: string, name: string, is_main: boolean, raid_teams?: Team[]) => ({ id, name, is_main, role: 'Member', class: null, spec: null, raid_teams })
const member = (name: string, characters: ReturnType<typeof character>[]) => ({
  user_id: `user-${name}`, role: 'Member', joined_at: '2026-12-01', joined_via: 'invite', membership_status: 'full',
  characters, mainCharacter: characters[0], discordName: name,
})

let members: ReturnType<typeof member>[]
let writes: string[]
let refuse: string | null
let reads: number

beforeEach(() => {
  showNotification.mockClear()
  writes = []
  refuse = null
  reads = 0
  members = [
    member('Aldra', [character('aldra', 'Aldra', true, [RED]), character('alt', 'Aldralt', false, [BLUE])]),
    member('Borin', [character('borin', 'Borin', true, [])]),
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!init?.method) { reads++; return { ok: true, json: async () => ({ members }) } }
    writes.push(`${init.method} ${url} ${init.body}`)
    return refuse ? { ok: false, json: async () => ({ error: refuse }) } : { ok: true, json: async () => ({}) }
  }))
})
afterEach(() => vi.unstubAllGlobals())

const open = async () => {
  render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><MemberManager /></SWRConfig>)
  await screen.findByText('Borin')
  await screen.findByRole('button', { name: 'Teams for Borin: none' })
  return userEvent.setup()
}
const picker = (name: string) => screen.findByRole('button', { name })

describe('the teams in the member list', () => {
  it('adds a second team and keeps the first, with one request', async () => {
    const user = await open()
    await user.click(await picker('Teams for Aldra: Red'))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Blue' }))

    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('success', 'Aldra added to Blue'))
    expect(writes).toEqual(['POST /api/raid-teams/blue/members {"character_ids":["aldra"]}'])
    // The menu stays open for the next one, with both ticked.
    expect(screen.getAllByRole('menuitemcheckbox', { checked: true }).map(item => item.textContent)).toEqual(['Red', 'Blue'])
    await user.keyboard('{Escape}')
    expect((await picker('Teams for Aldra: Red, Blue')).textContent).toBe('2 teams')
  })

  it('takes them off one team only', async () => {
    members[0].characters[0].raid_teams = [RED, BLUE]
    const user = await open()
    await user.click(await picker('Teams for Aldra: Red, Blue'))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Red' }))
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('success', 'Aldra removed from Red'))
    expect(writes).toEqual(['DELETE /api/raid-teams/red/members {"character_ids":["aldra"]}'])
    await user.keyboard('{Escape}')
    expect((await picker('Teams for Aldra: Blue')).textContent).toBe('Blue')
  })

  it('puts the tick back and says why when the server refuses', async () => {
    refuse = 'Officer permissions required'
    const user = await open()
    await user.click(await picker('Teams for Borin: none'))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Red' }))
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('error', 'Officer permissions required'))
    await waitFor(() => expect(screen.queryAllByRole('menuitemcheckbox', { checked: true })).toEqual([]))
    // The list is read again, so what shows is what is saved.
    await waitFor(() => expect(reads).toBe(2))
  })

  it("changes an alt's teams on its own row, and can be used with the keyboard", async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Expand Aldra' }))
    ;(await picker('Teams for Aldralt: Blue')).focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('menu')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(writes).toEqual(['POST /api/raid-teams/red/members {"character_ids":["alt"]}']))
    await user.keyboard('{Escape}')
    expect(await picker('Teams for Aldralt: Red, Blue')).toHaveFocus()
  })

  it('lists a raider under each of their teams, sorted by team', async () => {
    members[0].characters[0].raid_teams = [RED, BLUE]
    const user = await open()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort members' }), 'team')
    const headers = ['Blue', 'Red', 'Unassigned'].map(label => screen.getAllByText(label).find(el => el.className.includes('uppercase'))!.parentElement!.parentElement!)
    expect(headers.map(section => within(section).queryAllByRole('button', { name: /^Expand/ }).map(b => b.getAttribute('aria-label')))).toEqual([
      ['Expand Aldra'], ['Expand Aldra'], ['Expand Borin'],
    ])
  })

  it('does not call anyone unassigned when the teams could not be read', async () => {
    members = [member('Borin', [character('borin', 'Borin', true)])]
    render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><MemberManager /></SWRConfig>)
    await screen.findByText('Borin')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort members' }), 'team')
    expect(screen.getByText("Couldn't load teams")).toBeInTheDocument()
    expect(screen.queryByText('Unassigned')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Teams for/ })).not.toBeInTheDocument()
  })
})
