// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { POST } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'

// Deliberately NOT mocked: the real findInvalidCharacterIds must run against
// the fake client below, so this test proves the route calls the actual
// award-check definition rather than a reimplementation of it (GH #314).
vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))

const GUILD = 'aaaaaaaa-0000-0000-0000-000000000001'
const OTHER_GUILD = 'bbbbbbbb-0000-0000-0000-000000000001'
const USER_ID = 'aaaaaaaa-0000-0000-0000-000000000002'
const CALLER_CHAR = 'aaaaaaaa-0000-0000-0000-000000000003'
const ACTIVE_CHAR = 'aaaaaaaa-0000-0000-0000-000000000004'
const DEPARTED_CHAR = 'aaaaaaaa-0000-0000-0000-000000000005'
const ITEM = 'aaaaaaaa-0000-0000-0000-000000000006'
const SUB_ACTIVE = 'aaaaaaaa-0000-0000-0000-000000000007'
const SUB_DEPARTED = 'aaaaaaaa-0000-0000-0000-000000000008'
const NULL_CHAR = 'aaaaaaaa-0000-0000-0000-000000000009'
const SUB_NULL = 'aaaaaaaa-0000-0000-0000-00000000000a'
const OTHERGUILD_CHAR = 'aaaaaaaa-0000-0000-0000-00000000000b'
const SUB_OTHERGUILD_CHAR = 'aaaaaaaa-0000-0000-0000-00000000000c'
const FOREIGN_SUB = 'aaaaaaaa-0000-0000-0000-00000000000d'
const FOREIGN_CHAR = 'aaaaaaaa-0000-0000-0000-00000000000e'
const OTHER_USER = 'aaaaaaaa-0000-0000-0000-00000000000f'
const EXP_ID = 'aaaaaaaa-0000-0000-0000-000000000010'
const TIER_ID = 'aaaaaaaa-0000-0000-0000-000000000011'
const NO_ROW_CHAR = 'aaaaaaaa-0000-0000-0000-000000000012'
const SUB_NO_ROW = 'aaaaaaaa-0000-0000-0000-000000000013'

type Row = Record<string, unknown>
type FilterOp =
  | { type: 'eq'; col: string; val: unknown }
  | { type: 'in'; col: string; val: unknown[] }
  | { type: 'is'; col: string; val: null }

interface RecordedCall {
  table: string
  select: string
  filters: FilterOp[]
  range?: [number, number]
}

/**
 * Generic in-memory recording fake. Every from(table) call records its
 * select string and filters; eq/in/is filters apply generically against
 * whatever rows the fixture put in `tables[table]`. options.failCgmSelect
 * makes a character_guild_memberships call whose select string matches fail
 * with an error, simulating a lookup failure (D-03). options.failTable makes
 * every read of that table fail, simulating a rejected page (WR-02).
 */
function makeClient(
  tables: Record<string, Row[]>,
  options?: { failCgmSelect?: string; failTable?: string },
) {
  const calls: RecordedCall[] = []

  function applyFilters(rows: Row[], filters: FilterOp[]): Row[] {
    return rows.filter(row =>
      filters.every(f => {
        if (f.type === 'eq') return row[f.col] === f.val
        if (f.type === 'in') return (f.val as unknown[]).includes(row[f.col])
        if (f.type === 'is') return row[f.col] === null || row[f.col] === undefined
        return true
      }),
    )
  }

  function shouldFail(call: RecordedCall): boolean {
    // failTable: every read of that table answers an error (WR-02).
    if (options?.failTable !== undefined && call.table === options.failTable) return true
    return (
      call.table === 'character_guild_memberships' &&
      options?.failCgmSelect !== undefined &&
      call.select === options.failCgmSelect
    )
  }

  function from(table: string) {
    const call: RecordedCall = { table, select: '', filters: [] }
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
      in(col: string, val: unknown[]) {
        call.filters.push({ type: 'in', col, val })
        return builder
      },
      is(col: string, val: null) {
        call.filters.push({ type: 'is', col, val })
        return builder
      },
      order() {
        return builder
      },
      range(start: number, end: number) {
        call.range = [start, end]
        return builder
      },
      single() {
        if (shouldFail(call)) {
          return Promise.resolve({ data: null, error: { message: 'boom' } })
        }
        const rows = applyFilters(tables[table] ?? [], call.filters)
        if (rows.length === 0) return Promise.resolve({ data: null, error: { message: 'not found' } })
        return Promise.resolve({ data: rows[0], error: null })
      },
      then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
        if (shouldFail(call)) {
          return Promise.resolve({ data: null, error: { message: 'boom' } }).then(resolve, reject)
        }
        let rows = applyFilters(tables[table] ?? [], call.filters)
        if (call.range) rows = rows.slice(call.range[0], call.range[1] + 1)
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
      },
    }
    return builder
  }

  return { client: { from }, calls }
}

function request(body: unknown) {
  return new Request('http://localhost/api/master-sheet/visibility', {
    method: 'POST',
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0]
}

/**
 * Base fixture: GUILD's caller is its creator and owns CALLER_CHAR with an
 * active membership. ACTIVE_CHAR has an approved list ranking ITEM with an
 * active membership; DEPARTED_CHAR has an approved list ranking ITEM but its
 * membership is inactive (GH #314: must be left out of every array).
 */
function baseTables(overrides: Partial<Record<string, Row[]>> = {}): Record<string, Row[]> {
  return {
    guilds: [{ id: GUILD, created_by: USER_ID }],
    characters: [
      { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
      { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
      { id: DEPARTED_CHAR, user_id: 'other-user-2', name: 'Departed', spec_id: null },
    ],
    character_guild_memberships: [
      { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Guild Master', membership_status: 'active', is_active: true },
      { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
      { character_id: DEPARTED_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'inactive', is_active: false },
    ],
    loot_submission_items: [
      { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
      { id: 'r2', rank: 2, slot: 1, submission_id: SUB_DEPARTED, loot_item_id: ITEM, removed_at: null },
    ],
    loot_submissions: [
      { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
      { id: SUB_DEPARTED, status: 'approved', character_id: DEPARTED_CHAR, guild_id: GUILD },
    ],
    ...overrides,
  }
}

describe('POST /api/master-sheet/visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
  })

  it('GH #314: a departed raider with an approved list is absent from every array; an active raider is present', async () => {
    const { client } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)

    const submissionIds = body.submissions.map((s: { id: string }) => s.id)
    const characterIds = body.characters.map((c: { id: string }) => c.id)
    const membershipCharacterIds = body.memberships.map((m: { character_id: string }) => m.character_id)
    const rankingSubmissionIds = body.rankings.map((r: { submission_id: string }) => r.submission_id)

    expect(submissionIds).toContain(SUB_ACTIVE)
    expect(submissionIds).not.toContain(SUB_DEPARTED)

    expect(characterIds).toContain(ACTIVE_CHAR)
    expect(characterIds).not.toContain(DEPARTED_CHAR)

    expect(membershipCharacterIds).toContain(ACTIVE_CHAR)
    expect(membershipCharacterIds).not.toContain(DEPARTED_CHAR)

    expect(rankingSubmissionIds).toContain(SUB_ACTIVE)
    expect(rankingSubmissionIds).not.toContain(SUB_DEPARTED)
  })

  it('D-02: a character whose CGM is_active is NULL is left out, same as the award check', async () => {
    const tables = baseTables({
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
        { id: NULL_CHAR, user_id: 'other-user-3', name: 'NullActive', spec_id: null },
      ],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Guild Master', membership_status: 'active', is_active: true },
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: NULL_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'inactive', is_active: null },
      ],
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r2', rank: 2, slot: 1, submission_id: SUB_NULL, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
        { id: SUB_NULL, status: 'approved', character_id: NULL_CHAR, guild_id: GUILD },
      ],
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.characters.map((c: { id: string }) => c.id)).toEqual([ACTIVE_CHAR])
  })

  it('leaves out a character with no CGM row in this guild even when it has an active row in ANOTHER guild', async () => {
    const tables = baseTables({
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
        { id: OTHERGUILD_CHAR, user_id: 'other-user-4', name: 'Elsewhere', spec_id: null },
      ],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Guild Master', membership_status: 'active', is_active: true },
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: OTHERGUILD_CHAR, guild_id: OTHER_GUILD, role: 'Member', membership_status: 'active', is_active: true },
      ],
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r2', rank: 2, slot: 1, submission_id: SUB_OTHERGUILD_CHAR, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
        { id: SUB_OTHERGUILD_CHAR, status: 'approved', character_id: OTHERGUILD_CHAR, guild_id: GUILD },
      ],
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.characters.map((c: { id: string }) => c.id)).toEqual([ACTIVE_CHAR])
  })

  it('returns 200 with four empty arrays when every candidate is departed', async () => {
    const tables = baseTables({
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: DEPARTED_CHAR, user_id: 'other-user-2', name: 'Departed', spec_id: null },
      ],
      loot_submission_items: [
        { id: 'r2', rank: 1, slot: 1, submission_id: SUB_DEPARTED, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_DEPARTED, status: 'approved', character_id: DEPARTED_CHAR, guild_id: GUILD },
      ],
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it('an approved submission in another guild never appears (existing guard still holds)', async () => {
    const tables = baseTables({
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r3', rank: 3, slot: 1, submission_id: FOREIGN_SUB, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
        { id: FOREIGN_SUB, status: 'approved', character_id: FOREIGN_CHAR, guild_id: OTHER_GUILD },
      ],
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.submissions.map((s: { id: string }) => s.id)).toEqual([SUB_ACTIVE])
    expect(body.characters.map((c: { id: string }) => c.id)).not.toContain(FOREIGN_CHAR)
  })

  it('D-03: a membership lookup error returns 500 and never falls back to unfiltered or empty data', async () => {
    const { client } = makeClient(baseTables(), { failCgmSelect: 'character_id' })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Internal server error' })
  })

  it('records the membership lookup with eq guild_id and eq is_active true, and sends only kept ids downstream', async () => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))

    const lookupCall = calls.find(c => c.table === 'character_guild_memberships' && c.select === 'character_id')
    expect(lookupCall).toBeDefined()
    expect(lookupCall!.filters).toContainEqual({ type: 'eq', col: 'guild_id', val: GUILD })
    expect(lookupCall!.filters).toContainEqual({ type: 'eq', col: 'is_active', val: true })

    const finalCharactersCall = calls.find(
      c => c.table === 'characters' && c.filters.some(f => f.type === 'in' && f.col === 'id'),
    )
    const finalCharactersIdFilter = finalCharactersCall!.filters.find(f => f.type === 'in' && f.col === 'id') as
      | { type: 'in'; col: string; val: unknown[] }
      | undefined
    expect(finalCharactersIdFilter!.val).toEqual([ACTIVE_CHAR])

    const finalMembershipsCall = calls.find(
      c => c.table === 'character_guild_memberships' && !c.filters.some(f => f.col === 'is_active'),
    )
    const finalMembershipsIdFilter = finalMembershipsCall!.filters.find(f => f.type === 'in' && f.col === 'character_id') as
      | { type: 'in'; col: string; val: unknown[] }
      | undefined
    expect(finalMembershipsIdFilter!.val).toEqual([ACTIVE_CHAR])
  })

  it('raider path: a non-bypass caller with an approved list for the phase also gets the departed raider left out', async () => {
    const tables = baseTables({
      guilds: [{ id: GUILD, created_by: OTHER_USER }],
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
        { id: DEPARTED_CHAR, user_id: 'other-user-2', name: 'Departed', spec_id: null },
      ],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: DEPARTED_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'inactive', is_active: false },
      ],
      guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      loot_items: [{ id: ITEM, raid_tier_id: TIER_ID }],
      raid_tiers: [{ id: TIER_ID, phase: 1, master_sheet_visible: true, expansion_id: EXP_ID }],
      expansions: [{ id: EXP_ID, phase_groups: null }],
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r2', rank: 2, slot: 1, submission_id: SUB_DEPARTED, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
        { id: SUB_DEPARTED, status: 'approved', character_id: DEPARTED_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
        // The caller's own approved list is what unlocks phase 1 (GH #202).
        { id: 'sub-caller', status: 'approved', character_id: CALLER_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
      ],
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.characters.map((c: { id: string }) => c.id)).toEqual([ACTIVE_CHAR])
  })

  it('D-02 contract: the sheet\'s character set equals the complement of findInvalidCharacterIds run on the same fixture', async () => {
    const allCharacterIds = [ACTIVE_CHAR, DEPARTED_CHAR, NULL_CHAR, OTHERGUILD_CHAR, NO_ROW_CHAR]
    const tables = baseTables({
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
        { id: DEPARTED_CHAR, user_id: 'other-user-2', name: 'Departed', spec_id: null },
        { id: NULL_CHAR, user_id: 'other-user-3', name: 'NullActive', spec_id: null },
        { id: OTHERGUILD_CHAR, user_id: 'other-user-4', name: 'Elsewhere', spec_id: null },
        { id: NO_ROW_CHAR, user_id: 'other-user-5', name: 'NoRow', spec_id: null },
      ],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Guild Master', membership_status: 'active', is_active: true },
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: DEPARTED_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'inactive', is_active: false },
        { character_id: NULL_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'inactive', is_active: null },
        { character_id: OTHERGUILD_CHAR, guild_id: OTHER_GUILD, role: 'Member', membership_status: 'active', is_active: true },
        // NO_ROW_CHAR intentionally has no character_guild_memberships row at all.
      ],
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r2', rank: 2, slot: 1, submission_id: SUB_DEPARTED, loot_item_id: ITEM, removed_at: null },
        { id: 'r3', rank: 3, slot: 1, submission_id: SUB_NULL, loot_item_id: ITEM, removed_at: null },
        { id: 'r4', rank: 4, slot: 1, submission_id: SUB_OTHERGUILD_CHAR, loot_item_id: ITEM, removed_at: null },
        { id: 'r5', rank: 5, slot: 1, submission_id: SUB_NO_ROW, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
        { id: SUB_DEPARTED, status: 'approved', character_id: DEPARTED_CHAR, guild_id: GUILD },
        { id: SUB_NULL, status: 'approved', character_id: NULL_CHAR, guild_id: GUILD },
        { id: SUB_OTHERGUILD_CHAR, status: 'approved', character_id: OTHERGUILD_CHAR, guild_id: GUILD },
        { id: SUB_NO_ROW, status: 'approved', character_id: NO_ROW_CHAR, guild_id: GUILD },
      ],
    })

    // Same fixture data, two independent fake client instances so call logs
    // don't mix between the direct award-check call and the route call.
    const { client: awardCheckClient } = makeClient(tables)
    const invalidIds = await findInvalidCharacterIds(awardCheckClient as never, GUILD, allCharacterIds)
    const expectedKept = new Set(allCharacterIds.filter(id => !invalidIds.includes(id)))

    const { client: routeClient } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(routeClient as never)
    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    const actualKept = new Set(body.characters.map((c: { id: string }) => c.id))
    expect(actualKept).toEqual(expectedKept)
    expect(actualKept.size).toBeGreaterThan(0)
  })
})

describe("GH #326: the phase gate counts only the caller's active characters", () => {
  const CALLER_ALT = 'aaaaaaaa-0000-0000-0000-000000000014'

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
  })

  /**
   * Raider path (not the guild creator). CALLER_CHAR has NO approved list of
   * its own; only its alt, CALLER_ALT, has an approved phase 1 list in GUILD.
   * CALLER_ALT's membership row is varied per test. ACTIVE_CHAR has an
   * approved phase 1 list ranking ITEM, so its ranking is what the gate
   * would reveal once a phase is unlocked.
   */
  function altTables(
    callerAltMembership: Row,
    overrides: Partial<Record<string, Row[]>> = {},
  ): Record<string, Row[]> {
    return baseTables({
      guilds: [{ id: GUILD, created_by: OTHER_USER }],
      characters: [
        { id: CALLER_CHAR, user_id: USER_ID, name: 'Caller', spec_id: null },
        { id: CALLER_ALT, user_id: USER_ID, name: 'CallerAlt', spec_id: null },
        { id: ACTIVE_CHAR, user_id: 'other-user-1', name: 'Active', spec_id: null },
      ],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        callerAltMembership,
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
      ],
      guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      loot_items: [{ id: ITEM, raid_tier_id: TIER_ID }],
      raid_tiers: [{ id: TIER_ID, phase: 1, master_sheet_visible: true, expansion_id: EXP_ID }],
      expansions: [{ id: EXP_ID, phase_groups: null }],
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
        { id: 'sub-alt', status: 'approved', character_id: CALLER_ALT, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
      ],
      ...overrides,
    })
  }

  it('G1 (tracer): a departed alt (is_active false) does not unlock the phase; the answer is four empty arrays', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: GUILD,
      role: 'Member',
      membership_status: 'inactive',
      is_active: false,
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it('G2: an active alt (is_active true) still unlocks the phase', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: GUILD,
      role: 'Member',
      membership_status: 'active',
      is_active: true,
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.characters.map((c: { id: string }) => c.id)).toEqual([ACTIVE_CHAR])
  })

  it('G3: an alt whose membership is_active is NULL does not unlock the phase', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: GUILD,
      role: 'Member',
      membership_status: 'inactive',
      is_active: null,
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it('G4: an alt with no membership row in this guild, only an active row in ANOTHER guild, does not unlock the phase', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: OTHER_GUILD,
      role: 'Member',
      membership_status: 'active',
      is_active: true,
    })
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it('G5: the membership lookup runs with both caller characters before the approved-list read, which then only carries the active one', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: GUILD,
      role: 'Member',
      membership_status: 'inactive',
      is_active: false,
    })
    const { client, calls } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))

    const lookupIndex = calls.findIndex(
      c => c.table === 'character_guild_memberships' && c.select === 'character_id',
    )
    expect(lookupIndex).toBeGreaterThanOrEqual(0)
    const lookupCall = calls[lookupIndex]
    expect(lookupCall.filters).toContainEqual({ type: 'eq', col: 'guild_id', val: GUILD })
    expect(lookupCall.filters).toContainEqual({ type: 'eq', col: 'is_active', val: true })
    const lookupIdFilter = lookupCall.filters.find(f => f.type === 'in' && f.col === 'character_id') as
      | { type: 'in'; col: string; val: unknown[] }
      | undefined
    expect(lookupIdFilter!.val).toEqual(expect.arrayContaining([CALLER_CHAR, CALLER_ALT]))

    const approvedListIndex = calls.findIndex(
      c => c.table === 'loot_submissions' && c.select === 'phase, expansion_id',
    )
    expect(approvedListIndex).toBeGreaterThan(lookupIndex)
    const approvedListCall = calls[approvedListIndex]
    const approvedListIdFilter = approvedListCall.filters.find(f => f.type === 'in' && f.col === 'character_id') as
      | { type: 'in'; col: string; val: unknown[] }
      | undefined
    expect(approvedListIdFilter!.val).toEqual([CALLER_CHAR])
  })

  it('G6: a membership lookup error answers 500 rather than unlocking or denying silently', async () => {
    const tables = altTables({
      character_id: CALLER_ALT,
      guild_id: GUILD,
      role: 'Member',
      membership_status: 'inactive',
      is_active: false,
    })
    const { client } = makeClient(tables, { failCgmSelect: 'character_id' })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Internal server error' })
    consoleErrorSpy.mockRestore()
  })

  it('G7: the creator path (an existing bypass) never calls the per-phase approved-list read', async () => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    expect(res.status).toBe(200)

    const approvedListCall = calls.find(
      c => c.table === 'loot_submissions' && c.select === 'phase, expansion_id',
    )
    expect(approvedListCall).toBeUndefined()
  })
})

describe('need row (past the D-22 hold)', () => {
  const NEED_ID = 'aaaaaaaa-0000-0000-0000-000000000020'
  const TIER_ID_2 = 'aaaaaaaa-0000-0000-0000-000000000021'
  const SUB_NEED = 'aaaaaaaa-0000-0000-0000-000000000022'

  // D-22 holds ranking needs server-side, so no real list holds one in
  // Phase 3; this fixture stands past the hold. The need sits in a raid tier
  // of the fixture guild like any item, which is what the earned-phase
  // filter reads.
  const NEED_ROW = {
    id: NEED_ID,
    name: 'Trinket, Healing',
    kind: 'need',
    need_key: 'trinket.healing',
    wowhead_id: null,
    boss_name: 'Needs',
    item_slot: 'Trinket',
    classification: 'Reserved',
    allocation_cost: 3,
    raid_tier_id: TIER_ID,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
  })

  const needRanking = { id: 'rn1', rank: 7, slot: 1, submission_id: SUB_NEED, loot_item_id: NEED_ID, removed_at: null }

  function needTables(overrides: Partial<Record<string, Row[]>> = {}): Record<string, Row[]> {
    return baseTables({
      loot_items: [NEED_ROW],
      loot_submission_items: [needRanking],
      loot_submissions: [
        { id: SUB_NEED, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
      ],
      ...overrides,
    })
  }

  // The raider path: not the guild creator, no bypass role.
  function raiderTables(callerListPhase: number | null, tierVisible = true): Record<string, Row[]> {
    return needTables({
      guilds: [{ id: GUILD, created_by: OTHER_USER }],
      character_guild_memberships: [
        { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        { character_id: ACTIVE_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
      ],
      guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      raid_tiers: [
        { id: TIER_ID, phase: 1, master_sheet_visible: tierVisible, expansion_id: EXP_ID },
        { id: TIER_ID_2, phase: 2, master_sheet_visible: true, expansion_id: EXP_ID },
      ],
      expansions: [{ id: EXP_ID, phase_groups: null }],
      loot_submissions: [
        { id: SUB_NEED, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD, phase: 1, expansion_id: EXP_ID },
        ...(callerListPhase === null
          ? []
          : [{ id: 'sub-caller', status: 'approved', character_id: CALLER_CHAR, guild_id: GUILD, phase: callerListPhase, expansion_id: EXP_ID }]),
      ],
    })
  }

  it('an officer (bypass) posting the need id gets the need rankings back', async () => {
    const { client } = makeClient(needTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.rankings).toEqual([{ rank: 7, slot: 1, submission_id: SUB_NEED, loot_item_id: NEED_ID, id: 'rn1', removed_at: null }])
    expect(body.submissions.map((s: { id: string }) => s.id)).toEqual([SUB_NEED])
  })

  it('a raider with an approved list in the need\'s phase gets its rankings (the earned-phase filter reads the need row\'s raid_tier_id)', async () => {
    const { client, calls } = makeClient(raiderTables(1))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.rankings.map((r: { loot_item_id: string }) => r.loot_item_id)).toEqual([NEED_ID])

    // The filter resolved the need through loot_items by id, like an item.
    const tierLookup = calls.find(c => c.table === 'loot_items' && c.select === 'id, raid_tier_id')
    expect(tierLookup).toBeDefined()
    expect(tierLookup!.filters).toContainEqual({ type: 'in', col: 'id', val: [NEED_ID] })
  })

  it('T-03-17-01: a raider with no approved list in the need\'s phase gets nothing back for the need id', async () => {
    const { client, calls } = makeClient(raiderTables(2))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
    // Denied at the filter: the rankings table is never read for the need.
    expect(calls.find(c => c.table === 'loot_submission_items')).toBeUndefined()
  })

  it('T-03-17-01: a raider with no approved list at all gets nothing back for the need id', async () => {
    const { client } = makeClient(raiderTables(null))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it('T-03-17-01: a need in a tier the guild has not made master_sheet_visible stays hidden from a raider with an approved list', async () => {
    const { client } = makeClient(raiderTables(1, false))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ rankings: [], submissions: [], characters: [], memberships: [] })
  })

  it.each([
    ['before the deadline', '2099-12-30T20:00:00.000Z', 0],
    ['with no deadline set', null, 0],
    ['after the deadline', '2020-01-01T00:00:00.000Z', 1],
  ])('GH #626: a phase hidden until its deadline, %s', async (_name, deadline, rows) => {
    const tables = raiderTables(1)
    tables.expansions = [{ id: EXP_ID, phase_groups: null, phase_deadlines: { '1': deadline }, deadline_hidden_phases: [1] }]
    const { client, calls } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    expect(res.status).toBe(200)
    expect((await res.json()).rankings).toHaveLength(rows)
    if (rows === 0) expect(calls.find(c => c.table === 'loot_submission_items')).toBeUndefined()
  })

  it('GH #626: an officer still sees a phase that is hidden until its deadline', async () => {
    const tables = needTables()
    tables.expansions = [{ id: EXP_ID, phase_groups: null, phase_deadlines: {}, deadline_hidden_phases: [1] }]
    const { client } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
    const res = await POST(request({ guild_id: GUILD, item_ids: [NEED_ID] }))
    expect((await res.json()).rankings).toHaveLength(1)
  })
})

// regression for WR-06 (Phase 4 review): the chunked reads turned one failing
// query into an unbounded loop of service-role queries over whatever the
// client sent, a non-string element reached Postgres as a 500, and an id
// repeated across chunks came back as repeated ranking rows.
describe('WR-06: item_ids is bounded, checked and de-duplicated', () => {
  function fillerIds(count: number): string[] {
    return Array.from({ length: count }, (_, i) => `ffffffff-0000-0000-0000-${String(i).padStart(12, '0')}`)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
  })

  it('answers 400 to 2001 ids before any read', async () => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: fillerIds(2001) }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('item_ids holds more than 2000 ids')
    expect(calls).toEqual([])
  })

  it('still serves 2000 ids, in 20 chunks', async () => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: fillerIds(2000) }))

    expect(res.status).toBe(200)
    expect(calls.filter(c => c.table === 'loot_submission_items')).toHaveLength(20)
  })

  it.each([
    ['a number', [ITEM, 42]],
    ['null', [ITEM, null]],
    ['an object', [ITEM, { id: ITEM }]],
    ['a string that is not a UUID', [ITEM, 'not-an-id']],
    ['a SQL fragment', [ITEM, "') or 1=1 --"]],
  ])('answers 400 before any read when an element is %s', async (_label, ids) => {
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: ids }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('item_ids must hold item ids only')
    expect(calls).toEqual([])
  })

  it('reads an id repeated across chunks once and returns its ranking once', async () => {
    const ids = [ITEM, ...fillerIds(119), ITEM]
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: ids }))
    const body = await res.json()

    expect(res.status).toBe(200)
    const sent = calls
      .filter(c => c.table === 'loot_submission_items')
      .flatMap(c => c.filters.find(f => f.type === 'in' && f.col === 'loot_item_id')!.val as string[])
    expect(sent.filter(id => id === ITEM)).toHaveLength(1)
    expect(sent).toHaveLength(120)
    // The departed raider's row is still left out; the active one appears once.
    expect(body.rankings).toHaveLength(1)
    expect(body.rankings[0]).toMatchObject({ submission_id: SUB_ACTIVE, loot_item_id: ITEM })
  })

  it('hands the raider path the de-duplicated ids', async () => {
    const { client, calls } = makeClient(
      baseTables({
        guilds: [{ id: GUILD, created_by: OTHER_USER }],
        character_guild_memberships: [
          { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        ],
        guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      }),
    )
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM, ITEM, ITEM] }))

    expect(res.status).toBe(200)
    const itemReads = calls.filter(c => c.table === 'loot_items' && c.select === 'id, raid_tier_id')
    expect(itemReads).toHaveLength(1)
    expect(itemReads[0].filters.find(f => f.type === 'in' && f.col === 'id')?.val).toEqual([ITEM])
  })
})

describe('MS-17: a failed read answers 500, never a sheet that looks like nobody ranked anything', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const expectFailure = async (tables: Record<string, Row[]>, fail: { failCgmSelect?: string; failTable?: string }) => {
    vi.mocked(createServiceRoleClient).mockReturnValue(makeClient(tables, fail).client as never)
    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty('rankings')
  }

  it.each([
    ['submissions', { failTable: 'loot_submissions' }],
    ['characters', { failTable: 'characters' }],
    ['memberships', { failCgmSelect: 'character_id, role, membership_status, is_active, guild_id' }],
  ])('officer path: %s', async (_read, fail) => {
    await expectFailure(baseTables(), fail)
  })

  // Failing these used to lock an entitled raider out of a phase they had earned.
  it.each(['guild_roles', 'raid_tiers', 'expansions', 'loot_submissions'])('raider path: %s', async failTable => {
    await expectFailure(
      baseTables({
        guilds: [{ id: GUILD, created_by: OTHER_USER }],
        character_guild_memberships: [
          { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        ],
        guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
        loot_items: [{ id: ITEM, raid_tier_id: TIER_ID }],
        raid_tiers: [{ id: TIER_ID, phase: 1, master_sheet_visible: true, expansion_id: EXP_ID }],
        expansions: [{ id: EXP_ID, phase_groups: null }],
      }),
      { failTable },
    )
  })
})

describe('WR-02: id reads go in chunks of at most 100 and a failed page answers 500', () => {
  const ITEM_B = 'aaaaaaaa-0000-0000-0000-000000000030'
  const SUB_B = 'aaaaaaaa-0000-0000-0000-000000000031'

  // Distinct ids that match no fixture row, so the chunk sizes are the only
  // thing the reads can reveal.
  function fillerIds(count: number): string[] {
    return Array.from({ length: count }, (_, i) => `ffffffff-0000-0000-0000-${String(i).padStart(12, '0')}`)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: USER_ID }, error: null } as never)
  })

  it('250 item ids produce three rankings reads of at most 100 ids each that together carry every id', async () => {
    const ids = fillerIds(250)
    const { client, calls } = makeClient(baseTables())
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: ids }))

    expect(res.status).toBe(200)
    const rankingReads = calls.filter(c => c.table === 'loot_submission_items')
    expect(rankingReads).toHaveLength(3)
    const sent = rankingReads.map(c => c.filters.find(f => f.type === 'in' && f.col === 'loot_item_id')!.val as string[])
    for (const chunk of sent) expect(chunk.length).toBeLessThanOrEqual(100)
    expect(sent.flat()).toEqual(ids)
  })

  it('a raider path read of 250 ids chunks the earned-phase item lookup the same way', async () => {
    const ids = fillerIds(250)
    const { client, calls } = makeClient(
      baseTables({
        guilds: [{ id: GUILD, created_by: OTHER_USER }],
        character_guild_memberships: [
          { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        ],
        guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      }),
    )
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: ids }))

    expect(res.status).toBe(200)
    const itemReads = calls.filter(c => c.table === 'loot_items' && c.select === 'id, raid_tier_id')
    expect(itemReads).toHaveLength(3)
    const sent = itemReads.map(c => c.filters.find(f => f.type === 'in' && f.col === 'id')!.val as string[])
    for (const chunk of sent) expect(chunk.length).toBeLessThanOrEqual(100)
    expect(sent.flat()).toEqual(ids)
  })

  it('a rankings page that errors answers 500 with no rankings key, never an empty list', async () => {
    const { client } = makeClient(baseTables(), { failTable: 'loot_submission_items' })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).not.toHaveProperty('rankings')
    errorSpy.mockRestore()
  })

  it('an item lookup page that errors answers 500 on the raider path instead of denying every item', async () => {
    const { client } = makeClient(
      baseTables({
        guilds: [{ id: GUILD, created_by: OTHER_USER }],
        character_guild_memberships: [
          { character_id: CALLER_CHAR, guild_id: GUILD, role: 'Member', membership_status: 'active', is_active: true },
        ],
        guild_roles: [{ guild_id: GUILD, name: 'Member', position: 0, permissions: [] }],
      }),
      { failTable: 'loot_items' },
    )
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await POST(request({ guild_id: GUILD, item_ids: [ITEM] }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).not.toHaveProperty('rankings')
    errorSpy.mockRestore()
  })

  it('an item-only request returns the rankings a single unchunked read would, rows from every chunk included', async () => {
    // ITEM sits in the first chunk and ITEM_B in the second; the departed
    // raider's row is still left out.
    const ids = [ITEM, ...fillerIds(119), ITEM_B]
    const tables = baseTables({
      loot_submission_items: [
        { id: 'r1', rank: 1, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM, removed_at: null },
        { id: 'r2', rank: 2, slot: 1, submission_id: SUB_DEPARTED, loot_item_id: ITEM, removed_at: null },
        { id: 'r3', rank: 3, slot: 1, submission_id: SUB_ACTIVE, loot_item_id: ITEM_B, removed_at: null },
      ],
      loot_submissions: [
        { id: SUB_ACTIVE, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
        { id: SUB_DEPARTED, status: 'approved', character_id: DEPARTED_CHAR, guild_id: GUILD },
        { id: SUB_B, status: 'approved', character_id: ACTIVE_CHAR, guild_id: GUILD },
      ],
    })
    const { client, calls } = makeClient(tables)
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD, item_ids: ids }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(calls.filter(c => c.table === 'loot_submission_items')).toHaveLength(2)
    const key = (r: { submission_id: string; loot_item_id: string }) => `${r.loot_item_id}:${r.submission_id}`
    expect(body.rankings.map(key).sort()).toEqual([`${ITEM}:${SUB_ACTIVE}`, `${ITEM_B}:${SUB_ACTIVE}`].sort())
  })
})
