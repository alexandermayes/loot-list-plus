// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeFakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'
import { routeRecordsToTeamEvents } from '../team-routing'

// GH #619: the Master Sheet with "All teams" sends the guild's newest raid,
// which no officer picked. Cass is on Alpha and Bravo, and Charlie raided too.

const GUILD = 'g1'
const DATE = '2026-12-19'

const raid = (id: string, raid_team_id: string | null, extra: Row = {}): Row =>
  ({ id, guild_id: GUILD, raid_date: DATE, raid_team_id, raid_tier_id: null, is_bonus: false, notes: null, ...extra })
const ALPHA = raid('ev-alpha', 'alpha')
const BRAVO = raid('ev-bravo', 'bravo')
const CHARLIE = raid('ev-charlie', 'charlie')

const mark = (raid_event_id: string, status: string): Row => ({ id: `${raid_event_id}-cass`, raid_event_id, character_id: 'cass', status })

async function save(award: Row, { raids = [ALPHA, BRAVO, CHARLIE], marks = [] as Row[], teams = true } = {}) {
  const fake = makeFakeQueryDb({
    raid_team_members: teams
      ? [
          { id: '1', guild_id: GUILD, character_id: 'cass', raid_team_id: 'alpha' },
          { id: '2', guild_id: GUILD, character_id: 'cass', raid_team_id: 'bravo' },
          { id: '3', guild_id: GUILD, character_id: 'odo', raid_team_id: 'alpha' },
        ]
      : [],
    raid_events: raids,
    attendance_records: marks,
  })
  const [saved] = await routeRecordsToTeamEvents(fake.client, GUILD, [{ character_id: 'cass', raid_event_id: 'ev-charlie', ...award } as {
    character_id: string | null; raid_event_id: string | null; raid_event_guessed?: boolean
  }])
  return saved.raid_event_id
}

const guessed = { raid_event_guessed: true }

describe('an award on a raid the page guessed, for a raider on several teams', () => {
  it('goes to the raid that night they are marked present at', async () => {
    expect(await save(guessed, { marks: [mark('ev-bravo', 'attended')] })).toBe('ev-bravo')
    expect(await save(guessed, { marks: [mark('ev-alpha', 'absent'), mark('ev-bravo', 'late')] })).toBe('ev-bravo')
  })

  it('stays with another team when that is where they were', async () => {
    expect(await save(guessed, { marks: [mark('ev-charlie', 'attended')] })).toBe('ev-charlie')
  })

  it('is saved with no raid when they are marked present at none, or with two teams', async () => {
    expect(await save(guessed)).toBeNull()
    expect(await save(guessed, { marks: [mark('ev-alpha', 'signed_up'), mark('ev-bravo', 'benched')] })).toBeNull()
    expect(await save(guessed, { marks: [mark('ev-alpha', 'attended'), mark('ev-bravo', 'attended')] })).toBeNull()
  })

  it('is saved with no raid even when the guess is one of their teams\' raids', async () => {
    expect(await save({ ...guessed, raid_event_id: 'ev-alpha' })).toBeNull()
  })

  it('ends up the same whichever order the database returns the raids in', async () => {
    const bonus = raid('ev-bravo-bonus', 'bravo', { is_bonus: true })
    for (const marks of [
      [mark('ev-bravo', 'attended')],
      [mark('ev-bravo', 'attended'), mark('ev-bravo-bonus', 'attended')],
    ]) {
      const raids = [ALPHA, BRAVO, bonus, CHARLIE]
      const oneWay = await save(guessed, { raids, marks })
      expect(oneWay).not.toBeNull()
      expect(await save(guessed, { raids: [...raids].reverse(), marks })).toBe(oneWay)
    }
  })
})

describe('every other award stays as it was', () => {
  it('a raid an officer picked is kept for a raider on several teams', async () => {
    expect(await save({}, { marks: [mark('ev-bravo', 'attended')] })).toBe('ev-charlie')
    expect(await save({ raid_event_guessed: false }, { marks: [mark('ev-bravo', 'attended')] })).toBe('ev-charlie')
  })

  it('a raider on one team still goes to that team\'s raid', async () => {
    expect(await save({ ...guessed, character_id: 'odo' })).toBe('ev-alpha')
  })

  it('a raider on no team, a name with no character, and a guild with no teams keep the guess', async () => {
    expect(await save({ ...guessed, character_id: 'stranger' })).toBe('ev-charlie')
    expect(await save({ ...guessed, character_id: null })).toBe('ev-charlie')
    expect(await save(guessed, { teams: false })).toBe('ev-charlie')
  })
})
