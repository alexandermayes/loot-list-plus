// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addWeeks } from '@/domain/scoring'
import { makeFakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getUserGuildRole, verifyPermission } from '@/utils/server-roles'
import { logAudit } from '@/utils/audit/log'
import { DELETE, GET, POST } from '../route'

vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({
  getUserGuildRole: vi.fn(), verifyPermission: vi.fn(), verifyOfficerPermissions: vi.fn(), verifyGuildMasterPermissions: vi.fn(),
}))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackApiError: vi.fn() }))

// One raid a week on Tuesdays, for the ten weeks before this one. Today is a
// Friday, and three weeks in a row bank one.
const THIS_WEEK = '2026-12-29'
const WEEKS = Array.from({ length: 10 }, (_, i) => addWeeks(THIS_WEEK, i - 10))
const raider = (id: string, name: string, over: Row = {}): Row =>
  ({ id: `m-${id}`, guild_id: 'g1', is_active: true, character: { id, name, class: { color_hex: '#3FC7EB' } }, ...over })
const came = (id: string, weeks: string[], over: Row = {}): Row[] => weeks.map(week => ({
  id: `${id}-${week}`, character_id: id, raid_event_id: `raid-${week}`, signed_up: true, attended: true,
  no_call_no_show: false, was_late: false, was_benched: false, is_excused: false, ...over,
}))
const off = (id: string, week: string, given = week): Row =>
  ({ id: `off-${id}-${week}`, guild_id: 'g1', character_id: id, week_start: week, created_at: `${given}T20:00:00Z` })

function setup({ settings = {}, tables = {}, failOn, insertError }: {
  settings?: Row; tables?: Record<string, Row[]>; failOn?: string[]; insertError?: Record<string, { code?: string; message: string }>
} = {}) {
  const db = makeFakeQueryDb({
    guild_settings: [{
      guild_id: 'g1', rolling_attendance_weeks: 4, week_reset_day: 2, weekly_attendance_minimum: null, combined_team_attendance: false,
      vacation_weeks_enabled: true, vacation_weeks_required: 3, vacation_weeks_max_banked: 1, raid_days_per_week: 1, first_raid_day: 2, ...settings,
    }],
    guilds: [{ id: 'g1', active_expansion_id: 'exp-1' }],
    expansions: [{ id: 'exp-1', raid_start_date: WEEKS[0], timezone: 'America/New_York', raid_days_per_week: 1, first_raid_day: 2 }],
    raid_teams: [],
    raid_team_members: [],
    character_guild_memberships: [raider('zev', 'Zevvi'), raider('ald', 'Aldra')],
    raid_events: WEEKS.map(week => ({ id: `raid-${week}`, guild_id: 'g1', raid_date: week, is_skipped: false, is_bonus: false, raid_team_id: null })),
    // Zevvi made every raid but the last one. Aldra made the last two.
    attendance_records: [...came('zev', WEEKS.slice(0, 9)), ...came('ald', WEEKS.slice(8))],
    vacation_weeks: [],
    ...tables,
  }, { failOn, insertError })
  vi.mocked(createServiceRoleClient).mockReturnValue(db.client as never)
  return db
}

const URL_ = 'http://localhost/api/attendance/vacations'
const get = (query = '?guild_id=g1') => GET(new NextRequest(URL_ + query), {})
const send = (handler: typeof POST, method: string, body: unknown) => handler(new NextRequest(URL_, { method, body: JSON.stringify(body) }), {})
const use = (week_start: unknown, character_id: unknown = 'zev') => send(POST, 'POST', { guild_id: 'g1', character_id, week_start })
const takeBack = (id: unknown) => send(DELETE, 'DELETE', { guild_id: 'g1', id })
const bank = async () => {
  const { raiders } = await (await get()).json()
  return Object.fromEntries(raiders.map(({ character_id, banked, streak }: Row) => [character_id, [banked, streak]]))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T20:00:00Z') })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
  vi.mocked(getUserGuildRole).mockResolvedValue({ role: 'Member', position: 10 })
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true } as never)
})
afterEach(() => { vi.useRealTimers() })

describe('GET /api/attendance/vacations', () => {
  it('shows a member what every raider has banked, by name', async () => {
    setup({ tables: { vacation_weeks: [off('zev', '2027-01-12', '2026-12-30')] } })
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      rules: { weeksRequired: 3, maxBanked: 1 },
      this_week: THIS_WEEK,
      raiders: [
        // Only the two missed weeks that still count toward the score, newest first.
        { character_id: 'ald', name: 'Aldra', class_color: '#3FC7EB', banked: 0, streak: 2, taken: [], missed: [WEEKS[7], WEEKS[6]] },
        {
          character_id: 'zev', name: 'Zevvi', class_color: '#3FC7EB', banked: 0, streak: 0,
          taken: [{ id: 'off-zev-2027-01-12', week_start: '2027-01-12' }], missed: [WEEKS[9]],
        },
      ],
    })
  })

  it('leaves out a raid night nobody was marked on', async () => {
    const empty = WEEKS[4]
    setup({ tables: { attendance_records: came('ald', WEEKS.filter(week => week !== empty)) } })
    // Nine weeks made, and the empty one between them costs Aldra nothing.
    expect(await bank()).toEqual({ ald: [1, 0], zev: [0, 0] })
  })

  it("goes by a raider's own team", async () => {
    setup({
      tables: {
        raid_teams: [
          { id: 'red', guild_id: 'g1', raid_days_override: { raid_days_per_week: 1, first_raid_day: 2 }, rolling_weeks_override: null, sort_order: 0 },
          { id: 'blue', guild_id: 'g1', raid_days_override: { raid_days_per_week: 1, first_raid_day: 4 }, rolling_weeks_override: null, sort_order: 1 },
        ],
        raid_team_members: [{ id: 't1', guild_id: 'g1', character_id: 'ald', raid_team_id: 'red' }, { id: 't2', guild_id: 'g1', character_id: 'zev', raid_team_id: 'blue' }],
        raid_events: WEEKS.slice(8).map(week => ({ id: `raid-${week}`, guild_id: 'g1', raid_date: week, is_skipped: false, is_bonus: false, raid_team_id: 'red' })),
        attendance_records: came('ald', WEEKS.slice(8)),
      },
    })
    // Blue held no raids, so Zevvi missed none.
    const { raiders } = await (await get()).json()
    expect(raiders.map((r: Row) => [r.name, r.streak, r.missed])).toEqual([['Aldra', 2, []], ['Zevvi', 0, []]])
  })

  it('refuses someone who is not in the guild, and someone signed out', async () => {
    const db = setup()
    vi.mocked(getUserGuildRole).mockResolvedValue(null)
    expect((await get()).status).toBe(403)
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: null, error: null } as never)
    expect((await get()).status).toBe(401)
    expect(db.calls).toHaveLength(0)
  })

  it.each([
    'guild_settings', 'guilds', 'expansions', 'raid_teams', 'raid_team_members', 'character_guild_memberships', 'raid_events', 'attendance_records', 'vacation_weeks',
  ])('answers 500, not an empty bank, when %s cannot be read', async table => {
    setup({ failOn: [table] })
    expect((await get()).status).toBe(500)
  })

  it('answers 409 in a guild that has them off, and 400 without a guild', async () => {
    setup({ settings: { vacation_weeks_enabled: false } })
    expect((await get()).status).toBe(409)
    expect((await get('')).status).toBe(400)
  })
})

describe('POST /api/attendance/vacations', () => {
  it.each([
    ['a week they missed a raid in', WEEKS[9]],
    ['this week', THIS_WEEK],
    ['the last week it offers', addWeeks(THIS_WEEK, 12)],
  ])('uses a banked week for %s', async (_name, week) => {
    const db = setup()
    expect(await bank()).toMatchObject({ zev: [1, 0] })
    const res = await use(week)
    expect(res.status).toBe(201)
    expect(db.tables.vacation_weeks).toEqual([expect.objectContaining({ guild_id: 'g1', character_id: 'zev', week_start: week, created_by: 'user-1' })])
    expect(vi.mocked(logAudit).mock.calls[0][0]).toMatchObject({
      guildId: 'g1', tableName: 'vacation_weeks', action: 'INSERT', userId: 'user-1', newData: { character_id: 'zev', week_start: week },
    })
  })

  it.each([
    ['a raider with none banked', THIS_WEEK, 'ald', 409, 'Aldra has no vacation week banked.'],
    ['a week they made', WEEKS[8], 'zev', 400, 'Choose a week Zevvi missed a raid in, this week, or one in the next 12 weeks.'],
    ['a week too old to count', WEEKS[0], 'ald', 400, 'Choose a week Aldra missed a raid in, this week, or one in the next 12 weeks.'],
    ['a week too far ahead', addWeeks(THIS_WEEK, 13), 'zev', 400, 'Choose a week Zevvi missed a raid in, this week, or one in the next 12 weeks.'],
    ['a day that starts no week', '2026-12-30', 'zev', 400, 'Choose a week Zevvi missed a raid in, this week, or one in the next 12 weeks.'],
    ["someone who isn't in the guild", THIS_WEEK, 'stranger', 404, 'That raider is not in this guild.'],
    ['no week', undefined, 'zev', 400, 'character_id and week_start are required'],
  ])('refuses %s, and saves nothing', async (_name, week, character, status, error) => {
    const db = setup()
    const res = await use(week, character)
    expect([res.status, (await res.json()).error]).toEqual([status, error])
    expect(db.tables.vacation_weeks).toEqual([])
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('refuses a week they already have, also when two officers save it at once', async () => {
    setup({ tables: { vacation_weeks: [off('zev', THIS_WEEK)] } })
    expect((await use(THIS_WEEK)).status).toBe(409)
    setup({ insertError: { vacation_weeks: { code: '23505', message: 'duplicate key' } } })
    const res = await use(THIS_WEEK)
    expect([res.status, (await res.json()).error]).toEqual([409, 'Zevvi already has that week off.'])
  })

  it('answers 500 and logs nothing when the save fails', async () => {
    setup({ insertError: { vacation_weeks: { message: 'down' } } })
    expect((await use(THIS_WEEK)).status).toBe(500)
    expect(logAudit).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/attendance/vacations', () => {
  it('takes a week back, which puts it in the bank again', async () => {
    const db = setup({ tables: { vacation_weeks: [off('zev', THIS_WEEK, '2026-12-30')] } })
    expect(await bank()).toMatchObject({ zev: [0, 0] })
    expect((await takeBack(`off-zev-${THIS_WEEK}`)).status).toBe(200)
    expect(db.tables.vacation_weeks).toEqual([])
    expect(await bank()).toMatchObject({ zev: [1, 0] })
    expect(vi.mocked(logAudit).mock.calls[0][0]).toMatchObject({ action: 'DELETE', oldData: { character_id: 'zev', week_start: THIS_WEEK } })
  })

  it("leaves another guild's week alone, and logs nothing for one already gone", async () => {
    const db = setup({ tables: { vacation_weeks: [{ ...off('zev', THIS_WEEK), guild_id: 'g2' }] } })
    expect((await takeBack(`off-zev-${THIS_WEEK}`)).status).toBe(200)
    expect(db.tables.vacation_weeks).toHaveLength(1)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('answers 500 when the delete fails, and 400 without an id', async () => {
    setup({ failOn: ['vacation_weeks'] })
    expect((await takeBack('x')).status).toBe(500)
    expect((await takeBack(undefined)).status).toBe(400)
  })
})

describe('giving and taking back', () => {
  it('need the Manage attendance permission, and read and write nothing without it', async () => {
    const db = setup({ tables: { vacation_weeks: [off('zev', THIS_WEEK)] } })
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false } as never)
    expect([(await use(THIS_WEEK)).status, (await takeBack(`off-zev-${THIS_WEEK}`)).status]).toEqual([403, 403])
    expect(vi.mocked(verifyPermission).mock.calls.map(call => call.slice(1))).toEqual(Array(2).fill(['user-1', 'g1', 'manage_attendance']))
    expect(db.calls).toHaveLength(0)
    expect(db.tables.vacation_weeks).toHaveLength(1)
  })
})
