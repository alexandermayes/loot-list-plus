import { afterEach, describe, expect, it } from 'vitest'

import { awardRaidId, awardRaidNight } from '../award-raid'

const runZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone
// Assigned, not deleted: on Windows, Node keeps a deleted zone.
afterEach(() => { process.env.TZ = runZone })

describe('awardRaidNight', () => {
  it.each([
    // The guild's stored zone is null: New York, the default it never changed.
    ['Monday 21:30 in a Pacific guild on the default zone', '2026-12-22T05:30:00Z', 'America/Los_Angeles', null, '2026-12-21'],
    ['Tuesday 20:00 in a Sydney guild on the default zone', '2026-12-22T09:00:00Z', 'Australia/Sydney', null, '2026-12-22'],
    ['Sunday 14:00 in a Sydney guild on the default zone', '2026-12-20T03:00:00Z', 'Australia/Sydney', null, '2026-12-20'],
    ['half past midnight, with the raid still running', '2026-12-22T05:30:00Z', 'America/New_York', 'America/New_York', '2026-12-21'],
    ['06:00, when the next night begins', '2026-12-22T11:00:00Z', 'America/New_York', 'America/New_York', '2026-12-22'],
    ['Monday 21:00 in New York, for an officer in Paris', '2026-12-22T02:00:00Z', 'Europe/Paris', 'America/New_York', '2026-12-21'],
    ['Tuesday 20:00 in Sydney, for an officer in Los Angeles', '2026-12-22T09:00:00Z', 'America/Los_Angeles', 'Australia/Sydney', '2026-12-22'],
  ])('%s', (_name, now, officerZone, guildZone, night) => {
    process.env.TZ = officerZone
    expect(awardRaidNight(guildZone, new Date(now))).toBe(night)
  })
})

describe('awardRaidId', () => {
  const raids = [{ id: 'tue', raid_date: '2026-12-22' }, { id: 'thu', raid_date: '2026-12-17' }, { id: 'mon', raid_date: '2026-12-21' }]

  it('takes the newest raid up to that night, never a later one', () => {
    expect(awardRaidId(raids, '2026-12-21')).toBe('mon')
    expect(awardRaidId(raids, '2026-12-20')).toBe('thu')
    expect(awardRaidId(raids, '2026-12-30')).toBe('tue')
  })

  it('gives null when every raid is later', () => {
    expect(awardRaidId(raids, '2026-12-01')).toBeNull()
    expect(awardRaidId([], '2026-12-21')).toBeNull()
  })
})
