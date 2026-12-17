import { describe, expect, it, vi } from 'vitest'

import CreateGuildRedirect from '../create/page'
import DiscordJoinRedirect from '../discord-join/page'
import GuildSelectRedirect from '../page'

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
}))

// Announcements, Discord posts and sign-in links point at these addresses, so
// they have to keep landing on the right dialog in the dashboard.
describe('old guild-select pages', () => {
  it.each([
    [{}, '/overview?openGuildModal=create'],
    [{ game: 'forever' }, '/overview?openGuildModal=create&game=forever'],
    [{ game: 'classic' }, '/overview?openGuildModal=create&game=classic'],
    [{ game: 'x&next=//evil.com' }, '/overview?openGuildModal=create'],
    [{ game: ['classic', 'forever'] }, '/overview?openGuildModal=create'],
  ])('create with %o opens the create dialog', async (query, path) => {
    await expect(CreateGuildRedirect({ searchParams: Promise.resolve(query) })).rejects.toThrow(`redirect:${path}`)
  })

  it('discord-join opens the join dialog on Discord servers', () => {
    expect(() => DiscordJoinRedirect()).toThrow('redirect:/overview?openGuildModal=discord')
  })

  it('guild-select goes to the overview', () => {
    expect(() => GuildSelectRedirect()).toThrow('redirect:/overview')
  })
})
