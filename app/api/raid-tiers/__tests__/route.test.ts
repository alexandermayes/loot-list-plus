// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET, PATCH } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { verifyPermission } from '@/utils/server-roles'
import { logAudit } from '@/utils/audit/log'
import { NEED_DEFINITIONS } from '@/domain/loot/needs'
import {
  DISCOVERY_FOREVER_ONLY_REASON,
  DISCOVERY_ITEMS_RANKED_REASON,
  ITEM_LIST_NOTE,
  noItemsToRankReason,
} from '@/domain/loot/list-mode'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({
  verifyPermission: vi.fn(),
  verifyOfficerPermissions: vi.fn(),
  verifyGuildMasterPermissions: vi.fn(),
}))
vi.mock('@/utils/audit/log', () => ({ logAudit: vi.fn() }))

// ─── Fixture ids (synthetic UUIDs) ──────────────────────────

const GUILD_A = 'aaaaaaaa-0000-0000-0000-000000000001'
const GUILD_B = 'aaaaaaaa-0000-0000-0000-000000000002'
const X_FOREVER = 'bbbbbbbb-0000-0000-0000-000000000001'
const X_CLASSIC = 'bbbbbbbb-0000-0000-0000-000000000002'
const X_OTHER_GUILD = 'bbbbbbbb-0000-0000-0000-000000000003'
const T1 = 'cccccccc-0000-0000-0000-000000000001' // Forever, known, no need rows
const T_DISC = 'cccccccc-0000-0000-0000-000000000002' // Forever, discovery, holds need rows
const T_CLASSIC = 'cccccccc-0000-0000-0000-000000000003'
const T_FOREIGN = 'cccccccc-0000-0000-0000-000000000004'
const T_UNKNOWN = 'cccccccc-0000-0000-0000-000000000099'
const T_FOREVER_KNOWN_WITH_NEEDS = 'cccccccc-0000-0000-0000-000000000005'
const OFFICER_USER_ID = 'eeeeeeee-0000-0000-0000-000000000001'

// ─── Recording fake client ──────────────────────────────────

type Op = 'select' | 'insert' | 'update' | 'delete' | 'upsert'
type Filter = ['eq' | 'in' | 'is', string, unknown]
interface Call {
  table: string
  op: Op
  filters: Filter[]
  selectCols?: string
  payload?: unknown
  head?: boolean
}

interface TierRow {
  id: string
  expansion_id: string
  name: string
  phase: number
  list_mode: string
  is_guild_active: boolean
  master_sheet_visible: boolean
}
interface ExpansionRow { id: string; guild_id: string | null; name: string; current_phase?: number; phase_groups?: number[][] }
interface NeedRowState { id: string; raid_tier_id: string; need_key: string; kind: 'need' }

interface RpcError { message: string; code?: string; details?: string }

interface Fixture {
  tiers: TierRow[]
  expansions: ExpansionRow[]
  needRows: NeedRowState[]
  rankedItemCount: number // live rankings of real items on the requested tier
  rpcError?: RpcError
  // Blanket error for every call to `${table}:${op}`.
  errors?: Partial<Record<string, string>>
  // Per-call errors for `${table}:${op}`: the nth call fails when the nth entry is a message.
  errorSequence?: Partial<Record<string, Array<string | null>>>
}

function tier(id: string, expansionId: string, listMode: string): TierRow {
  return { id, expansion_id: expansionId, name: `Raid ${id.slice(-1)}`, phase: 1, list_mode: listMode, is_guild_active: true, master_sheet_visible: true }
}

function needRowsFor(tierId: string, idPrefix: string): NeedRowState[] {
  return NEED_DEFINITIONS.map((definition, i) => ({
    id: `${idPrefix}-${i}`,
    raid_tier_id: tierId,
    need_key: definition.key,
    kind: 'need' as const,
  }))
}

function baseFixture(): Fixture {
  return {
    tiers: [
      tier(T1, X_FOREVER, 'known'),
      tier(T_DISC, X_FOREVER, 'discovery'),
      tier(T_CLASSIC, X_CLASSIC, 'known'),
      tier(T_FOREIGN, X_OTHER_GUILD, 'known'),
      tier(T_FOREVER_KNOWN_WITH_NEEDS, X_FOREVER, 'known'),
    ],
    expansions: [
      { id: X_FOREVER, guild_id: GUILD_A, name: 'Forever', current_phase: 2 },
      { id: X_CLASSIC, guild_id: GUILD_A, name: 'Classic', current_phase: 2 },
      { id: X_OTHER_GUILD, guild_id: GUILD_B, name: 'Forever', current_phase: 2 },
    ],
    needRows: [
      ...needRowsFor(T_DISC, 'need-disc'),
      ...needRowsFor(T_FOREVER_KNOWN_WITH_NEEDS, 'need-known'),
    ],
    rankedItemCount: 0,
  }
}

/**
 * The fake mirrors the database rules the route relies on: a need row is
 * refused in a tier that is not Discovery (enforce_loot_item_need_rules), and
 * updates apply to the stateful tier rows so a later read sees them.
 */
function makeClient(fixture: Fixture, calls: Call[]) {
  const tiers = fixture.tiers.map(t => ({ ...t }))
  const needRows = fixture.needRows.map(r => ({ ...r }))
  const seen: Record<string, number> = {}

  const filterValue = (call: Call, kind: Filter[0], col: string) =>
    call.filters.find(f => f[0] === kind && f[1] === col)?.[2]

  function configuredError(call: Call): string | null {
    const key = `${call.table}:${call.op}`
    const index = seen[key] ?? 0
    seen[key] = index + 1
    const sequenced = fixture.errorSequence?.[key]?.[index]
    if (sequenced) return sequenced
    return fixture.errors?.[key] ?? null
  }

  function resolveQuery(call: Call, single: boolean): { data: unknown; error: { message: string } | null; count?: number | null } {
    const message = configuredError(call)
    if (message) return { data: null, error: { message }, count: null }

    if (call.table === 'raid_tiers' && call.op === 'select') {
      const idVal = filterValue(call, 'eq', 'id')
      const expVal = filterValue(call, 'eq', 'expansion_id')
      const rows = tiers.filter(t => (idVal === undefined || t.id === idVal) && (expVal === undefined || t.expansion_id === expVal))
      const copies = rows.map(r => ({ ...r }))
      return { data: single ? (copies[0] ?? null) : copies, error: null }
    }

    if (call.table === 'expansions' && call.op === 'select') {
      const matched = fixture.expansions.find(e => e.id === filterValue(call, 'eq', 'id'))
      return { data: matched ?? null, error: null }
    }

    if (call.table === 'raid_tiers' && call.op === 'update') {
      const idVal = filterValue(call, 'eq', 'id')
      const modeVal = filterValue(call, 'eq', 'list_mode')
      const matched = tiers.filter(t => t.id === idVal && (modeVal === undefined || t.list_mode === modeVal))
      for (const row of matched) Object.assign(row, call.payload)
      return { data: matched.map(r => ({ ...r })), error: null }
    }

    if (call.table === 'loot_items' && call.op === 'select') {
      const tierFilter = filterValue(call, 'eq', 'raid_tier_id')
      const tierIn = filterValue(call, 'in', 'raid_tier_id') as string[] | undefined
      const rows = needRows.filter(
        r => (tierFilter === undefined || r.raid_tier_id === tierFilter) && (tierIn === undefined || tierIn.includes(r.raid_tier_id))
      )
      return { data: rows.map(r => ({ ...r })), error: null }
    }

    if (call.table === 'loot_items' && call.op === 'insert') {
      const rows = call.payload as Array<{ raid_tier_id: string; need_key: string }>
      for (const row of rows) {
        const owner = tiers.find(t => t.id === row.raid_tier_id)
        if (!owner || owner.list_mode !== 'discovery') {
          return { data: null, error: { message: 'need rows are only allowed in a Discovery tier' } }
        }
      }
      needRows.push(...rows.map((r, i) => ({ id: `new-${needRows.length + i}`, raid_tier_id: r.raid_tier_id, need_key: r.need_key, kind: 'need' as const })))
      return { data: null, error: null }
    }

    if (call.table === 'loot_submission_items' && call.op === 'select') {
      return { data: null, error: null, count: fixture.rankedItemCount }
    }

    return { data: null, error: null }
  }

  const rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = []
  const client = {
    async rpc(name: string, args: Record<string, unknown>) {
      rpcCalls.push({ name, args })
      if (fixture.rpcError) return { data: null, error: fixture.rpcError }
      const ids = args.p_tier_ids as string[]
      for (const row of tiers) if (ids.includes(row.id)) row.list_mode = 'known'
      return { data: { tier_ids: ids, lists_reset: 4, credits_carried: 2 }, error: null }
    },
    from(table: string) {
      const call: Call = { table, op: 'select', filters: [] }
      calls.push(call)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: (cols?: string, opts?: { head?: boolean }) => { call.selectCols = cols; call.head = opts?.head; return builder },
        insert: (payload: unknown) => { call.op = 'insert'; call.payload = payload; return builder },
        update: (payload: unknown) => { call.op = 'update'; call.payload = payload; return builder },
        delete: () => { call.op = 'delete'; return builder },
        upsert: (payload: unknown) => { call.op = 'upsert'; call.payload = payload; return builder },
        eq: (col: string, val: unknown) => { call.filters.push(['eq', col, val]); return builder },
        in: (col: string, val: unknown) => { call.filters.push(['in', col, val]); return builder },
        is: (col: string, val: unknown) => { call.filters.push(['is', col, val]); return builder },
        lte: () => builder,
        order: () => builder,
        range: () => builder,
        limit: () => builder,
        maybeSingle: () => Promise.resolve(resolveQuery(call, true)),
        single: () => Promise.resolve(resolveQuery(call, true)),
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          Promise.resolve(resolveQuery(call, false)).then(resolve, reject),
      }
      return builder
    },
  }
  return { client, tiers, needRows, rpcCalls }
}

function patchRequest(body: unknown) {
  return new Request('http://localhost/api/raid-tiers', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof PATCH>[0]
}

function setupMocks(client: unknown, { user = true, hasPermission = true } = {}) {
  vi.mocked(createServiceRoleClient).mockReturnValue(client as ReturnType<typeof createServiceRoleClient>)
  vi.mocked(getAuthenticatedUser).mockResolvedValue(
    (user ? { user: { id: OFFICER_USER_ID }, error: null } : { user: null, error: null }) as unknown as Awaited<ReturnType<typeof getAuthenticatedUser>>
  )
  vi.mocked(verifyPermission).mockResolvedValue({ hasPermission } as unknown as Awaited<ReturnType<typeof verifyPermission>>)
}

async function run(
  fixture: Fixture,
  body: Record<string, unknown>,
  opts: { user?: boolean; hasPermission?: boolean } = {}
) {
  const calls: Call[] = []
  const made = makeClient(fixture, calls)
  setupMocks(made.client, opts)
  const res = await PATCH(patchRequest({ guild_id: GUILD_A, ...body }))
  const json = await res.json()
  return { res, json, calls, ...made }
}

const writes = (calls: Call[]) => calls.filter(c => c.op !== 'select')
const tierUpdates = (calls: Call[]) => calls.filter(c => c.table === 'raid_tiers' && c.op === 'update')
const needInserts = (calls: Call[]) => calls.filter(c => c.table === 'loot_items' && c.op === 'insert')

describe('PATCH /api/raid-tiers list_mode: switching a Forever tier to Discovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('[DISC-01, D-04, D-17] switches the tier first, then seeds its 145 need rows, and audits once', async () => {
    const { res, json, calls, tiers, needRows } = await run(baseFixture(), {
      tier_id: T1,
      updates: { list_mode: 'discovery' },
    })

    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(json.tier.list_mode).toBe('discovery')
    expect(tiers.find(t => t.id === T1)?.list_mode).toBe('discovery')

    // Call order: tier read, expansion read, ranked-item count, switch, need-key read, one insert.
    expect(calls.map(c => `${c.table}:${c.op}`)).toEqual([
      'raid_tiers:select',
      'expansions:select',
      'loot_submission_items:select',
      'raid_tiers:update',
      'loot_items:select',
      'loot_items:insert',
    ])

    const [update] = tierUpdates(calls)
    expect(update.payload).toEqual({ list_mode: 'discovery' })
    expect(update.filters).toEqual(expect.arrayContaining([
      ['eq', 'id', T1],
      ['eq', 'list_mode', 'known'],
    ]))

    expect(NEED_DEFINITIONS).toHaveLength(145)
    const [insert] = needInserts(calls)
    const inserted = insert.payload as Array<{ raid_tier_id: string }>
    expect(inserted).toHaveLength(145)
    expect(inserted.every(row => row.raid_tier_id === T1)).toBe(true)
    expect(needRows.filter(r => r.raid_tier_id === T1)).toHaveLength(145)

    expect(logAudit).toHaveBeenCalledTimes(1)
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({
      guildId: GUILD_A,
      tableName: 'raid_tiers',
      recordId: T1,
      action: 'UPDATE',
      userId: OFFICER_USER_ID,
      oldData: { list_mode: 'known' },
      newData: { list_mode: 'discovery' },
    }))
  })

  it('[DISC-01] a failed need-row insert switches the tier back to Known, writes no audit row and answers 500', async () => {
    const fixture = baseFixture()
    fixture.errors = { 'loot_items:insert': 'insert exploded' }
    const { res, json, calls, tiers } = await run(fixture, { tier_id: T1, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(500)
    expect(json.error).toBe('Failed to set up gear needs for this raid')

    const updates = tierUpdates(calls)
    expect(updates).toHaveLength(2)
    expect(updates[1].payload).toEqual({ list_mode: 'known' })
    expect(updates[1].filters).toEqual(expect.arrayContaining([
      ['eq', 'id', T1],
      ['eq', 'list_mode', 'discovery'],
    ]))
    expect(tiers.find(t => t.id === T1)?.list_mode).toBe('known')
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('[DISC-01] a failed compensating update still answers 500 and logs with a fixed first argument', async () => {
    const fixture = baseFixture()
    fixture.errors = { 'loot_items:insert': 'insert exploded' }
    fixture.errorSequence = { 'raid_tiers:update': [null, 'revert exploded'] }
    const { res, json, calls } = await run(fixture, { tier_id: T1, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(500)
    expect(json.error).toBe('Failed to set up gear needs for this raid')
    expect(tierUpdates(calls)).toHaveLength(2)
    expect(logAudit).not.toHaveBeenCalled()

    const logged = vi.mocked(console.error).mock.calls.map(args => args[0])
    expect(logged.every(first => typeof first === 'string')).toBe(true)
    expect(logged.filter(first => first === 'Error switching raid tier back to Known after a failed seed:')).toHaveLength(1)
  })

  it('[WR-01] list_mode beside another field lands in one update statement, so nothing half-lands', async () => {
    const { res, json, calls, tiers } = await run(baseFixture(), {
      tier_id: T1,
      updates: { list_mode: 'discovery', master_sheet_visible: false },
    })

    expect(res.status).toBe(200)
    expect(json.tier.list_mode).toBe('discovery')
    expect(json.tier.master_sheet_visible).toBe(false)
    const updates = tierUpdates(calls)
    expect(updates).toHaveLength(1)
    expect(updates[0].payload).toEqual({ list_mode: 'discovery', master_sheet_visible: false })
    expect(tiers.find(t => t.id === T1)).toMatchObject({ list_mode: 'discovery', master_sheet_visible: false })
    expect(needInserts(calls)).toHaveLength(1)
  })

  it('[WR-01] a failed seed puts the other field back together with the mode', async () => {
    const fixture = baseFixture()
    fixture.errors = { 'loot_items:insert': 'insert exploded' }
    const { res, calls, tiers } = await run(fixture, {
      tier_id: T1,
      updates: { list_mode: 'discovery', master_sheet_visible: false },
    })

    expect(res.status).toBe(500)
    const updates = tierUpdates(calls)
    expect(updates).toHaveLength(2)
    expect(updates[0].payload).toEqual({ list_mode: 'discovery', master_sheet_visible: false })
    expect(updates[1].payload).toEqual({ list_mode: 'known', master_sheet_visible: true })
    expect(tiers.find(t => t.id === T1)).toMatchObject({ list_mode: 'known', master_sheet_visible: true })
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('[D-17] the same request for a tier of a non-Forever expansion answers 400 with the reason and writes nothing', async () => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T_CLASSIC, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(400)
    expect(json.error).toBe(DISCOVERY_FOREVER_ONLY_REASON)
    expect(writes(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
  })
})

describe('PATCH /api/raid-tiers list_mode: guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('a ranked item on the tier blocks the switch to Discovery with 409, because the picker never shows items', async () => {
    const fixture = baseFixture()
    fixture.rankedItemCount = 1
    const { res, json, calls } = await run(fixture, { tier_id: T1, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(409)
    expect(json.error).toBe(DISCOVERY_ITEMS_RANKED_REASON)
    expect(writes(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
    // Only live rankings of real items of this tier count.
    const count = calls.find(c => c.table === 'loot_submission_items')
    expect(count?.head).toBe(true)
    expect(count?.filters).toEqual([
      ['eq', 'loot_items.raid_tier_id', T1],
      ['eq', 'loot_items.kind', 'item'],
      ['is', 'removed_at', null],
    ])
  })

  it('a failing ranked-item count answers 500 and writes nothing', async () => {
    const fixture = baseFixture()
    fixture.errors = { 'loot_submission_items:select': 'count exploded' }
    const { res, calls } = await run(fixture, { tier_id: T1, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(500)
    expect(writes(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it.each([
    [{ list_mode: 'discovery' }, "Couldn't change the list mode. Try again."],
    [{ is_guild_active: false }, "Couldn't update raid. Try again."],
  ])('a failing update for %j answers 500 with our message and logs the real one', async (updates, message) => {
    const fixture = baseFixture()
    fixture.errors = { 'raid_tiers:update': 'update exploded' }
    const { res, json } = await run(fixture, { tier_id: T1, updates })

    expect(res.status).toBe(500)
    expect(json).toEqual({ error: message })
    expect(console.error).toHaveBeenCalledWith(expect.any(String), { message: 'update exploded' })
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('a failing tier read answers 500 and writes nothing', async () => {
    const fixture = baseFixture()
    fixture.errors = { 'raid_tiers:select': 'read exploded' }
    const { res, json, calls } = await run(fixture, { tier_id: T1, updates: { is_guild_active: false } })

    expect(res.status).toBe(500)
    expect(json.error).toBe('Failed to load raid tier')
    expect(writes(calls)).toHaveLength(0)
  })

  it.each([
    ['is_guild_active', { is_guild_active: false }],
    ['master_sheet_visible', { master_sheet_visible: false }],
    ['list_mode', { list_mode: 'discovery' }],
  ])('[Pitfall 4] %s on a tier of another guild answers 404 and makes no update', async (_field, updates) => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T_FOREIGN, updates })

    expect(res.status).toBe(404)
    expect(json.error).toBe('Raid tier not found')
    expect(writes(calls)).toHaveLength(0)
  })

  it.each([
    ['is_guild_active', { is_guild_active: false }],
    ['master_sheet_visible', { master_sheet_visible: false }],
    ['list_mode', { list_mode: 'discovery' }],
  ])('[Pitfall 4] %s on an unknown tier id answers 404', async (_field, updates) => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T_UNKNOWN, updates })

    expect(res.status).toBe(404)
    expect(json.error).toBe('Raid tier not found')
    expect(writes(calls)).toHaveLength(0)
  })

  it('[DISC-01 adjacency] list_mode equal to the current mode and no other field answers 200 with no write', async () => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T_DISC, updates: { list_mode: 'discovery' } })

    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(json.tier.id).toBe(T_DISC)
    expect(json.tier.list_mode).toBe('discovery')
    expect(writes(calls)).toHaveLength(0)
    expect(needInserts(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('[DISC-01 adjacency] list_mode equal to the current mode beside another field applies only the other field', async () => {
    const { res, calls } = await run(baseFixture(), {
      tier_id: T_DISC,
      updates: { list_mode: 'discovery', is_guild_active: false },
    })

    expect(res.status).toBe(200)
    const updates = tierUpdates(calls)
    expect(updates).toHaveLength(1)
    expect(updates[0].payload).toEqual({ is_guild_active: false })
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('an ordinary field update still works for a tier of the guild', async () => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T1, updates: { master_sheet_visible: false } })

    expect(res.status).toBe(200)
    expect(json.tier.master_sheet_visible).toBe(false)
    const [update] = tierUpdates(calls)
    expect(update.filters).toEqual([['eq', 'id', T1]])
  })

  it('[DISC-01 empty] updates {} answers 400 No valid fields to update', async () => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T1, updates: {} })

    expect(res.status).toBe(400)
    expect(json.error).toBe('No valid fields to update')
    expect(writes(calls)).toHaveLength(0)
  })

  it('[DISC-01 empty] updates with only unknown keys answer 400 No valid fields to update', async () => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T1, updates: { name: 'x', expansion_id: X_CLASSIC } })

    expect(res.status).toBe(400)
    expect(json.error).toBe('No valid fields to update')
    expect(writes(calls)).toHaveLength(0)
  })

  it.each([
    ['null', null],
    ['an empty string', ''],
    ['Known', 'Known'],
    ['item', 'item'],
  ])('[DISC-01 empty] list_mode %s answers 400 and writes nothing', async (_label, value) => {
    const { res, json, calls } = await run(baseFixture(), { tier_id: T1, updates: { list_mode: value } })

    expect(res.status).toBe(400)
    expect(json.error).toBe("list_mode must be 'known' or 'discovery'")
    expect(writes(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('answers 401 without a user', async () => {
    const { res, calls } = await run(baseFixture(), { tier_id: T1, updates: { list_mode: 'discovery' } }, { user: false })

    expect(res.status).toBe(401)
    expect(calls).toHaveLength(0)
  })

  it('answers 403 without manage_settings and touches nothing', async () => {
    const { res, calls } = await run(baseFixture(), { tier_id: T1, updates: { list_mode: 'discovery' } }, { hasPermission: false })

    expect(res.status).toBe(403)
    expect(calls).toHaveLength(0)
    expect(verifyPermission).toHaveBeenCalledWith(expect.anything(), OFFICER_USER_ID, GUILD_A, 'manage_settings')
  })
})

describe('PATCH /api/raid-tiers list_mode: switching Discovery raids to ranked items', () => {
  const T_DISC_TWO = 'cccccccc-0000-0000-0000-000000000006'
  const T_DISC_OFF = 'cccccccc-0000-0000-0000-000000000007'
  const T_DISC_LATER = 'cccccccc-0000-0000-0000-000000000008'
  const toKnown = { tier_id: T_DISC, updates: { list_mode: 'known' } }

  const groupFixture = () => {
    const fixture = baseFixture()
    fixture.tiers.push(
      tier(T_DISC_TWO, X_FOREVER, 'discovery'),
      { ...tier(T_DISC_OFF, X_FOREVER, 'discovery'), is_guild_active: false },
      { ...tier(T_DISC_LATER, X_FOREVER, 'discovery'), phase: 2 },
    )
    return fixture
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('sends every Discovery raid of the phase to the database function, in one call', async () => {
    const { res, json, calls, rpcCalls } = await run(groupFixture(), toKnown)

    expect(res.status).toBe(200)
    expect(rpcCalls).toEqual([{
      name: 'switch_raid_tiers_to_items',
      args: {
        p_guild_id: GUILD_A,
        p_tier_ids: [T_DISC, T_DISC_TWO, T_DISC_OFF],
        p_user_id: OFFICER_USER_ID,
        p_note: ITEM_LIST_NOTE,
      },
    }])
    expect(json).toMatchObject({
      success: true,
      tier: { id: T_DISC, list_mode: 'known' },
      switched_tier_ids: [T_DISC, T_DISC_TWO, T_DISC_OFF],
      lists_reset: 4,
    })
    // The function writes the mode and the audit rows itself.
    expect(writes(calls)).toHaveLength(0)
    expect(logAudit).not.toHaveBeenCalled()
  })

  it('includes the raids of a merged phase, because they share one list', async () => {
    const fixture = groupFixture()
    fixture.expansions[0].phase_groups = [[1, 2]]
    const { rpcCalls } = await run(fixture, toKnown)

    expect(rpcCalls[0].args.p_tier_ids).toEqual([T_DISC, T_DISC_TWO, T_DISC_OFF, T_DISC_LATER])
  })

  it('answers 409 and names the raid that has no items to rank', async () => {
    const fixture = groupFixture()
    fixture.rpcError = {
      message: 'raid tier has no items to rank',
      code: '23514',
      details: `raid_tier_id ${T_DISC_TWO}`,
    }
    const { res, json } = await run(fixture, toKnown)

    expect(res.status).toBe(409)
    expect(json.error).toBe(noItemsToRankReason('Raid 6'))
  })

  it.each(['P0002', '40P01', '55P03'])('asks for another try on database error %s', async code => {
    const fixture = groupFixture()
    fixture.rpcError = { message: 'anything', code }
    const { res, json } = await run(fixture, toKnown)

    expect(res.status).toBe(409)
    expect(json.error).toBe('Raid tier changed. Try again.')
  })

  it('hides any other database error behind a 500', async () => {
    const fixture = groupFixture()
    fixture.rpcError = { message: 'relation exploded', code: 'XX000' }
    const { res, json } = await run(fixture, toKnown)

    expect(res.status).toBe(500)
    expect(json.error).toBe('Failed to switch this raid to ranked items')
  })

  it('[WR-01] refuses another field beside the switch, so nothing half-lands', async () => {
    const { res, calls, rpcCalls } = await run(groupFixture(), {
      tier_id: T_DISC,
      updates: { list_mode: 'known', is_guild_active: false },
    })

    expect(res.status).toBe(400)
    expect(rpcCalls).toHaveLength(0)
    expect(writes(calls)).toHaveLength(0)
  })

  it('makes no call without manage_settings or for another guild', async () => {
    const denied = await run(groupFixture(), toKnown, { hasPermission: false })
    expect(denied.res.status).toBe(403)
    expect(denied.rpcCalls).toHaveLength(0)

    const fixture = groupFixture()
    fixture.tiers.find(t => t.id === T_FOREIGN)!.list_mode = 'discovery'
    const foreign = await run(fixture, { tier_id: T_FOREIGN, updates: { list_mode: 'known' } })
    expect(foreign.res.status).toBe(404)
    expect(foreign.rpcCalls).toHaveLength(0)
  })
})

describe('GET /api/raid-tiers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('selects list_mode and sort_order on every tier', async () => {
    const calls: Call[] = []
    const { client } = makeClient(baseFixture(), calls)
    setupMocks(client)
    const req = new Request(`http://localhost/api/raid-tiers?expansion_id=${X_FOREVER}&guild_id=${GUILD_A}`) as unknown as Parameters<typeof GET>[0]
    // NextRequest exposes nextUrl; the route only reads searchParams from it.
    Object.defineProperty(req, 'nextUrl', { value: new URL(req.url) })
    const res = await GET(req)
    const json = await res.json()

    expect(res.status).toBe(200)
    const tierSelect = calls.find(c => c.table === 'raid_tiers' && c.op === 'select')
    expect(tierSelect?.selectCols).toContain('list_mode')
    // [D-02 amended] the stable tier-to-slot order is (sort_order, id), so the
    // picker needs sort_order from this list.
    expect(tierSelect?.selectCols).toContain('sort_order')
    expect(json.tiers.length).toBeGreaterThan(0)
  })

  it('is never answered from the browser cache, so a list mode switch shows on the next load', async () => {
    const { client } = makeClient(baseFixture(), [])
    setupMocks(client)
    const req = new Request(`http://localhost/api/raid-tiers?expansion_id=${X_FOREVER}&guild_id=${GUILD_A}`) as unknown as Parameters<typeof GET>[0]
    Object.defineProperty(req, 'nextUrl', { value: new URL(req.url) })

    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache')
  })
})

// Phase 3 held the list-mode control back (D-02) and asserted the expansion page
// never mentioned list_mode. Phase 4 ships it (D-15); the behaviour is covered in
// the page's list-mode-control test, and this one source check keeps the handoff visible.
describe('[D-15] the expansion page carries the list-mode control', () => {
  it('the expansion page source mentions list_mode and sends it through this route', () => {
    const source = readFileSync(
      path.resolve(__dirname, '../../../../app/(app)/expansions/[expansionId]/_client.tsx'),
      'utf8'
    )
    expect(source).toMatch(/list_mode/)
    expect(source).toContain("'/api/raid-tiers'")
  })
})
