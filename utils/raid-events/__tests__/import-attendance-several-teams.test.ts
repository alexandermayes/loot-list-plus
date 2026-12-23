// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeFakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'
import { importAttendanceByTeam, parseAttendanceMarks } from '../team-routing'

// GH #619: the addon names no team, so with raiders on several teams the import
// works out which team raided from who came.

const GUILD = 'g1'
const DATE = '2026-12-19' // a Saturday
const SATURDAY = 6

/** Rosters by team, e.g. { red: ['ana', 'bo'], blue: ['bo'] }. Raiders are named after their id. */
function guild(rosters: Record<string, string[]>, extra: { raids?: Row[]; marks?: Row[]; days?: Record<string, number> } = {}) {
  const fake = makeFakeQueryDb({
    raid_team_members: Object.entries(rosters).flatMap(([raid_team_id, names]) =>
      names.map(name => ({ id: `${raid_team_id}-${name}`, guild_id: GUILD, character_id: name, raid_team_id }))),
    raid_teams: Object.keys(rosters).map((id, sort_order) => ({
      id, guild_id: GUILD, sort_order, created_at: '2026-01-01T00:00:00Z',
      raid_days_override: null, schedule_history: [{ days: [extra.days?.[id] ?? 2], effective_from: '2026-01-01' }],
    })),
    guilds: [{ id: GUILD, active_expansion_id: null }],
    guild_settings: [],
    raid_events: extra.raids ?? [],
    attendance_records: extra.marks ?? [],
  })
  const members = [...new Set([...Object.values(rosters).flat(), 'nobody'])].map(name => ({ charId: name, name }))
  return {
    fake,
    import: (came: string[], marks: Record<string, string> = {}) =>
      importAttendanceByTeam(fake.client, GUILD, DATE, members, new Set(came), parseAttendanceMarks(marks)),
    /** What each team's raid holds, as { red: { ana: 'attended' } }. */
    raids: () => {
      const byTeam: Record<string, Record<string, string>> = {}
      for (const event of fake.tables.raid_events) {
        byTeam[event.raid_team_id] = Object.fromEntries(
          fake.tables.attendance_records.filter(r => r.raid_event_id === event.id).map(r => [r.character_id, r.status]))
      }
      return byTeam
    },
  }
}

const raid = (id: string, raid_team_id: string): Row => ({ id, guild_id: GUILD, raid_date: DATE, raid_team_id, raid_tier_id: null, is_bonus: false })
const attended = (raid_event_id: string, character_id: string): Row => ({ id: `${raid_event_id}-${character_id}`, raid_event_id, character_id, attended: true, status: 'attended', signed_up: false })

describe('importAttendanceByTeam with raiders on several teams', () => {
  it('records a shared raider with the team that has the most of the players, and gives the other team no raid', async () => {
    const g = guild({ red: ['ana', 'bo', 'cy'], blue: ['cy', 'dee', 'eve'] })
    const result = await g.import(['ana', 'bo', 'cy'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'attended', cy: 'attended' } })
    expect(result).toMatchObject({ attendedCount: 3, absentCount: 0 })
  })

  it('a shared raider alone never marks their other team as raiding', async () => {
    // Blue is first in the guild's order, and one of its raiders came with Red.
    const g = guild({ blue: ['cy', 'dee'], red: ['ana', 'bo', 'cy'] })
    await g.import(['ana', 'cy'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'absent', cy: 'attended' } })
  })

  it('records both teams when both raided, without an absence for the shared raider on the other one', async () => {
    const g = guild({ red: ['ana', 'bo', 'cy'], blue: ['cy', 'dee', 'eve'] })
    await g.import(['ana', 'bo', 'cy', 'dee'])
    expect(g.raids()).toEqual({
      red: { ana: 'attended', bo: 'attended', cy: 'attended' },
      blue: { dee: 'attended', eve: 'absent' },
    })
  })

  it('marks a shared raider who did not come absent with each of their teams that raided', async () => {
    const g = guild({ red: ['ana', 'cy'], blue: ['cy', 'dee'] })
    await g.import(['ana', 'dee'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', cy: 'absent' }, blue: { cy: 'absent', dee: 'attended' } })
  })

  it('benches a shared raider on one raid and excuses them from both', async () => {
    const g = guild({ red: ['ana', 'bo', 'cy', 'dee'], blue: ['cy', 'dee', 'eve'] })
    await g.import(['ana', 'bo', 'eve'], { cy: 'benched', dee: 'excused' })
    expect(g.raids()).toEqual({
      red: { ana: 'attended', bo: 'attended', cy: 'benched', dee: 'excused' },
      blue: { dee: 'excused', eve: 'attended' },
    })
  })

  it('records shared raiders whose own teams did not raid as fill-ins with the team that did', async () => {
    const g = guild({ red: ['ana', 'bo'], blue: ['cy'], green: ['cy'] })
    await g.import(['ana', 'bo', 'cy'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'attended', cy: 'attended' } })
  })

  describe('when two teams have equally many of the players', () => {
    const both = { red: ['ana', 'bo'], blue: ['ana', 'bo'] }

    it('picks the team scheduled that day, then the first team', async () => {
      const scheduled = guild(both, { days: { blue: SATURDAY } })
      await scheduled.import(['ana', 'bo'])
      expect(scheduled.raids()).toEqual({ blue: { ana: 'attended', bo: 'attended' } })

      const neither = guild(both)
      await neither.import(['ana', 'bo'])
      expect(neither.raids()).toEqual({ red: { ana: 'attended', bo: 'attended' } })
    })

    it('puts a second group of the night on the other team, and leaves the first group as it was', async () => {
      const everyone = ['ana', 'bo', 'cy', 'dee']
      const g = guild({ red: everyone, blue: everyone })
      await g.import(['ana', 'bo'])
      expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'attended', cy: 'absent', dee: 'absent' } })
      await g.import(['cy', 'dee'])
      expect(g.raids()).toEqual({
        red: { ana: 'attended', bo: 'attended' },
        blue: { cy: 'attended', dee: 'attended' },
      })
    })

    it('puts the same group on the same raid when it is sent again', async () => {
      const g = guild(both, { days: { red: SATURDAY }, raids: [raid('ev-blue', 'blue')], marks: [attended('ev-blue', 'ana')] })
      await g.import(['ana', 'bo'])
      await g.import(['ana', 'bo'], { bo: 'late' })
      expect(g.raids()).toEqual({ blue: { ana: 'attended', bo: 'late' } })
    })
  })

  it('never turns a shared raider who attended that night into an absence', async () => {
    // Red's officer marked Cy on Blue by hand. Cy is not in Red's group.
    const g = guild({ red: ['ana', 'bo', 'cy'], blue: ['cy', 'dee'] }, { raids: [raid('ev-blue', 'blue')], marks: [attended('ev-blue', 'cy')] })
    await g.import(['ana', 'bo', 'dee'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'attended' }, blue: { cy: 'attended', dee: 'attended' } })
  })

  // Rule 2: a shared raider alone never marks a team as having raided.
  describe('when nothing but one shared raider points at a team', () => {
    it('saves no raid for them and people on no team', async () => {
      const g = guild({ red: ['ana', 'cy'], blue: ['cy', 'dee'] })
      const result = await g.import(['nobody', 'cy'])
      expect(result).toEqual({ eventIds: [], attendedCount: 0, absentCount: 0 })
      expect(g.raids()).toEqual({})
    })

    it('records them with the team that did raid, even when neither of theirs did', async () => {
      // Blue is first in the guild's order, so a tie would go to it.
      const g = guild({ blue: ['cy', 'dee'], green: ['cy'], red: ['ana', 'bo'] })
      await g.import(['ana', 'cy'])
      expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'absent', cy: 'attended' } })
    })
  })

  // Rule 2: a shared raider is not marked absent on their other team's raid.
  describe('when each team is imported on its own', () => {
    const rosters = { red: ['ana', 'bo', 'cy'], blue: ['cy', 'dee', 'eve'] }
    const both = {
      red: { ana: 'attended', bo: 'attended' },
      blue: { cy: 'attended', dee: 'attended', eve: 'attended' },
    }

    it('leaves no absence behind, whichever team is imported first', async () => {
      const blueFirst = guild(rosters)
      await blueFirst.import(['cy', 'dee', 'eve'])
      await blueFirst.import(['ana', 'bo'])
      expect(blueFirst.raids()).toEqual(both)

      const redFirst = guild(rosters)
      await redFirst.import(['ana', 'bo'])
      expect(redFirst.raids().red.cy).toBe('absent')
      await redFirst.import(['cy', 'dee', 'eve'])
      expect(redFirst.raids()).toEqual(both)
    })

    it.each([
      ['an absence an officer marked', { status: 'absent', attended: false, signed_up: false, modified_by: 'officer' }],
      ['a sign-up', { status: 'absent', attended: false, signed_up: true, modified_by: null }],
      ['Standby from the import', { status: 'benched', attended: false, was_benched: true, signed_up: false, modified_by: null }],
    ])('keeps %s', async (_what, mark) => {
      const g = guild(rosters, { raids: [raid('ev-red', 'red')], marks: [{ id: 'm1', raid_event_id: 'ev-red', character_id: 'cy', ...mark }] })
      await g.import(['cy', 'dee', 'eve'])
      expect(g.raids().red).toEqual({ cy: mark.status })
    })

    it('leaves the absences of raiders on one team, and of shared raiders who did not come', async () => {
      const g = guild({ red: ['ana', 'bo', 'cy', 'fay'], blue: ['cy', 'dee', 'eve', 'fay'] })
      await g.import(['ana'])
      await g.import(['cy', 'dee', 'eve'])
      expect(g.raids()).toEqual({
        red: { ana: 'attended', bo: 'absent', fay: 'absent' },
        blue: { cy: 'attended', dee: 'attended', eve: 'attended', fay: 'absent' },
      })
    })
  })

  describe('when the night is imported again with a fuller list', () => {
    it('keeps a shared raider on the raid they are already marked present at', async () => {
      const g = guild({ red: ['ana', 'cy'], blue: ['cy', 'dee', 'eve', 'fay'] })
      await g.import(['ana', 'cy'])
      expect(g.raids()).toEqual({ red: { ana: 'attended', cy: 'attended' } })
      await g.import(['ana', 'cy', 'dee', 'eve', 'fay'])
      expect(g.raids()).toEqual({
        red: { ana: 'attended', cy: 'attended' },
        blue: { dee: 'attended', eve: 'attended', fay: 'attended' },
      })
    })

    it('gives a team no raid when everybody who pointed at it is kept somewhere else', async () => {
      const g = guild({ red: ['ana'], blue: ['cy', 'dee'], green: ['cy', 'dee'] }, {
        raids: [raid('ev-red', 'red')], marks: [attended('ev-red', 'cy'), attended('ev-red', 'dee')],
      })
      await g.import(['ana', 'cy', 'dee'])
      expect(g.raids()).toEqual({ red: { ana: 'attended', cy: 'attended', dee: 'attended' } })
    })

    it('does not pull a second group onto the first group\'s raid', async () => {
      const everyone = ['ana', 'bo', 'cy', 'dee']
      const g = guild({ red: everyone, blue: everyone })
      await g.import(['ana', 'bo'])
      await g.import(['ana', 'cy', 'dee'])
      expect(g.raids()).toEqual({
        red: { ana: 'attended', bo: 'attended' },
        blue: { ana: 'attended', cy: 'attended', dee: 'attended' },
      })
    })
  })

  it('reads neither the teams nor the night\'s marks in a guild where everyone is on one team', async () => {
    const g = guild({ red: ['ana', 'bo'], blue: ['cy'] })
    await g.import(['ana', 'cy'])
    expect(g.raids()).toEqual({ red: { ana: 'attended', bo: 'absent' }, blue: { cy: 'attended' } })
    expect(g.fake.calls.some(call => call.table === 'raid_teams')).toBe(false)
    expect(g.fake.calls.filter(call => call.table === 'attendance_records' && call.kind === 'select')).toHaveLength(2)
  })
})
