import { afterEach, describe, expect, it, vi } from 'vitest'
import { moveToTeam } from '../team-move'

const character = { id: 'char-1', name: 'Aldra' }

function stubFetch(answer: (url: string, method: string) => { ok: boolean; json?: () => Promise<unknown> }) {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${url}`)
    return { json: async () => ({}), ...answer(url, init.method!) }
  }))
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('moveToTeam', () => {
  it('leaves the old team alone when the new team refuses the character', async () => {
    const calls = stubFetch(() => ({ ok: false, json: async () => ({ error: 'Team is full' }) }))
    await expect(moveToTeam(character, 'old', 'new')).rejects.toThrow('Team is full')
    expect(calls).toEqual(['POST /api/raid-teams/new/members'])
  })

  it('joins the new team before leaving the old one', async () => {
    const calls = stubFetch(() => ({ ok: true }))
    await moveToTeam(character, 'old', 'new')
    expect(calls).toEqual(['POST /api/raid-teams/new/members', 'DELETE /api/raid-teams/old/members'])
  })

  it('reports a removal that failed', async () => {
    stubFetch(() => ({ ok: false }))
    await expect(moveToTeam(character, 'old', null)).rejects.toThrow("Couldn't update Aldra's team")
  })
})
