// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { GET } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { trackApiError } from '@/utils/analytics/server'
import { SCORED_SETTINGS, SETTINGS_ROW, WEDNESDAYS as SETTINGS_NIGHTS, markRows } from '@/lib/attendance/__tests__/scored-settings'

// Deliberately NOT mocked: '@/utils/feature-gate' and '../_helpers' must run
// for real against the fake client below, so these tests prove the route
// calls the real Premium gate rather than a reimplementation of it (UE3).
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))

const BOT_KEY = 'test-bot-key'

const GUILD = 'aaaaaaaa-0000-0000-0000-000000000001'
const DISCORD = 'discord-server-1'
const ACTIVE_CHAR = 'aaaaaaaa-0000-0000-0000-000000000005'
const UNKNOWN_DISCORD = 'unknown-server'

type Row = Record<string, unknown>

interface FailSpec {
  table: string
  select?: string
}

interface Filter {
  type: 'eq'
  col: string
  val: unknown
}

interface RecordedCall {
  table: string
  select: string
  filters: Filter[]
  orders: Array<{ col: string; ascending: boolean }>
  limit?: number
}

/**
 * Generic in-memory recording fake, mirroring
 * app/api/bot/priority/__tests__/route.test.ts, trimmed to what /score uses
 * (no `in` or `range`). Every from(table) call records its select string,
 * filters, orders and limit. options.fail is a list of { table, select? };
 * a matching call resolves { data: null, error }. Only the guild settings that
 * were asked for come back, as from the real database.
 */
function makeClient(tables: Record<string, Row[]>, options?: { fail?: FailSpec[] }) {
  const calls: RecordedCall[] = []

  function matchesFail(call: RecordedCall): boolean {
    if (!options?.fail) return false
    return options.fail.some(
      (f) => f.table === call.table && (f.select === undefined || f.select === call.select)
    )
  }

  function applyFilters(rows: Row[], filters: Filter[]): Row[] {
    return rows.filter((row) => filters.every((f) => row[f.col] === f.val))
  }

  function compareValues(a: unknown, b: unknown): number {
    if (a === b) return 0
    if (typeof a === 'number' && typeof b === 'number') return a - b
    return String(a) < String(b) ? -1 : 1
  }

  function applyOrders(rows: Row[], orders: RecordedCall['orders']): Row[] {
    const sorted = rows.slice()
    for (let i = orders.length - 1; i >= 0; i--) {
      const { col, ascending } = orders[i]
      sorted.sort((a, b) => (ascending ? compareValues(a[col], b[col]) : -compareValues(a[col], b[col])))
    }
    return sorted
  }

  function resolveRows(call: RecordedCall): Row[] {
    let rows = applyFilters(tables[call.table] ?? [], call.filters)
    rows = applyOrders(rows, call.orders)
    if (call.limit != null) rows = rows.slice(0, call.limit)
    if (call.table !== 'guild_settings') return rows
    const columns = call.select.split(',').map((column) => column.trim())
    return rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => columns.includes(column))))
  }

  function from(table: string) {
    const call: RecordedCall = { table, select: '', filters: [], orders: [] }
    calls.push(call)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder: any = {
      select(cols: string) {
        call.select = cols
        return builder
      },
      eq(col: string, val: unknown) {
        call.filters.push({ type: 'eq', col, val })
        return builder
      },
      order(col: string, opts?: { ascending?: boolean }) {
        call.orders.push({ col, ascending: opts?.ascending !== false })
        return builder
      },
      limit(n: number) {
        call.limit = n
        return builder
      },
      maybeSingle() {
        if (matchesFail(call)) return Promise.resolve({ data: null, error: { message: 'boom' } })
        const rows = resolveRows(call)
        return Promise.resolve({ data: rows[0] ?? null, error: null })
      },
      single() {
        if (matchesFail(call)) return Promise.resolve({ data: null, error: { message: 'boom' } })
        const rows = resolveRows(call)
        if (rows.length === 0) return Promise.resolve({ data: null, error: { message: 'not found' } })
        return Promise.resolve({ data: rows[0], error: null })
      },
      then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
        if (matchesFail(call)) {
          return Promise.resolve({ data: null, error: { message: 'boom' } }).then(resolve, reject)
        }
        const rows = resolveRows(call)
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
      },
    }
    return builder
  }

  return { client: { from }, calls }
}

function request(params: Record<string, string>, headers: Record<string, string> = { authorization: `Bot ${BOT_KEY}` }) {
  const url = new URL('http://localhost/api/bot/score')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return new Request(url, { headers }) as unknown as Parameters<typeof GET>[0]
}

/** A pro guild with one active raider, no team, and settings computeAttendance needs. */
function baseTables(overrides: Partial<Record<string, Row[]>> = {}): Record<string, Row[]> {
  return {
    guilds: [
      {
        id: GUILD,
        name: 'Test Guild',
        discord_server_id: DISCORD,
        is_active: true,
        created_at: '2020-01-01T00:00:00Z',
        active_expansion_id: 'aaaaaaaa-0000-0000-0000-000000000002',
        subscription_tier: 'pro',
      },
    ],
    character_guild_memberships: [
      {
        character_id: ACTIVE_CHAR,
        guild_id: GUILD,
        is_active: true,
        characters: { id: ACTIVE_CHAR, name: 'Active' },
      },
    ],
    raid_team_members: [],
    guild_settings: [
      {
        guild_id: GUILD,
        rolling_attendance_weeks: 4,
        max_attendance_bonus: 4,
        raid_days_per_week: 2,
        first_raid_day: 3,
        second_raid_day: 4,
        week_reset_day: 2,
      },
    ],
    raid_events: [],
    attendance_records: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubEnv('BOT_API_KEY', BOT_KEY)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('GET /api/bot/score: auth runs before any database call', () => {
  it('answers 503 when BOT_API_KEY is unset, without calling createServiceRoleClient', async () => {
    vi.unstubAllEnvs()
    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }, { authorization: `Bot ${BOT_KEY}` }))
    expect(res.status).toBe(503)
    expect(createServiceRoleClient).not.toHaveBeenCalled()
  })

  it('answers 401 for a missing header, a Bearer scheme, and a wrong token, without calling createServiceRoleClient', async () => {
    const missing = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }, {}))
    expect(missing.status).toBe(401)

    const bearer = await GET(
      request({ discord_guild_id: DISCORD, character_name: 'Active' }, { authorization: `Bearer ${BOT_KEY}` })
    )
    expect(bearer.status).toBe(401)

    const wrong = await GET(
      request({ discord_guild_id: DISCORD, character_name: 'Active' }, { authorization: 'Bot wrong-token' })
    )
    expect(wrong.status).toBe(401)

    expect(createServiceRoleClient).not.toHaveBeenCalled()
  })
})

describe('GET /api/bot/score: parameters and guild resolution', () => {
  it('a missing character_name gives 400', async () => {
    const { client } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD }))
    expect(res.status).toBe(400)
  })

  it('an unknown server gives 404 no_guild_linked with no subscription_tier read', async () => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: UNKNOWN_DISCORD, character_name: 'Active' }))
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('no_guild_linked')
    expect(calls.some((c) => c.select === 'subscription_tier')).toBe(false)
  })
})

describe('UE3: Premium required (discord_bot)', () => {
  const CONTRACT_BODY = {
    error: 'premium_required',
    guild_name: 'Test Guild',
    premium_url: 'https://www.getlootlist.com/premium',
  }

  it('a free guild answers 403 with the contract body, reading only guilds', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '')
    const tables = baseTables({ guilds: [{ ...baseTables().guilds[0], subscription_tier: 'free' }] })
    const { client, calls } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }))
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body).toEqual(CONTRACT_BODY)
    expect(calls.every((c) => c.table === 'guilds')).toBe(true)
    expect(calls.some((c) => c.table === 'character_guild_memberships')).toBe(false)
  })

  it('a null subscription_tier answers the same', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '')
    const tables = baseTables({ guilds: [{ ...baseTables().guilds[0], subscription_tier: null }] })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }))
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body).toEqual(CONTRACT_BODY)
  })

  it('answers 500 when the tier read fails, with no character_guild_memberships call recorded', async () => {
    const { client, calls } = makeClient(baseTables(), {
      fail: [{ table: 'guilds', select: 'subscription_tier' }],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body).toEqual({ error: 'Internal server error' })
    expect(vi.mocked(trackApiError)).toHaveBeenCalled()
    expect(calls.some((c) => c.table === 'character_guild_memberships')).toBe(false)
  })
})

describe('GET /api/bot/score: a Premium guild sees no change', () => {
  it('an unknown character answers 404 character_not_found', async () => {
    const { client } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Nobody' }))
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body).toEqual({ error: 'character_not_found', character_name: 'Nobody' })
  })

  it('an active raider with a guild_settings row answers 200 with the expected shape', async () => {
    const { client } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.character_name).toBe('Active')
    expect(body.guild_name).toBe('Test Guild')
    expect(body.team_name).toBeNull()
    expect(typeof body.attendance.score).toBe('number')
    expect(typeof body.attendance.max_score).toBe('number')
    expect(typeof body.attendance.score_percent).toBe('number')
    expect(typeof body.attendance.raids_attended).toBe('number')
    expect(typeof body.attendance.raids_in_window).toBe('number')
    expect(body.rolling_weeks).toBe(4)
  })
})

describe('GET /api/bot/score: counts the raids the Master Sheet counts', () => {
  const EXPANSION = 'aaaaaaaa-0000-0000-0000-000000000002'
  const TEAM = 'aaaaaaaa-0000-0000-0000-000000000009'
  // With a Tuesday reset and 4 weeks, Dec 31 counts Dec 1 to Dec 28.
  const TUESDAYS = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']
  const WEDNESDAYS = ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23']
  const THURSDAYS = ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24']

  const raid = (date: string) => ({ id: date, guild_id: GUILD, raid_date: date, is_bonus: false, is_skipped: false, raid_team_id: null })
  const attendedRaid = (date: string) => ({
    character_id: ACTIVE_CHAR, raid_event_id: date, signed_up: true, attended: true, no_call_no_show: false,
    was_late: false, was_benched: false, is_excused: false, points_override: null,
  })
  const expansion = (over: Row = {}) => ({
    id: EXPANSION, raid_start_date: null, raid_days_per_week: 2, first_raid_day: 3, second_raid_day: 4,
    third_raid_day: null, fourth_raid_day: null, fifth_raid_day: null, ...over,
  })

  async function score(tables: Partial<Record<string, Row[]>>, options?: { fail?: FailSpec[] }) {
    const { client } = makeClient(baseTables(tables), options)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
    const res = await GET(request({ discord_guild_id: DISCORD, character_name: 'Active' }))
    return { status: res.status, body: await res.json() }
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T20:00:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('leaves out raids from before the expansion starts', async () => {
    const raids = [...WEDNESDAYS, ...THURSDAYS]
    const { body } = await score({
      expansions: [expansion({ raid_start_date: '2026-12-03' })],
      guild_settings: [{ ...baseTables().guild_settings[0], attendance_type: 'breakpoint' }],
      raid_events: raids.map(raid),
      attendance_records: raids.filter(date => date !== '2026-12-02').map(attendedRaid),
    })
    expect(body.attendance).toEqual({ score: 4, max_score: 4, score_percent: 100, raids_attended: 7, raids_in_window: 7 })
  })

  it("goes by the expansion's raid days, not the guild's old copy", async () => {
    const raids = [...TUESDAYS, ...THURSDAYS]
    const { body } = await score({
      expansions: [expansion({ first_raid_day: 2, second_raid_day: 4 })],
      guild_settings: [{ ...baseTables().guild_settings[0], first_raid_day: 2, second_raid_day: 1 }],
      raid_events: raids.map(raid),
      attendance_records: THURSDAYS.map(attendedRaid),
    })
    expect(body.attendance).toMatchObject({ raids_attended: 4, raids_in_window: 8 })
  })

  it("still lets a team's own raid days win", async () => {
    const raids = [...WEDNESDAYS, ...THURSDAYS]
    const { body } = await score({
      expansions: [expansion()],
      raid_team_members: [{
        raid_team_id: TEAM, character_id: ACTIVE_CHAR, guild_id: GUILD,
        raid_teams: { id: TEAM, name: 'Thursdays', raid_days_override: { raid_days_per_week: 1, first_raid_day: 4 }, rolling_weeks_override: null },
      }],
      raid_events: raids.map(raid),
      attendance_records: THURSDAYS.map(attendedRaid),
    })
    expect(body.attendance).toMatchObject({ raids_attended: 4, raids_in_window: 4 })
  })

  // They missed the raid on the night they joined: 9 PM on Thursday the 10th in the guild's zone, the 11th in UTC.
  describe('for a raider who joined partway through', () => {
    const raids = [...WEDNESDAYS, ...THURSDAYS].sort()
    const joinedScore = (new_member_mode: string, made: string[]) => score({
      expansions: [expansion({ timezone: 'America/New_York' })],
      character_guild_memberships: [{ ...baseTables().character_guild_memberships[0], joined_at: '2026-12-11T02:00:00+00:00' }],
      guild_settings: [{ ...baseTables().guild_settings[0], attendance_type: 'linear', use_signups: false, new_member_mode }],
      raid_events: raids.map(raid),
      attendance_records: made.map(attendedRaid),
    })

    it.each([
      ['fair', 5],
      ['minimum_gate', 5],
      ['raw', 8],
    ])('counts the raids since the day they joined, unless every raid counts (%s)', async (mode, raids_in_window) => {
      const { body } = await joinedScore(mode, raids.filter(date => date > '2026-12-10'))
      expect(body.attendance).toMatchObject({ raids_attended: 4, raids_in_window })
    })

    it('counts from the first raid they are marked on, when that is before they joined', async () => {
      const { body } = await joinedScore('fair', ['2026-12-03', ...raids.filter(date => date > '2026-12-10')])
      expect(body.attendance).toMatchObject({ raids_attended: 5, raids_in_window: 7 })
    })
  })

  describe('for a raider on two teams', () => {
    const LATE = 'aaaaaaaa-0000-0000-0000-000000000010'
    const onTeam = (id: string, name: string, sort_order: number, day: number, over: Row = {}) => ({
      raid_team_id: id, character_id: ACTIVE_CHAR, guild_id: GUILD,
      raid_teams: { id, name, sort_order, raid_days_override: { raid_days_per_week: 1, first_raid_day: day }, rolling_weeks_override: null, ...over },
    })
    const raids = [...WEDNESDAYS.map(date => ({ ...raid(date), raid_team_id: TEAM })), ...THURSDAYS.map(date => ({ ...raid(date), raid_team_id: LATE }))]
    // Rows come back in any order. The guild lists Midweek first.
    const both = [onTeam(LATE, 'Late', 1, 4), onTeam(TEAM, 'Midweek', 0, 3)]
    const linear = [{ ...baseTables().guild_settings[0], attendance_type: 'linear', use_signups: false }]

    it('gives full credit for one raid a week with either team, and names the first team on a tie', async () => {
      const { body } = await score({
        expansions: [expansion()], guild_settings: linear, raid_team_members: both, raid_events: raids,
        attendance_records: [WEDNESDAYS[0], THURSDAYS[1], WEDNESDAYS[2], THURSDAYS[3]].map(attendedRaid),
      })
      expect(body.team_name).toBe('Midweek')
      expect(body.attendance).toMatchObject({ score_percent: 100, raids_attended: 4, raids_in_window: 4 })
    })

    it('goes by the team they do better with, and its number of weeks', async () => {
      const { body } = await score({
        expansions: [expansion()], guild_settings: linear, raid_events: raids,
        raid_team_members: [onTeam(LATE, 'Late', 1, 4, { rolling_weeks_override: 2 }), both[1]],
        attendance_records: THURSDAYS.slice(2).map(attendedRaid),
      })
      expect(body).toMatchObject({ team_name: 'Late', rolling_weeks: 2 })
      expect(body.attendance).toMatchObject({ score_percent: 100, raids_attended: 2, raids_in_window: 2 })
    })

    it("counts both teams' raids over the guild's weeks when the guild scores them together", async () => {
      const { body } = await score({
        expansions: [expansion()], guild_settings: [{ ...linear[0], combined_team_attendance: true }], raid_events: raids,
        // Late's own two weeks would hide what they missed with it before.
        raid_team_members: [onTeam(LATE, 'Late', 1, 4, { rolling_weeks_override: 2 }), both[1]],
        attendance_records: [...WEDNESDAYS, ...THURSDAYS.slice(2)].map(attendedRaid),
      })
      expect(body).toMatchObject({ team_name: null, rolling_weeks: 4 })
      expect(body.attendance).toMatchObject({ score_percent: 75, raids_attended: 6, raids_in_window: 8 })
    })

    it("starts a new week on the guild's date, not the server's", async () => {
      // 22:00 on Monday in New York, already the Tuesday reset on a server set to UTC.
      vi.setSystemTime(new Date('2026-12-29T03:00:00Z'))
      const { body } = await score({
        expansions: [expansion({ timezone: 'America/New_York' })], guild_settings: linear, raid_team_members: both, raid_events: raids,
        attendance_records: WEDNESDAYS.slice(0, 3).map(attendedRaid),
      })
      expect(body.attendance).toMatchObject({ score_percent: 100, raids_attended: 3, raids_in_window: 3 })
    })
  })

  it("answers 500 when the raider's teams cannot be read, not a score for a raider on no team", async () => {
    const { status } = await score({ expansions: [expansion()] }, { fail: [{ table: 'raid_team_members' }] })
    expect(status).toBe(500)
  })

  it('counts any team\'s raids for a raider on no team, one a night', async () => {
    const red = WEDNESDAYS.map(date => ({ ...raid(date), raid_team_id: TEAM }))
    const blue = WEDNESDAYS.map(date => ({ ...raid(date), id: `blue-${date}`, raid_team_id: 'aaaaaaaa-0000-0000-0000-000000000010' }))
    const { body } = await score({
      expansions: [expansion()],
      raid_events: [...red, ...blue],
      attendance_records: [attendedRaid(WEDNESDAYS[0]), attendedRaid(WEDNESDAYS[1]), attendedRaid(`blue-${WEDNESDAYS[2]}`)],
    })
    expect(body.team_name).toBeNull()
    expect(body.attendance).toMatchObject({ raids_attended: 3, raids_in_window: 4 })
  })

  it.each([
    [2, { score: 4, score_percent: 100, raids_attended: 8, raids_in_window: 8 }],
    [null, { score: 2.67, score_percent: 67, raids_attended: 8, raids_in_window: 12 }],
  ])('gives two of three raids a week full credit when the weekly minimum is %s', async (minimum, expected) => {
    const { body } = await score({
      expansions: [expansion({ raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 })],
      guild_settings: [{ ...baseTables().guild_settings[0], attendance_type: 'linear', use_signups: false, weekly_attendance_minimum: minimum }],
      raid_events: [...TUESDAYS, ...WEDNESDAYS, ...THURSDAYS].map(raid),
      attendance_records: [...TUESDAYS, ...WEDNESDAYS].map(attendedRaid),
    })
    expect(body.attendance).toMatchObject(expected)
  })

  it.each(SCORED_SETTINGS)('scores by the guild\'s own $setting', async ({ over, marks, score: points }) => {
    const { body } = await score({
      expansions: [expansion({ raid_days_per_week: 1, second_raid_day: null })],
      guild_settings: [{ guild_id: GUILD, ...SETTINGS_ROW, ...over }],
      raid_events: SETTINGS_NIGHTS.map(raid),
      attendance_records: markRows(ACTIVE_CHAR, marks),
    })
    expect(body.attendance.score).toBe(points)
  })

  it("pays a full week for the team's raid days, not for a bonus raid the raider missed", async () => {
    const onTeam = (date: string, is_bonus = false) => ({ ...raid(date), raid_team_id: TEAM, is_bonus })
    const { body } = await score({
      expansions: [expansion({ raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 })],
      guild_settings: [{ ...baseTables().guild_settings[0], attendance_type: 'points-per-raid', max_attendance_bonus: 12, weekly_attendance_minimum: 2 }],
      raid_team_members: [{
        raid_team_id: TEAM, character_id: ACTIVE_CHAR, guild_id: GUILD,
        raid_teams: { id: TEAM, name: 'Midweek', raid_days_override: { raid_days_per_week: 2, first_raid_day: 2, second_raid_day: 3 }, rolling_weeks_override: null },
      }],
      raid_events: [...TUESDAYS, ...WEDNESDAYS].map(date => onTeam(date)).concat(THURSDAYS.map(date => onTeam(date, true))),
      attendance_records: [...TUESDAYS, ...WEDNESDAYS].map(date => ({ ...attendedRaid(date), signed_up: true })),
    })
    expect(body.attendance).toMatchObject({ score: 8, raids_attended: 8, raids_in_window: 8 })
  })

  it.each([
    ['no team raids more than two days', [{ raid_days_per_week: 2 }, { raid_days_per_week: 1 }], 8],
    ["a team follows the guild's three raid days", [{ raid_days_per_week: 2 }, null], 12],
    ['the guild has no teams', [], 12],
  ])('pays a raider on no team for two of three raids a week, when %s', async (_name, overrides, points) => {
    const teamRaid = (date: string, raid_team_id: string) => ({ ...raid(date), raid_team_id })
    const { body } = await score({
      expansions: [expansion({ raid_days_per_week: 3, first_raid_day: 2, second_raid_day: 3, third_raid_day: 4 })],
      guild_settings: [{ ...baseTables().guild_settings[0], attendance_type: 'points-per-raid', max_attendance_bonus: 12, weekly_attendance_minimum: 2 }],
      raid_teams: [...overrides.map(raid_days_override => ({ guild_id: GUILD, raid_days_override })), { guild_id: 'other', raid_days_override: { raid_days_per_week: 5 } }],
      raid_events: [...[...TUESDAYS, ...WEDNESDAYS].map(date => teamRaid(date, TEAM)), ...THURSDAYS.map(date => teamRaid(date, 'blue'))],
      attendance_records: [...TUESDAYS, ...WEDNESDAYS].map(attendedRaid),
    })
    expect(body.attendance.score).toBe(points)
  })

  it('answers 500 when the raid teams cannot be read, not a score paid for every raid', async () => {
    const { status, body } = await score({ expansions: [expansion()] }, { fail: [{ table: 'raid_teams' }] })
    expect(status).toBe(500)
    expect(body).toEqual({ error: 'Internal server error' })
  })

  it("uses the guild's raid days when it has no expansion", async () => {
    const raids = [...TUESDAYS, ...WEDNESDAYS, ...THURSDAYS]
    const { body } = await score({
      guilds: [{ ...baseTables().guilds[0], active_expansion_id: null }],
      expansions: [expansion({ first_raid_day: 2, raid_start_date: '2026-12-20' })],
      raid_events: raids.map(raid),
      attendance_records: raids.map(attendedRaid),
    })
    expect(body.attendance).toMatchObject({ raids_attended: 8, raids_in_window: 8 })
  })

  it('answers 500 when the expansion read fails, not a score from the wrong raids', async () => {
    const { status, body } = await score({ expansions: [expansion()] }, { fail: [{ table: 'expansions' }] })
    expect(status).toBe(500)
    expect(body).toEqual({ error: 'Internal server error' })
  })
})
