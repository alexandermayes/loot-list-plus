import { describe, expect, it } from 'vitest'
import { daysUntilRaid, raidNightLine, todayInTimezone } from '../raid-night'

describe('raid-night line', () => {
  it('says today on the raid day and tomorrow the day before', () => {
    const today = new Date(2026, 11, 16)
    expect(raidNightLine(daysUntilRaid(new Date(2026, 11, 16), today))).toBe('Raid night is today. Flasks ready?')
    expect(raidNightLine(daysUntilRaid(new Date(2026, 11, 17), today))).toBe('Raid night is tomorrow.')
  })

  it('says nothing two days out', () => {
    const today = new Date(2026, 11, 16)
    expect(raidNightLine(daysUntilRaid(new Date(2026, 11, 18), today))).toBeNull()
  })

  it('does not call the day before a raid "today", whatever the hour', () => {
    // Late evening on the 16th: the raid on the 17th is under 24 hours away, and is still tomorrow.
    const lateEvening = new Date(2026, 11, 16, 23, 30)
    const today = todayInTimezone('not-a-timezone', lateEvening)
    expect(today.getHours()).toBe(0)
    expect(raidNightLine(daysUntilRaid(new Date(2026, 11, 17), today))).toBe('Raid night is tomorrow.')
  })

  it('counts calendar days across a daylight-saving change', () => {
    // 23 or 25 hours apart in zones that change clocks on these dates; still one day.
    expect(daysUntilRaid(new Date(2026, 2, 9), new Date(2026, 2, 8))).toBe(1)
    expect(daysUntilRaid(new Date(2026, 10, 2), new Date(2026, 10, 1))).toBe(1)
  })

  it('reads the calendar date in the guild timezone, not the browser', () => {
    // 03:00 UTC on the 17th is still the 16th in Los Angeles.
    const now = new Date(Date.UTC(2026, 11, 17, 3, 0))
    const today = todayInTimezone('America/Los_Angeles', now)
    expect([today.getFullYear(), today.getMonth(), today.getDate()]).toEqual([2026, 11, 16])
  })
})
