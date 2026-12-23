import { describe, it, expect } from 'vitest'
import { getAttendanceWindowEnd, guildToday } from '../attendance'

// 20:00 on Monday 21 December in Los Angeles: already Tuesday, the reset day, in UTC.
const MONDAY_EVENING_PACIFIC = new Date('2026-12-22T04:00:00Z')

describe("guildToday: today's date in the guild's raid time zone", () => {
  it.each([
    ['America/Los_Angeles', '2026-12-21'],
    ['America/Chicago', '2026-12-21'],
    ['America/New_York', '2026-12-21'],
    ['UTC', '2026-12-22'],
    ['Europe/Paris', '2026-12-22'],
    ['Pacific/Auckland', '2026-12-22'],
  ])('is read on the clock of %s, whatever zone the machine is in', (zone, day) => {
    expect(guildToday(zone, MONDAY_EVENING_PACIFIC)).toBe(day)
  })

  it.each([
    ['no zone', null],
    ['an empty zone', '  '],
  ])('uses New York, the column default, for %s', (_name, zone) => {
    expect(guildToday(zone, new Date('2026-12-22T04:59:00Z'))).toBe('2026-12-21')
    expect(guildToday(zone, new Date('2026-12-22T05:00:00Z'))).toBe('2026-12-22')
  })

  it('trims the stored zone', () => {
    expect(guildToday(' America/Los_Angeles ', MONDAY_EVENING_PACIFIC)).toBe('2026-12-21')
  })

  it('uses UTC for a zone name Intl rejects', () => {
    expect(guildToday('Mars/Olympus_Mons', MONDAY_EVENING_PACIFIC)).toBe('2026-12-22')
  })

  it("ends a Pacific guild's scoring window on the week before, until its own midnight", () => {
    expect(getAttendanceWindowEnd(guildToday('America/Los_Angeles', MONDAY_EVENING_PACIFIC), 2)).toBe('2026-12-14')
    expect(getAttendanceWindowEnd(guildToday('America/Los_Angeles', new Date('2026-12-22T08:00:00Z')), 2)).toBe('2026-12-21')
  })

  it('follows daylight saving time', () => {
    // Midnight in Los Angeles is 07:00 UTC in summer (PDT) and 08:00 UTC in winter (PST).
    expect(guildToday('America/Los_Angeles', new Date('2027-07-01T06:59:00Z'))).toBe('2027-06-30')
    expect(guildToday('America/Los_Angeles', new Date('2027-07-01T07:00:00Z'))).toBe('2027-07-01')
    expect(guildToday('America/Los_Angeles', new Date('2026-12-22T07:59:00Z'))).toBe('2026-12-21')
    expect(guildToday('America/Los_Angeles', new Date('2026-12-22T08:00:00Z'))).toBe('2026-12-22')
  })
})
