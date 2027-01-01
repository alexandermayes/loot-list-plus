// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { importReserveAwards, isReserveAward, type ImportedReserveAward } from '../reserve-award-import'
import { makeFakeQueryDb, type Row } from './fake-query-db'
import { creatorMayManage } from '@/utils/reserve-access'
import { verifyPermission } from '@/utils/server-roles'
import { trackEvent } from '@/utils/analytics/server'

vi.mock('@/utils/reserve-access', () => ({ creatorMayManage: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyPermission: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))

const GUILD = 'g1'
const OTHER_GUILD = 'g2'
const RUN = '11111111-1111-4111-8111-111111111111'
const OTHER_RUN = '22222222-2222-4222-8222-222222222222'
const SUB = '33333333-3333-4333-8333-333333333333'
const OTHER_SUB = '44444444-4444-4444-8444-444444444444'
const USER = { id: 'user-1', email: 'officer@example.com' }

function fixture(overrides: Record<string, Row[]> = {}): Record<string, Row[]> {
  return {
    guilds: [{ id: GUILD, subscription_tier: 'pro' }],
    reserve_runs: [
      { id: RUN, guild_id: GUILD, status: 'locked', raid_tier_id: 'tier-mc', created_by: 'creator', created_at: '2026-12-01T00:00:00Z', locked_at: '2026-12-19T19:00:00Z' },
      { id: OTHER_RUN, guild_id: OTHER_GUILD, status: 'locked', raid_tier_id: 'tier-mc', created_by: 'creator', created_at: '2026-12-01T00:00:00Z', locked_at: null },
    ],
    reserve_submissions: [
      { id: SUB, reserve_run_id: RUN },
      { id: OTHER_SUB, reserve_run_id: OTHER_RUN },
    ],
    reserve_awards: [],
    reserve_audit_log: [],
    loot_items: [
      { id: 'li-band', wowhead_id: 17063, raid_tier_id: 'tier-mc', kind: 'item' },
      { id: 'li-head', wowhead_id: 19003, raid_tier_id: 'tier-mc', kind: 'item' },
      { id: 'li-need', wowhead_id: 17064, raid_tier_id: 'tier-mc', kind: 'need' },
      { id: 'li-bwl', wowhead_id: 19019, raid_tier_id: 'tier-bwl', kind: 'item' },
    ],
    ...overrides,
  }
}

function award(overrides: Partial<ImportedReserveAward> = {}): ImportedReserveAward {
  return {
    wowheadId: 17063,
    characterName: 'Jaina',
    awardedAt: '2026-12-19T21:03:11Z',
    reserveRunId: RUN,
    submissionId: SUB,
    ...overrides,
  }
}

describe('importReserveAwards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(creatorMayManage).mockResolvedValue(false)
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: true })
  })

  it('writes a reserve award with the run tier item, the submission, the importer and the award time, and an audit entry', async () => {
    const db = makeFakeQueryDb(fixture())
    const results = await importReserveAwards(db.client, GUILD, USER, [award()])
    expect(results).toEqual({ processed: 1, errors: 0, already_recorded: 0 })
    expect(db.tables.reserve_awards).toHaveLength(1)
    expect(db.tables.reserve_awards[0]).toMatchObject({
      reserve_run_id: RUN,
      loot_item_id: 'li-band',
      character_name: 'Jaina',
      submission_id: SUB,
      awarded_by: 'user-1',
      notes: null,
      awarded_at: '2026-12-19T21:03:11.000Z',
    })
    expect(db.tables.reserve_audit_log).toEqual([expect.objectContaining({
      reserve_run_id: RUN,
      actor_user_id: 'user-1',
      actor_label: 'officer@example.com',
      action: 'award_created',
      details: expect.objectContaining({ loot_item_id: 'li-band', character_name: 'Jaina', actor: 'officer', source: 'addon_import' }),
    })])
    expect(verifyPermission).toHaveBeenCalledWith(db.client, 'user-1', GUILD, 'manage_reserves')
    expect(trackEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'reserve_item_awarded' }))
  })

  it('never writes loot_history', async () => {
    const db = makeFakeQueryDb(fixture())
    await importReserveAwards(db.client, GUILD, USER, [award()])
    expect(db.calls.some(c => c.table === 'loot_history')).toBe(false)
  })

  it("counts a run of another guild, an unknown run and a malformed run id as errors and writes nothing", async () => {
    const db = makeFakeQueryDb(fixture())
    const results = await importReserveAwards(db.client, GUILD, USER, [
      award({ reserveRunId: OTHER_RUN, submissionId: OTHER_SUB }),
      award({ reserveRunId: '99999999-9999-4999-8999-999999999999' }),
      award({ reserveRunId: 'not-a-uuid' }),
    ])
    expect(results).toEqual({ processed: 0, errors: 3, already_recorded: 0 })
    expect(db.tables.reserve_awards).toHaveLength(0)
  })

  it('importing the same award twice records it once and counts the second as already recorded', async () => {
    const db = makeFakeQueryDb(fixture())
    expect(await importReserveAwards(db.client, GUILD, USER, [award()])).toEqual({ processed: 1, errors: 0, already_recorded: 0 })
    // The same award, its awardedAt written another way.
    expect(await importReserveAwards(db.client, GUILD, USER, [award({ awardedAt: '2026-12-19T21:03:11.000+00:00' })]))
      .toEqual({ processed: 1, errors: 0, already_recorded: 1 })
    expect(db.tables.reserve_awards).toHaveLength(1)
  })

  it('a second copy at another time, or to another raider, is a new award', async () => {
    const db = makeFakeQueryDb(fixture())
    const results = await importReserveAwards(db.client, GUILD, USER, [
      award(),
      award({ awardedAt: '2026-12-19T21:40:00Z' }),
      award({ characterName: 'Thrall', submissionId: undefined }),
    ])
    expect(results).toEqual({ processed: 3, errors: 0, already_recorded: 0 })
    expect(db.tables.reserve_awards).toHaveLength(3)
  })

  it('locks an open run once, as the run page does, then awards on it', async () => {
    const db = makeFakeQueryDb(fixture({
      reserve_runs: [{ id: RUN, guild_id: GUILD, status: 'open', raid_tier_id: 'tier-mc', created_by: 'user-1', created_at: '2026-12-01T00:00:00Z', locked_at: null }],
    }))
    vi.mocked(creatorMayManage).mockResolvedValue(true)
    const results = await importReserveAwards(db.client, GUILD, USER, [award(), award({ characterName: 'Thrall' })])
    expect(results).toEqual({ processed: 2, errors: 0, already_recorded: 0 })
    expect(db.tables.reserve_runs[0].status).toBe('locked')
    expect(db.tables.reserve_runs[0].locked_at).toEqual(expect.any(String))
    const lockAudits = db.tables.reserve_audit_log.filter(e => e.action === 'run_locked')
    expect(lockAudits).toEqual([expect.objectContaining({ details: { actor: 'creator', source: 'addon_import' } })])
    expect(db.calls.filter(c => c.table === 'reserve_runs' && c.kind === 'update')).toHaveLength(1)
    const lockCall = db.calls.find(c => c.table === 'reserve_runs' && c.kind === 'update')
    expect(lockCall?.filters).toContainEqual({ col: 'status', op: 'eq', val: 'open' })
    expect(trackEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'reserve_run_locked' }))
  })

  it('awards on a completed run without changing it', async () => {
    const db = makeFakeQueryDb(fixture({
      reserve_runs: [{ id: RUN, guild_id: GUILD, status: 'completed', raid_tier_id: 'tier-mc', created_by: 'creator', created_at: '2026-12-01T00:00:00Z', locked_at: null }],
    }))
    expect(await importReserveAwards(db.client, GUILD, USER, [award()])).toEqual({ processed: 1, errors: 0, already_recorded: 0 })
    expect(db.tables.reserve_runs[0].status).toBe('completed')
    expect(db.calls.some(c => c.table === 'reserve_runs' && c.kind === 'update')).toBe(false)
  })

  it('drops a submission id of another run or a malformed one, and keeps the award', async () => {
    const db = makeFakeQueryDb(fixture())
    await importReserveAwards(db.client, GUILD, USER, [
      award({ submissionId: OTHER_SUB }),
      award({ characterName: 'Thrall', submissionId: 'nope' }),
    ])
    expect(db.tables.reserve_awards.map(a => a.submission_id)).toEqual([null, null])
  })

  it('resolves a Horde quest head to the catalog item, and refuses items outside the run tier and need rows', async () => {
    const db = makeFakeQueryDb(fixture())
    const results = await importReserveAwards(db.client, GUILD, USER, [
      award({ wowheadId: 19002 }),
      award({ wowheadId: 19019, characterName: 'B' }),
      award({ wowheadId: 17064, characterName: 'C' }),
    ])
    expect(results).toEqual({ processed: 1, errors: 2, already_recorded: 0 })
    expect(db.tables.reserve_awards.map(a => a.loot_item_id)).toEqual(['li-head'])
  })

  it('counts every award as an error when the guild has no reserve access', async () => {
    const db = makeFakeQueryDb(fixture({ guilds: [{ id: GUILD, subscription_tier: 'free' }] }))
    expect(await importReserveAwards(db.client, GUILD, USER, [award(), award()])).toEqual({ processed: 0, errors: 2, already_recorded: 0 })
    expect(db.tables.reserve_awards).toHaveLength(0)
  })

  it('counts the award as an error when the importer does not manage the run', async () => {
    vi.mocked(verifyPermission).mockResolvedValue({ hasPermission: false })
    const db = makeFakeQueryDb(fixture())
    expect(await importReserveAwards(db.client, GUILD, USER, [award()])).toEqual({ processed: 0, errors: 1, already_recorded: 0 })
  })

  it('counts a bad awardedAt or a missing name as an error', async () => {
    const db = makeFakeQueryDb(fixture())
    expect(await importReserveAwards(db.client, GUILD, USER, [award({ awardedAt: 'yesterday' }), award({ characterName: '  ' })]))
      .toEqual({ processed: 0, errors: 2, already_recorded: 0 })
  })

  it('a failed insert is one error and the next award still goes in', async () => {
    const db = makeFakeQueryDb(fixture(), { insertError: { reserve_awards: { code: '23514', message: 'check violation' } } })
    expect(await importReserveAwards(db.client, GUILD, USER, [award(), award({ characterName: 'Thrall' })]))
      .toEqual({ processed: 1, errors: 1, already_recorded: 0 })
  })

  it('makes no read with no reserve awards', async () => {
    const db = makeFakeQueryDb(fixture())
    expect(await importReserveAwards(db.client, GUILD, USER, [])).toEqual({ processed: 0, errors: 0, already_recorded: 0 })
    expect(db.calls).toHaveLength(0)
  })
})

describe('isReserveAward', () => {
  it('is true only when reserveRunId is set', () => {
    expect(isReserveAward({ reserveRunId: RUN })).toBe(true)
    expect(isReserveAward({ reserveRunId: '' })).toBe(true)
    expect(isReserveAward({})).toBe(false)
    expect(isReserveAward({ reserveRunId: null })).toBe(false)
  })
})
