// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { encodeCursor, parseLootHistoryQuery } from '../loot-history'

const ID = '00000000-0000-4000-8000-000000000001'
const parse = (query: string) => parseLootHistoryQuery(new URLSearchParams(query))

describe('parseLootHistoryQuery', () => {
  it('asks for 100 awards when nothing is given', () => {
    expect(parse('')).toEqual({ query: { limit: 100 } })
  })

  it('reads the dates, the limit and the cursor of an earlier page', () => {
    const cursor = encodeCursor({ awardedOn: '2027-01-05', id: ID })
    expect(parse(`from=2027-01-01&to=2027-01-31&limit=500&cursor=${cursor}`)).toEqual({
      query: { from: '2027-01-01', to: '2027-01-31', limit: 500, after: { awardedOn: '2027-01-05', id: ID } },
    })
  })

  it.each([
    ['from=yesterday', 'from'], ['from=', 'from'], ['to=2027-02-30', 'to'], ['to=2027-1-5', 'to'],
    ['from=2027-02-01&to=2027-01-01', 'from'],
    ['limit=0', 'limit'], ['limit=501', 'limit'], ['limit=-1', 'limit'], ['limit=1.5', 'limit'], ['limit=', 'limit'],
    ['cursor=', 'cursor'], ['cursor=nonsense', 'cursor'],
  ])('says what is wrong with %s', (query, name) => {
    expect(parse(query)).toEqual({ error: expect.stringContaining(name) })
  })

  // The cursor goes into a PostgREST filter string, so it must never carry one.
  it.each([
    `2027-01-05|${ID}),guild_id.neq.x`, `2027-01-05,id.neq.x|${ID}`, `2027-01-05|${ID}|more`, '2027-01-05|', '2027-01-05',
  ])('refuses a cursor made by hand: %s', (text) => {
    expect(parse(`cursor=${Buffer.from(text).toString('base64url')}`)).toEqual({ error: expect.stringContaining('cursor') })
  })
})
