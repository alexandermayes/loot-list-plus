import { beforeEach, describe, expect, it } from 'vitest'
import { awardsToCelebrate, rememberCelebrated } from '../award-moment'

const now = new Date(2026, 11, 19, 22, 0)
const award = (id: string, awarded_date = '2026-12-18') => ({ id, awarded_date })

describe('awardsToCelebrate', () => {
  beforeEach(() => window.localStorage.clear())

  it('picks awards from the last week that were not celebrated yet', () => {
    const awards = [award('new'), award('old', '2026-12-01'), award('seen')]
    rememberCelebrated(['seen'], window.localStorage)
    expect(awardsToCelebrate(awards, window.localStorage, now).map((a) => a.id)).toEqual(['new'])
  })

  it('reads a timestamp as its calendar day and ignores an unreadable date', () => {
    const awards = [award('a', '2026-12-18T00:00:00+00:00'), award('b', '')]
    expect(awardsToCelebrate(awards, window.localStorage, now).map((a) => a.id)).toEqual(['a'])
  })

  it('stays quiet when storage is missing, throws or holds junk', () => {
    const throwing = { getItem: () => { throw new Error('blocked') } }
    expect(awardsToCelebrate([award('a')], null, now)).toEqual([])
    expect(awardsToCelebrate([award('a')], throwing, now)).toEqual([])
    window.localStorage.setItem('lootlist_awards_seen', '{oops')
    expect(awardsToCelebrate([award('a')], window.localStorage, now)).toEqual([])
  })
})

describe('rememberCelebrated', () => {
  beforeEach(() => window.localStorage.clear())

  it('keeps earlier awards and drops the oldest past fifty', () => {
    rememberCelebrated(Array.from({ length: 50 }, (_, i) => `a${i}`), window.localStorage)
    rememberCelebrated(['newest'], window.localStorage)
    const stored = JSON.parse(window.localStorage.getItem('lootlist_awards_seen') ?? '[]')
    expect(stored).toHaveLength(50)
    expect(stored[0]).toBe('newest')
    expect(stored).not.toContain('a49')
  })

  it('says so when the browser refuses to store', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    expect(rememberCelebrated(['a'], full)).toBe(false)
    expect(rememberCelebrated(['a'], null)).toBe(false)
  })
})
