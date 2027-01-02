// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { SCORED_SETTINGS, SETTINGS_ROW, WEDNESDAYS, markRows } from '@/lib/attendance/__tests__/scored-settings'
import { GET } from '../route'

type Row = Record<string, unknown>

const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))

vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: async () => ({ user: { id: 'officer' }, error: null }) }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: async () => ({ hasPermission: true }) }))
vi.mock('@/utils/supabase/service-role', () => ({
  createServiceRoleClient: () => ({
    from(table: string) {
      let rows = state.tables[table] ?? []
      let columns: string[] | null = null
      // Only the columns asked for come back, as from the real database.
      const shape = (row: Row | undefined) => row && columns
        ? Object.fromEntries(columns.filter(column => column in row).map(column => [column, row[column]]))
        : row ?? null
      const query: Record<string, unknown> = {}
      for (const method of ['ilike', 'is', 'order', 'limit', 'range']) query[method] = () => query
      query.select = (list: string) => {
        if (!list.includes('(')) columns = list.split(',').map(column => column.trim())
        return query
      }
      query.eq = (column: string, value: unknown) => { rows = rows.filter(row => row[column] === value); return query }
      query.in = (column: string, values: unknown[]) => { rows = rows.filter(row => values.includes(row[column])); return query }
      query.gte = (column: string, value: string) => { rows = rows.filter(row => String(row[column]) >= value); return query }
      query.lte = (column: string, value: string) => { rows = rows.filter(row => String(row[column]) <= value); return query }
      query.single = query.maybeSingle = async () => ({ data: shape(rows[0]), error: null })
      query.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows.map(shape), error: null }).then(resolve)
      return query
    },
  }),
}))

// With a Tuesday reset and 4 weeks, Dec 31 counts Dec 1 to Dec 28.
const NIGHTS = [[1, 2, 3], [8, 9, 10], [15, 16, 17], [22, 23, 24]].map(week => week.map(day => `2026-12-${String(day).padStart(2, '0')}`))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T20:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/admin/diagnose', () => {
  it.each([
    [2, { score: 4, raidsAttended: 8, raidsInWindow: 8 }],
    [null, { score: 8 / 3, raidsAttended: 8, raidsInWindow: 12 }],
  ])('scores two of three raids a week as the Master Sheet does when the weekly minimum is %s', async (minimum, expected) => {
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{
        guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 4, attendance_type: 'linear',
        raid_days_per_week: 2, first_raid_day: null, second_raid_day: null, weekly_attendance_minimum: minimum,
      }],
      guilds: [{ id: 'guild-1', active_expansion_id: null }],
      raid_events: NIGHTS.flat().map(date => ({ id: date, guild_id: 'guild-1', raid_date: date, is_skipped: false, raid_team_id: null, is_bonus: false })),
      attendance_records: NIGHTS.flatMap(week => week.slice(0, 2)).map(date => ({
        character_id: 'char-1', raid_event_id: date, attended: true, signed_up: false, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    expect(res.status).toBe(200)
    expect((await res.json()).attendance.computed_score).toMatchObject(expected)
  })

  it.each([
    [true, 4],
    [false, 3],
  ])('counts a raid missed in a vacation week as made when the setting is %s, for a raider with no marks that week', async (vacation_weeks_enabled, score) => {
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{
        guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 4, attendance_type: 'linear', vacation_weeks_enabled,
        raid_days_per_week: 3, first_raid_day: null, second_raid_day: null, weekly_attendance_minimum: null,
      }],
      guilds: [{ id: 'guild-1', active_expansion_id: null }],
      vacation_weeks: [{ id: 'off-1', guild_id: 'guild-1', character_id: 'char-1', week_start: '2026-12-15' }],
      raid_events: NIGHTS.flat().map(date => ({ id: date, guild_id: 'guild-1', raid_date: date, is_skipped: false, raid_team_id: null, is_bonus: false })),
      attendance_records: NIGHTS.filter((_, week) => week !== 2).flat().map(date => ({
        character_id: 'char-1', raid_event_id: date, attended: true, signed_up: false, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    expect((await res.json()).attendance.computed_score.score).toBe(score)
  })

  it.each([
    ['no team raids more than two days', [{ raid_days_per_week: 2 }, { raid_days_per_week: 1 }], 8],
    ["a team follows the guild's three raid days", [{ raid_days_per_week: 2 }, null], 12],
    ['the guild has no teams', [], 12],
  ])('pays a raider on no team for two of three raids a week, when %s', async (_name, overrides, score) => {
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{
        guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 12, attendance_type: 'points-per-raid', weekly_attendance_minimum: 2,
      }],
      guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
      expansions: [{ id: 'exp-1', raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 }],
      raid_teams: [...overrides.map(raid_days_override => ({ guild_id: 'guild-1', raid_days_override })), { guild_id: 'guild-2', raid_days_override: { raid_days_per_week: 5 } }],
      raid_events: NIGHTS.flatMap(week => week.map((date, night) => ({ id: date, guild_id: 'guild-1', raid_date: date, is_skipped: false, raid_team_id: night < 2 ? 'red' : 'blue', is_bonus: true }))),
      attendance_records: NIGHTS.flatMap(week => week.slice(0, 2)).map(date => ({
        character_id: 'char-1', raid_event_id: date, attended: true, signed_up: true, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    expect((await res.json()).attendance.computed_score.score).toBe(score)
  })

  it.each([
    ["its own two raid days", { raid_days_per_week: 2 }, 8],
    ["the guild's three raid days", null, 12],
  ])('pays a full week for a team with %s', async (_name, raid_days_override, score) => {
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{
        guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 12, attendance_type: 'points-per-raid',
        raid_days_per_week: 3, first_raid_day: null, second_raid_day: null, weekly_attendance_minimum: 2,
      }],
      guilds: [{ id: 'guild-1', active_expansion_id: null }],
      raid_team_members: [{ character_id: 'char-1', guild_id: 'guild-1', raid_team_id: 'red', raid_teams: { raid_days_override } }],
      raid_events: NIGHTS.flat().map(date => ({ id: date, guild_id: 'guild-1', raid_date: date, is_skipped: false, raid_team_id: 'red', is_bonus: true })),
      attendance_records: NIGHTS.flatMap(week => week.slice(0, 2)).map(date => ({
        character_id: 'char-1', raid_event_id: date, attended: true, signed_up: true, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    expect((await res.json()).attendance.computed_score.score).toBe(score)
  })

  // Red raids with the guild from Tuesday to Thursday, Blue on Friday and Saturday.
  const blueDays = { raid_days_per_week: 2, first_raid_day: 5, second_raid_day: 6 }
  it.each([
    ['on no team, who makes two of three raids', null, [0, 1], ['Tue', 'Wed', 'Thu'], 8, 12],
    ['on no team, who also joins Blue once a week', null, [0, 1, 3], ['Tue', 'Wed', 'Thu'], 12, 16],
    ["on Red, who makes only the guild's third raid day", 'red', [2], ['Tue', 'Wed', 'Thu'], 4, 12],
    ['on Blue, who makes one of two raids', 'blue', [4], ['Fri', 'Sat'], 4, 8],
  ])('goes by the raid days of a raider %s', async (_name, team, made, raid_days, raidsAttended, raidsInWindow) => {
    const raids = NIGHTS.flatMap(([tuesday]) => [0, 1, 2, 3, 4].map(night => {
      const raid_date = `2026-12-${String(Number(tuesday.slice(-2)) + night).padStart(2, '0')}`
      return { id: raid_date, guild_id: 'guild-1', raid_date, is_skipped: false, raid_team_id: night < 3 ? 'red' : 'blue', is_bonus: false, night }
    }))
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{ guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 4, attendance_type: 'linear', weekly_attendance_minimum: null }],
      guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
      expansions: [{ id: 'exp-1', raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 }],
      raid_teams: [null, blueDays].map(raid_days_override => ({ guild_id: 'guild-1', raid_days_override })),
      raid_team_members: team ? [{ character_id: 'char-1', guild_id: 'guild-1', raid_team_id: team, raid_teams: { raid_days_override: team === 'blue' ? blueDays : null } }] : [],
      raid_events: raids,
      attendance_records: raids.filter(raid => made.includes(raid.night)).map(raid => ({
        character_id: 'char-1', raid_event_id: raid.id, attended: true, signed_up: true, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    const { attendance } = await res.json()
    expect(attendance.raid_days).toEqual(raid_days)
    expect(attendance.computed_score).toMatchObject({ raidsAttended, raidsInWindow })
  })

  it.each([
    ['their better one', false, { teamId: 'blue', raidsAttended: 8, raidsInWindow: 8 }],
    ['both when the guild scores teams together', true, { raidsAttended: 8, raidsInWindow: 20 }],
  ])('scores a raider on two teams on %s, and shows the raid days of both', async (_name, combined_team_attendance, expected) => {
    const raids = NIGHTS.flatMap(([tuesday]) => [0, 1, 2, 3, 4].map(night => {
      const raid_date = `2026-12-${String(Number(tuesday.slice(-2)) + night).padStart(2, '0')}`
      return { id: raid_date, guild_id: 'guild-1', raid_date, is_skipped: false, raid_team_id: night < 3 ? 'red' : 'blue', is_bonus: false, night }
    }))
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{ guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 4, attendance_type: 'linear', weekly_attendance_minimum: null, combined_team_attendance }],
      guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
      expansions: [{ id: 'exp-1', raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 }],
      raid_team_members: [['red', null], ['blue', blueDays]].map(([id, raid_days_override], sort_order) => ({
        character_id: 'char-1', guild_id: 'guild-1', raid_team_id: id, raid_teams: { raid_days_override, sort_order },
      })),
      raid_events: raids,
      // One raid with each team a week: 2 of Red's 3 nights, and both of Blue's 2.
      attendance_records: raids.filter(raid => [0, 3].includes(raid.night)).map(raid => ({
        character_id: 'char-1', raid_event_id: raid.id, attended: true, signed_up: true, no_call_no_show: false, status: 'attended',
      })),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    const { attendance } = await res.json()
    expect(attendance.raid_days).toEqual(['Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(attendance.computed_score).toMatchObject(expected)
  })

  it('counts the raids a team held before it changed its nights, not the empty ones', async () => {
    // Blue raided Tuesday and Wednesday for two weeks, then moved to Friday and Saturday. Thursday was never a raid.
    const schedule_history = [{ days: [2, 3, 4], effective_from: '2026-11-01' }, { days: [5, 6], effective_from: '2026-12-15' }]
    const raids = ['01', '02', '03', '08', '09', '10', '18', '19', '25', '26'].map(day => ({
      id: day, guild_id: 'guild-1', raid_date: `2026-12-${day}`, is_skipped: false, raid_team_id: 'blue', is_bonus: false,
    }))
    const marked = (character_id: string, raid_event_id: string) =>
      ({ character_id, raid_event_id, attended: true, signed_up: true, no_call_no_show: false, status: 'attended' })
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{ guild_id: 'guild-1', rolling_attendance_weeks: 4, max_attendance_bonus: 4, attendance_type: 'linear', weekly_attendance_minimum: null }],
      guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
      expansions: [{ id: 'exp-1', raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 3 }],
      raid_teams: [{ guild_id: 'guild-1', raid_days_override: blueDays }],
      raid_team_members: [{ character_id: 'char-1', guild_id: 'guild-1', raid_team_id: 'blue', raid_teams: { raid_days_override: blueDays, schedule_history } }],
      raid_events: raids,
      attendance_records: [
        ...['01', '02', '08', '18', '19', '25', '26'].map(day => marked('char-1', day)),
        ...['01', '02', '08', '09'].map(day => marked('char-2', day)),
      ],
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    const { attendance } = await res.json()
    expect(attendance.computed_score).toMatchObject({ raidsAttended: 7, raidsInWindow: 8 })
  })

  // The guild raids Wednesday, Thursday, Saturday and Sunday, and its raid week starts on Saturday. With a
  // Tuesday reset, Saturday 26 December counts 24 November to 21 December. The raids go back a week further.
  describe('when the first raid day is not the reset day', () => {
    const raids = Array.from({ length: 41 }, (_, i) => new Date(2026, 10, 16 + i)).filter(date => [0, 3, 4, 6].includes(date.getDay())).map(date => {
      const raid_date = `2026-${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')}`
      const raid_team_id = [3, 4].includes(date.getDay()) ? 'red' : 'blue'
      return { id: raid_date, guild_id: 'guild-1', raid_date, is_skipped: false, raid_team_id, is_bonus: false }
    })
    const RED = { id: 'red', raid_days_override: { raid_days_per_week: 2, first_raid_day: 3, second_raid_day: 4 }, sort_order: 0 }
    const BLUE = { id: 'blue', raid_days_override: { raid_days_per_week: 2, first_raid_day: 6, second_raid_day: 0 }, sort_order: 1 }

    const diagnose = async (made: string[], teams: { id: string; raid_days_override: object; sort_order: number; rolling_weeks_override?: number }[] = [], settings: Row = {}) => {
      vi.setSystemTime(new Date('2026-12-26T20:00:00Z'))
      state.tables = {
        characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
        character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
        guild_settings: [{
          guild_id: 'guild-1', rolling_attendance_weeks: 4, week_reset_day: 2, max_attendance_bonus: 20, attendance_type: 'linear', use_signups: false,
          weekly_attendance_minimum: null, ...settings,
        }],
        guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
        expansions: [{ id: 'exp-1', raid_days_per_week: 4, first_raid_day: 6, second_raid_day: 0, third_raid_day: 3, fourth_raid_day: 4 }],
        raid_teams: [RED, BLUE].map(team => ({ guild_id: 'guild-1', raid_days_override: team.raid_days_override })),
        raid_team_members: teams.map(team => ({ character_id: 'char-1', guild_id: 'guild-1', raid_team_id: team.id, raid_teams: team })),
        raid_events: raids,
        attendance_records: made.map(date => ({
          character_id: 'char-1', raid_event_id: date, attended: true, signed_up: false, no_call_no_show: false, status: 'attended',
        })),
      }
      const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
      return (await res.json()).attendance
    }
    const datesOf = (attendance: { by_date: { date: string }[] }) => attendance.by_date.map(({ date }) => date)

    it('counts every raid since the reset 4 weeks ago, and prints that day', async () => {
      const wednesdays = ['2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23']
      const attendance = await diagnose(wednesdays)
      expect(attendance).toMatchObject({
        window: '2026-11-24 to 2026-12-26', weeks: 4, total_events: 19, records_found: 5,
        computed_score: { score: 5, raidsAttended: 4, raidsInWindow: 16 },
      })
      expect(datesOf(attendance)).toEqual(wednesdays.slice(1))
    })

    it.each([
      ['fewer weeks than the guild', 2, '2026-12-08', 5, 4],
      ['more weeks than the guild', 5, '2026-11-17', 4, 10],
    ])("counts a team's own %s", async (_name, rolling_weeks_override, from, score, raidsInWindow) => {
      const made = rolling_weeks_override === 2 ? ['2026-12-16'] : ['2026-11-18', '2026-12-16']
      const attendance = await diagnose(made, [{ ...RED, rolling_weeks_override }])
      expect(attendance).toMatchObject({ window: `${from} to 2026-12-26`, weeks: rolling_weeks_override, computed_score: { score, raidsInWindow } })
    })

    it('counts each of several teams over its own weeks, and prints those of the best one', async () => {
      // Every Red raid of its 2 weeks, and one of Blue's 8 in the guild's 4.
      const made = ['2026-11-28', '2026-12-09', '2026-12-10', '2026-12-16', '2026-12-17']
      const attendance = await diagnose(made, [{ ...RED, rolling_weeks_override: 2 }, BLUE])
      expect(attendance).toMatchObject({
        window: '2026-12-08 to 2026-12-26', weeks: 2, records_found: 4,
        computed_score: { teamId: 'red', score: 20, raidsAttended: 4, raidsInWindow: 4 },
      })
      expect(datesOf(attendance)).toEqual(made.slice(1))
    })

    it("counts the guild's weeks when it scores a raider's teams together", async () => {
      const attendance = await diagnose(['2026-11-25', '2026-11-28', '2026-12-16', '2026-12-19'],
        [{ ...RED, rolling_weeks_override: 2 }, { ...BLUE, rolling_weeks_override: 2 }], { combined_team_attendance: true })
      expect(attendance).toMatchObject({
        window: '2026-11-24 to 2026-12-26', weeks: 4, records_found: 4, computed_score: { score: 5, raidsAttended: 4, raidsInWindow: 16 },
      })
    })
  })

  it.each(SCORED_SETTINGS)('scores by the guild\'s own $setting', async ({ over, marks, score }) => {
    state.tables = {
      characters: [{ id: 'char-1', name: 'Aldra', user_id: 'user-1', class: { name: 'Mage' } }],
      character_guild_memberships: [{ character_id: 'char-1', guild_id: 'guild-1', role: 'Member', is_active: true, joined_at: null }],
      guild_settings: [{ guild_id: 'guild-1', ...SETTINGS_ROW, ...over }],
      guilds: [{ id: 'guild-1', active_expansion_id: 'exp-1' }],
      expansions: [{ id: 'exp-1', raid_days_per_week: 1, first_raid_day: 3 }],
      raid_events: WEDNESDAYS.map(date => ({ id: date, guild_id: 'guild-1', raid_date: date, is_skipped: false, raid_team_id: null, is_bonus: false })),
      attendance_records: markRows('char-1', marks),
    }
    const res = await GET(new NextRequest('http://localhost/api/admin/diagnose?guild_id=guild-1&character_name=Aldra'))
    expect((await res.json()).attendance.computed_score.score).toBe(score)
  })
})
