// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAttendanceSummary } from '../dashboard-attendance'

type Row = Record<string, unknown>

const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, fail: null as string | null }))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn(), unstable_cache: (load: () => unknown) => load }))
vi.mock('@/utils/supabase/service-role', () => ({
  createServiceRoleClient: () => ({
    from(table: string) {
      let rows = state.tables[table] ?? []
      const result = (data: unknown) => Promise.resolve(state.fail === table ? { data: null, error: { message: 'boom' } } : { data, error: null })
      const keep = (test: (row: Row) => boolean) => { rows = rows.filter(test); return query }
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => keep(row => row[column] === value),
        gte: (column: string, value: string) => keep(row => String(row[column]) >= value),
        lte: (column: string, value: string) => keep(row => String(row[column]) <= value),
        single: () => result(rows[0] ?? null),
        maybeSingle: () => result(rows[0] ?? null),
        then: (resolve: (value: unknown) => unknown) => result(rows).then(resolve),
      }
      return query
    },
  }),
}))

// With a Tuesday reset and 4 weeks, Dec 31 counts Dec 1 to Dec 28.
const TUESDAYS = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']
const WEDNESDAYS = ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23']
const THURSDAYS = ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24']

const expansion = (over: Row = {}) => ({
  id: 'exp-1', guild_id: 'guild-1', raid_start_date: null, raid_days_per_week: 2, first_raid_day: 3, second_raid_day: 4,
  third_raid_day: null, fourth_raid_day: null, fifth_raid_day: null, ...over,
})
const settings = { guild_id: 'guild-1', rolling_attendance_weeks: 4, raid_days_per_week: 2, first_raid_day: 3, second_raid_day: 4 }

function setUp(raids: string[], attended: string[], tables: Record<string, Row[]>) {
  state.tables = {
    guild_settings: [settings],
    raid_events: raids.map(date => ({ id: date, guild_id: 'guild-1', raid_date: date, raid_team_id: null, is_skipped: false })),
    attendance_records: attended.map(date => ({
      character_id: 'char-1', raid_event_id: date, signed_up: true, attended: true, no_call_no_show: false,
      was_late: false, was_benched: false, is_excused: false, points_override: null,
    })),
    ...tables,
  }
}
const summary = (expansionId: string | null = 'exp-1') => getAttendanceSummary({ guildId: 'guild-1', characterId: 'char-1', expansionId })

beforeEach(() => {
  state.fail = null
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T20:00:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
})

describe("the attendance Overview shows before it finishes loading", () => {
  it('leaves out raids from before the expansion starts', async () => {
    const raids = [...WEDNESDAYS, ...THURSDAYS]
    setUp(raids, raids.filter(date => date !== '2026-12-02'), { expansions: [expansion({ raid_start_date: '2026-12-03' })] })
    expect(await summary()).toEqual({ percentage: 100, attended: 7, total: 7 })
  })

  it("goes by the expansion's raid days, not the guild's old copy", async () => {
    setUp([...TUESDAYS, ...THURSDAYS], THURSDAYS, {
      expansions: [expansion({ first_raid_day: 2 })],
      guild_settings: [{ ...settings, first_raid_day: 2, second_raid_day: 1 }],
    })
    expect(await summary()).toEqual({ percentage: 50, attended: 4, total: 8 })
  })

  it("uses the guild's raid days when it has no expansion", async () => {
    const raids = [...TUESDAYS, ...WEDNESDAYS, ...THURSDAYS]
    setUp(raids, raids, { expansions: [expansion({ first_raid_day: 2, raid_start_date: '2026-12-20' })] })
    expect(await summary(null)).toEqual({ percentage: 100, attended: 8, total: 8 })
  })

  it.each([
    [2, { percentage: 100, attended: 8, total: 8 }],
    [null, { percentage: 67, attended: 8, total: 12 }],
  ])('gives two of three raids a week full credit when the weekly minimum is %s', async (minimum, expected) => {
    setUp([...TUESDAYS, ...WEDNESDAYS, ...THURSDAYS], [...TUESDAYS, ...WEDNESDAYS], {
      expansions: [expansion({ raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 })],
      guild_settings: [{ ...settings, weekly_attendance_minimum: minimum }],
    })
    expect(await summary()).toEqual(expected)
  })

  it('shows nothing yet when the expansion read fails, not a number from the wrong raids', async () => {
    setUp(WEDNESDAYS, WEDNESDAYS, { expansions: [expansion()] })
    state.fail = 'expansions'
    expect(await summary()).toBeNull()
  })
})
