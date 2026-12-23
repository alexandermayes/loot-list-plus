import { afterEach, describe, expect, it, vi } from 'vitest'
import { setOnTeam } from '../team-membership'

const character = { id: 'char-1', name: 'Aldra' }

function stubFetch(answer: { ok: boolean; json?: () => Promise<unknown> }) {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${url} ${init.body}`)
    return { json: async () => ({}), ...answer }
  }))
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('setOnTeam', () => {
  it.each([[true, 'POST'], [false, 'DELETE']])('changes one team and no other (on the team: %s)', async (onTeam, method) => {
    const calls = stubFetch({ ok: true })
    await setOnTeam(character, 'red', onTeam)
    expect(calls).toEqual([`${method} /api/raid-teams/red/members {"character_ids":["char-1"]}`])
  })

  it('passes on why the server refused', async () => {
    stubFetch({ ok: false, json: async () => ({ error: 'Officer permissions required' }) })
    await expect(setOnTeam(character, 'red', true)).rejects.toThrow('Officer permissions required')
  })

  it('names the character when the server gave no reason', async () => {
    stubFetch({ ok: false, json: async () => { throw new Error('not JSON') } })
    await expect(setOnTeam(character, 'red', false)).rejects.toThrow("Couldn't update Aldra's teams. Try again.")
  })
})
