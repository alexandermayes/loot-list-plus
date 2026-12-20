// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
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
      for (const method of ['gte', 'lte', 'ilike', 'is', 'order', 'limit']) query[method] = () => query
      query.select = (list: string) => {
        if (!list.includes('(')) columns = list.split(',').map(column => column.trim())
        return query
      }
      query.eq = (column: string, value: unknown) => { rows = rows.filter(row => row[column] === value); return query }
      query.in = (column: string, values: unknown[]) => { rows = rows.filter(row => values.includes(row[column])); return query }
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
})
