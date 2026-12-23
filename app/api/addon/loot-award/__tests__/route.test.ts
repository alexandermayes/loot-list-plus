// @vitest-environment node
// jsdom (the global vitest.config.ts environment) does not provide the web
// Response/Request globals that next/server relies on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { POST } from '../route'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { verifyOfficerPermissions } from '@/utils/server-roles'
import { buildAddonAwardRow } from '@/lib/loot/loot-history-rows'
import { addonAwardKey } from '@/lib/loot/addon-award-insert'
import { trackEvent, trackApiError } from '@/utils/analytics/server'
import { evaluateGuildFunnel } from '@/utils/analytics/funnel'
import { notifyLootAward } from '@/lib/discord-loot-announcements'
import { recomputeBlpForItems } from '@/utils/blp/recompute'
import { lockAwardedSlots } from '@/lib/loot/slot-locks'

vi.mock('@/utils/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ getAuthenticatedUser: vi.fn() }))
vi.mock('@/utils/server-roles', () => ({ verifyOfficerPermissions: vi.fn() }))
vi.mock('@/utils/analytics/server', () => ({ trackEvent: vi.fn(), trackApiError: vi.fn() }))
vi.mock('@/utils/analytics/funnel', () => ({ evaluateGuildFunnel: vi.fn() }))
vi.mock('@/lib/discord-loot-announcements', () => ({ notifyLootAward: vi.fn() }))
vi.mock('@/lib/loot/slot-locks', () => ({ lockAwardedSlots: vi.fn(async () => 0) }))
vi.mock('@/utils/blp/recompute', () => ({ recomputeBlpForItems: vi.fn(), recomputeBlpForEvents: vi.fn() }))
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (fn: () => unknown) => fn(),
}))

const GUILD_ID = 'guild-1'
const OTHER_GUILD_ID = 'guild-2'

type ExpansionRow = { id: string; guild_id: string }
type TierRow = { id: string; expansion_id: string; name?: string }
type ItemRow = { id: string; name: string; raid_tier_id: string; wowhead_id: number; boss_name?: string }
type Call = { table: string; columns?: string; filters: Array<[string, unknown]> }

interface Fixture {
  expansions: ExpansionRow[]
  tiers: TierRow[]
  items: ItemRow[]
  activeExpansionId?: string
  characters?: Array<{ character_id: string; characters: { id: string; name: string } }>
  errorOn?: 'expansions' | 'raid_tiers' | 'guilds' | 'loot_items' | 'raid_events'
  /** GH #295 raid nights and team assignments (team-routing stays real). */
  raidEvents?: Array<{ id: string; guild_id: string; raid_date: string; raid_team_id: string | null }>
  teamMembers?: Array<{ guild_id: string; character_id: string; raid_team_id: string }>
  /** loot_history insert error (e.g. a 23505 on a re-send). */
  insertError?: { code?: string; message: string }
  /** Row returned by the post-23505 existing-row lookup. */
  lookupRow?: { id: string } | null
  /** Rows returned by the unmatched-name same-night pre-check. */
  existingUnmatched?: Array<{ id: string; character_name: string | null }>
  /** GH #355: the active expansion's timezone; null or absent means no active expansion. */
  raidTimeZone?: string | null
  /** GH #355: the raid time zone read (guilds.maybeSingle) fails. */
  raidTimeZoneError?: boolean
}

/**
 * Recording fake matching the real (guild-scoped) query sequence: plain
 * single-column `.eq`/`.in` filters against `expansions`, `raid_tiers`,
 * `guilds`, and `loot_items` in turn, plus `character_guild_memberships`
 * and `loot_history`. Every call is recorded so the guild scope is
 * asserted on the actual filter values flowing through each step.
 */
function makeClient(fixture: Fixture) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const call: Call = { table, filters: [] }
      calls.push(call)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: (columns?: string) => { call.columns = columns; return builder },
        insert: (payload: unknown) => { call.filters.push(['__insert_payload__', payload]); return builder },
        eq: (col: string, val: unknown) => { call.filters.push([col, val]); return builder },
        in: (col: string, val: unknown) => { call.filters.push([col, val]); return builder },
        is: (col: string, val: unknown) => { call.filters.push([`is:${col}`, val]); return builder },
        order: () => builder,
        range: () => builder,
        limit: () => builder,
        single: () => {
          if (table === 'guilds') {
            if (fixture.errorOn === 'guilds') return Promise.resolve({ data: null, error: { message: 'guilds boom' } })
            return Promise.resolve({ data: { active_expansion_id: fixture.activeExpansionId ?? null }, error: null })
          }
          if (table === 'loot_history') {
            if (fixture.insertError) return Promise.resolve({ data: null, error: fixture.insertError })
            return Promise.resolve({ data: { id: 'hist-1' }, error: null })
          }
          return Promise.resolve({ data: null, error: null })
        },
        maybeSingle: () => {
          if (table === 'guilds') {
            if (fixture.raidTimeZoneError) return Promise.resolve({ data: null, error: { message: 'guilds boom' } })
            return Promise.resolve({
              data: {
                active_expansion_id: fixture.activeExpansionId ?? null,
                expansions: fixture.raidTimeZone == null ? null : { timezone: fixture.raidTimeZone },
              },
              error: null,
            })
          }
          if (table === 'loot_history') return Promise.resolve({ data: fixture.lookupRow ?? null, error: null })
          return Promise.resolve({ data: null, error: null })
        },
        then: (resolve: (v: unknown) => unknown) => {
          const filterValue = (col: string) => call.filters.find(([c]) => c === col)?.[1]
          if (table === 'raid_events') {
            if (fixture.errorOn === 'raid_events') {
              return Promise.resolve({ data: null, error: { message: 'raid_events boom' } }).then(resolve)
            }
            const rows = (fixture.raidEvents ?? [])
              .filter(e => e.guild_id === filterValue('guild_id') && e.raid_date === filterValue('raid_date'))
              .map(e => ({ id: e.id, raid_team_id: e.raid_team_id }))
            return Promise.resolve({ data: rows, error: null }).then(resolve)
          }
          if (table === 'raid_team_members') {
            const rows = (fixture.teamMembers ?? []).filter(m => m.guild_id === filterValue('guild_id'))
            return Promise.resolve({ data: rows, error: null }).then(resolve)
          }
          if (table === 'loot_history') {
            return Promise.resolve({ data: fixture.existingUnmatched ?? [], error: null }).then(resolve)
          }
          if (table === 'expansions') {
            if (fixture.errorOn === 'expansions') {
              return Promise.resolve({ data: null, error: { message: 'expansions boom' } }).then(resolve)
            }
            const guildIdFilter = call.filters.find(([col]) => col === 'guild_id')?.[1]
            const rows = fixture.expansions.filter(e => e.guild_id === guildIdFilter)
            return Promise.resolve({ data: rows, error: null }).then(resolve)
          }
          if (table === 'raid_tiers') {
            if (fixture.errorOn === 'raid_tiers') {
              return Promise.resolve({ data: null, error: { message: 'raid_tiers boom' } }).then(resolve)
            }
            const expansionIdsFilter = (call.filters.find(([col]) => col === 'expansion_id')?.[1] ?? []) as string[]
            const rows = fixture.tiers.filter(t => expansionIdsFilter.includes(t.expansion_id))
            return Promise.resolve({ data: rows, error: null }).then(resolve)
          }
          if (table === 'loot_items') {
            if (fixture.errorOn === 'loot_items') {
              return Promise.resolve({ data: null, error: { message: 'loot_items boom' } }).then(resolve)
            }
            const tierIdsFilter = (call.filters.find(([col]) => col === 'raid_tier_id')?.[1] ?? []) as string[]
            const wowheadEntry = call.filters.find(([col]) => col === 'wowhead_id')
            // No wowhead_id filter: the GH #307 boss-roster query for the candidate tiers.
            const rows = fixture.items.filter(item =>
              tierIdsFilter.includes(item.raid_tier_id) && (!wowheadEntry || item.wowhead_id === wowheadEntry[1])
            )
            return Promise.resolve({ data: rows, error: null }).then(resolve)
          }
          if (table === 'character_guild_memberships') {
            return Promise.resolve({ data: fixture.characters ?? [], error: null }).then(resolve)
          }
          return Promise.resolve({ data: null, error: null }).then(resolve)
        },
      }
      return builder
    },
  }
  return { client, calls }
}

/** One guild owning one item under one tier/expansion — the common case. */
function singleItemFixture(item: { id: string; name: string; wowhead_id: number }, guildId = GUILD_ID) {
  return {
    expansions: [{ id: 'exp-1', guild_id: guildId }],
    tiers: [{ id: 'tier-1', expansion_id: 'exp-1' }],
    items: [{ id: item.id, name: item.name, raid_tier_id: 'tier-1', wowhead_id: item.wowhead_id }],
  }
}

function request(body: unknown) {
  return new Request('http://localhost/api/addon/loot-award', {
    method: 'POST',
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0]
}

const lootItemsLookups = (calls: Call[]) => calls.filter(c => c.table === 'loot_items')
const lootHistoryInsert = (calls: Call[]) =>
  calls.find(c => c.table === 'loot_history' && c.filters.some(([col]) => col === '__insert_payload__'))

describe('POST /api/addon/loot-award', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
    vi.mocked(verifyOfficerPermissions).mockResolvedValue({ hasPermission: true } as never)
  })

  it('resolves a Horde Head of Nefarian (19002) to the guild catalog Alliance row (19003)', async () => {
    const { client, calls } = makeClient(singleItemFixture({ id: 'item-19003', name: 'Head of Nefarian', wowhead_id: 19003 }))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19002, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.data.item_name).toBe('Head of Nefarian')

    const insert = lootHistoryInsert(calls)
    const payload = insert?.filters.find(([col]) => col === '__insert_payload__')?.[1] as { loot_item_id: string }
    expect(payload.loot_item_id).toBe('item-19003')

    const wowheadFilters = lootItemsLookups(calls).map(c => c.filters.find(([col]) => col === 'wowhead_id')?.[1])
    expect(wowheadFilters).toEqual([19002, 19003])
  })

  it('resolves a Horde Head of Onyxia (18422) to the guild catalog Alliance row (18423)', async () => {
    const { client, calls } = makeClient(singleItemFixture({ id: 'item-18423', name: 'Head of Onyxia', wowhead_id: 18423 }))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 18422, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.data.item_name).toBe('Head of Onyxia')
    const insert = lootHistoryInsert(calls)
    const payload = insert?.filters.find(([col]) => col === '__insert_payload__')?.[1] as { loot_item_id: string }
    expect(payload.loot_item_id).toBe('item-18423')
  })

  it('prefers the exact id after one lookup when the guild owns both the Horde and Alliance rows', async () => {
    const { client, calls } = makeClient({
      expansions: [{ id: 'exp-1', guild_id: GUILD_ID }],
      tiers: [{ id: 'tier-a', expansion_id: 'exp-1' }, { id: 'tier-h', expansion_id: 'exp-1' }],
      items: [
        { id: 'item-19003', name: 'Alliance', raid_tier_id: 'tier-a', wowhead_id: 19003 },
        { id: 'item-19002', name: 'Horde', raid_tier_id: 'tier-h', wowhead_id: 19002 },
      ],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19002, character_name: 'Thrall' }))
    expect(res.status).toBe(200)
    const insert = lootHistoryInsert(calls)
    const payload = insert?.filters.find(([col]) => col === '__insert_payload__')?.[1] as { loot_item_id: string }
    expect(payload.loot_item_id).toBe('item-19002')
    expect(lootItemsLookups(calls)).toHaveLength(1)
  })

  it('makes one loot_items lookup for a non-alias id', async () => {
    const { client, calls } = makeClient(singleItemFixture({ id: 'item-19003', name: 'Head of Nefarian', wowhead_id: 19003 }))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall' }))
    expect(res.status).toBe(200)
    expect(lootItemsLookups(calls)).toHaveLength(1)
  })

  it('returns 404 for an unknown wowhead_id, naming it, with no loot_history insert', async () => {
    const { client, calls } = makeClient({
      expansions: [{ id: 'exp-1', guild_id: GUILD_ID }],
      tiers: [{ id: 'tier-1', expansion_id: 'exp-1' }],
      items: [],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 99999, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error).toContain('99999')
    expect(lootItemsLookups(calls)).toHaveLength(1)
    expect(lootHistoryInsert(calls)).toBeUndefined()
  })

  it('SCOPE-01: never awards another guild row, even when it is the first (and only) match for the id', async () => {
    // guild-2 owns the Alliance catalog row under its own expansion/tier; guild-1 has none.
    const { client, calls } = makeClient({
      expansions: [{ id: 'exp-2', guild_id: OTHER_GUILD_ID }],
      tiers: [{ id: 'tier-2', expansion_id: 'exp-2' }],
      items: [{ id: 'other-guild-item', name: 'Head of Nefarian', raid_tier_id: 'tier-2', wowhead_id: 19003 }],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19002, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(lootHistoryInsert(calls)).toBeUndefined()
    expect(body.error).toContain('19002')
    // The requesting guild has no expansions of its own, so the scoped
    // lookup must resolve to "no rows" without ever querying loot_items —
    // proving guild-2's tier id never reached that query.
    expect(lootItemsLookups(calls)).toHaveLength(0)
  })

  it('SCOPE-01: another guild tier id never reaches the loot_items query even when both guilds have data', async () => {
    const { client, calls } = makeClient({
      expansions: [{ id: 'exp-1', guild_id: GUILD_ID }, { id: 'exp-2', guild_id: OTHER_GUILD_ID }],
      tiers: [{ id: 'tier-1', expansion_id: 'exp-1' }, { id: 'tier-2', expansion_id: 'exp-2' }],
      items: [{ id: 'other-guild-item', name: 'Head of Nefarian', raid_tier_id: 'tier-2', wowhead_id: 19003 }],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19002, character_name: 'Thrall' }))
    expect(res.status).toBe(404)

    const raidTiersCall = calls.find(c => c.table === 'raid_tiers')
    expect(raidTiersCall?.filters).toEqual([['expansion_id', ['exp-1']]])
    for (const call of lootItemsLookups(calls)) {
      const tierFilter = call.filters.find(([col]) => col === 'raid_tier_id')?.[1]
      expect(tierFilter).toEqual(['tier-1'])
    }
  })

  it('returns a 500 distinct from the 404 no-match case when the guild-scope lookup query errors', async () => {
    const { client, calls } = makeClient({
      expansions: [{ id: 'exp-1', guild_id: GUILD_ID }],
      tiers: [{ id: 'tier-1', expansion_id: 'exp-1' }],
      items: [],
      errorOn: 'loot_items',
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19002, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body.error).not.toContain('No loot item found')
    expect(lootHistoryInsert(calls)).toBeUndefined()
  })

  it('GH #294: the insert payload carries raid_tier_id and expansion_id and matches buildAddonAwardRow', async () => {
    const { client, calls } = makeClient(singleItemFixture({ id: 'item-19003', name: 'Head of Nefarian', wowhead_id: 19003 }))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({
      guild_id: GUILD_ID,
      wowhead_id: 19003,
      character_name: 'Thrall',
      awarded_date: '2026-09-20',
    }))
    expect(res.status).toBe(200)

    const insert = lootHistoryInsert(calls)
    const payload = insert?.filters.find(([col]) => col === '__insert_payload__')?.[1] as {
      raid_tier_id: string
      expansion_id: string
    }
    expect(payload.raid_tier_id).toBe('tier-1')
    expect(payload.expansion_id).toBe('exp-1')
    expect(payload).toEqual(
      buildAddonAwardRow({
        guildId: GUILD_ID,
        item: { id: 'item-19003', raid_tier_id: 'tier-1', expansion_id: 'exp-1' },
        characterId: null,
        characterName: 'Thrall',
        awardedDate: '2026-09-20',
        awardedBy: 'user-1',
        notes: undefined,
        bossName: undefined,
        today: '2026-09-20',
      })
    )
  })

  it('GH #294: records the active expansion tier and expansion id when the guild owns the item under two expansions', async () => {
    const { client, calls } = makeClient({
      activeExpansionId: 'exp-active',
      expansions: [{ id: 'exp-old', guild_id: GUILD_ID }, { id: 'exp-active', guild_id: GUILD_ID }],
      tiers: [{ id: 'tier-old', expansion_id: 'exp-old' }, { id: 'tier-active', expansion_id: 'exp-active' }],
      items: [
        { id: 'item-old', name: 'Head of Nefarian', raid_tier_id: 'tier-old', wowhead_id: 19003 },
        { id: 'item-active', name: 'Head of Nefarian', raid_tier_id: 'tier-active', wowhead_id: 19003 },
      ],
    })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall' }))
    expect(res.status).toBe(200)

    const insert = lootHistoryInsert(calls)
    const payload = insert?.filters.find(([col]) => col === '__insert_payload__')?.[1] as {
      loot_item_id: string
      raid_tier_id: string
      expansion_id: string
    }
    expect(payload.loot_item_id).toBe('item-active')
    expect(payload.raid_tier_id).toBe('tier-active')
    expect(payload.expansion_id).toBe('exp-active')
  })

  it('returns a 500 when the expansions query errors, not a false 404', async () => {
    const { client } = makeClient({ expansions: [], tiers: [], items: [], errorOn: 'expansions' })
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall' }))
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body.error).not.toContain('No loot item found')
  })

  describe('GH #307 / #319: multi-tier items follow the award boss, then the live raid name', () => {
    function aqFixture(): Fixture {
      return {
        activeExpansionId: 'exp-classic',
        expansions: [{ id: 'exp-classic', guild_id: GUILD_ID }],
        tiers: [
          { id: 'tier-a-aq20', expansion_id: 'exp-classic', name: "Ruins of Ahn'Qiraj" },
          { id: 'tier-b-aq40', expansion_id: 'exp-classic', name: "Temple of Ahn'Qiraj" },
        ],
        items: [
          { id: 'aq40-20727', name: 'Formula', raid_tier_id: 'tier-b-aq40', wowhead_id: 20727, boss_name: 'Shared Boss Loot' },
          { id: 'aq20-20727', name: 'Formula', raid_tier_id: 'tier-a-aq20', wowhead_id: 20727, boss_name: 'Shared Boss Loot' },
          { id: 'aq40-cthun', name: "C'Thun drop", raid_tier_id: 'tier-b-aq40', wowhead_id: 21221, boss_name: "C'Thun" },
          { id: 'aq20-ossirian', name: 'Ossirian drop', raid_tier_id: 'tier-a-aq20', wowhead_id: 21220, boss_name: 'Ossirian the Unscarred' },
        ],
      }
    }

    const insertPayload = (calls: Call[]) =>
      lootHistoryInsert(calls)?.filters.find(([col]) => col === '__insert_payload__')?.[1] as {
        loot_item_id: string
        raid_tier_id: string
      }

    it("files 20727 with boss C'Thun under Temple of Ahn'Qiraj", async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall', boss_name: "C'Thun" }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq40-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-b-aq40')
    })

    it("files 20727 with boss 'Shared Boss Loot' under the fallback tier (AQ20)", async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall', boss_name: 'Shared Boss Loot' }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq20-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-a-aq20')
    })

    // regression for #319: the addon's boss is the cached group label, so
    // the live instance name the companion forwards has to pick the tier.
    it("files 20727 with boss 'Shared Boss Loot' and raid_name \"Ahn'Qiraj Temple\" under AQ40 via the instance name map", async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({
        guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall',
        boss_name: 'Shared Boss Loot', raid_name: "Ahn'Qiraj Temple",
      }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq40-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-b-aq40')
    })

    it("files 20727 with boss 'Shared Boss Loot' and raid_name \"Ruins of Ahn'Qiraj\" under AQ20 via the tier's own name", async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({
        guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall',
        boss_name: 'Shared Boss Loot', raid_name: "Ruins of Ahn'Qiraj",
      }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq20-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-a-aq20')
    })

    it("files 20727 with boss C'Thun and raid_name \"Ruins of Ahn'Qiraj\" under AQ40: the boss wins over the raid", async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({
        guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall',
        boss_name: "C'Thun", raid_name: "Ruins of Ahn'Qiraj",
      }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq40-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-b-aq40')
    })

    it('ignores a non-string raid_name and files under the fallback tier with 200', async () => {
      const { client, calls } = makeClient(aqFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({
        guild_id: GUILD_ID, wowhead_id: 20727, character_name: 'Thrall',
        boss_name: 'Shared Boss Loot', raid_name: 42,
      }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).loot_item_id).toBe('aq20-20727')
      expect(insertPayload(calls).raid_tier_id).toBe('tier-a-aq20')
    })
  })

  describe('GH #295: raid night linking and re-sends', () => {
    const DATE = '2026-09-20'
    const thrall = [{ character_id: 'char-1', characters: { id: 'char-1', name: 'Thrall' } }]

    function nightFixture(extra: Partial<Fixture> = {}): Fixture {
      return {
        ...singleItemFixture({ id: 'item-19003', name: 'Head of Nefarian', wowhead_id: 19003 }),
        characters: thrall,
        raidEvents: [
          // Another guild's night on the same date comes first: it must never be picked.
          { id: 'ev-other-guild', guild_id: OTHER_GUILD_ID, raid_date: DATE, raid_team_id: null },
          { id: 'ev-mine', guild_id: GUILD_ID, raid_date: DATE, raid_team_id: null },
        ],
        ...extra,
      }
    }

    const insertPayload = (calls: Call[]) =>
      lootHistoryInsert(calls)?.filters.find(([col]) => col === '__insert_payload__')?.[1] as { raid_event_id: string | null }

    it("links to the guild's own night for awarded_date, never another guild's night on the same date", async () => {
      const { client, calls } = makeClient(nightFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(insertPayload(calls).raid_event_id).toBe('ev-mine')
      expect(body.data).toMatchObject({ id: 'hist-1', raid_event_id: 'ev-mine', raid_night: 'linked', already_recorded: false })
      const nightQuery = calls.find(c => c.table === 'raid_events')
      expect(nightQuery?.filters).toEqual([['guild_id', GUILD_ID], ['raid_date', DATE]])
      expect(calls.some(c => c.table === 'raid_events' && c.filters.some(([col]) => col === '__insert_payload__'))).toBe(false)
    })

    it('recomputes BLP for the item and announces with the night when linked and inserted', async () => {
      const { client } = makeClient(nightFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))

      expect(recomputeBlpForItems).toHaveBeenCalledWith(client, GUILD_ID, ['item-19003'])
      expect(notifyLootAward).toHaveBeenCalledWith(client, GUILD_ID, [
        { itemId: 'item-19003', characterName: 'Thrall', raidEventId: 'ev-mine' },
      ])
      expect(trackEvent).toHaveBeenCalledTimes(1)
      expect(evaluateGuildFunnel).toHaveBeenCalledTimes(1)
    })

    it('saves unlinked with 200 and no BLP recompute when the guild has no night that date', async () => {
      const { client, calls } = makeClient(nightFixture({ raidEvents: [] }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(insertPayload(calls).raid_event_id).toBeNull()
      expect(body.data).toMatchObject({ raid_event_id: null, raid_night: 'no_raid_night', already_recorded: false })
      expect(recomputeBlpForItems).not.toHaveBeenCalled()
      expect(notifyLootAward).toHaveBeenCalledWith(client, GUILD_ID, [
        { itemId: 'item-19003', characterName: 'Thrall', raidEventId: null },
      ])
    })

    it("saves unlinked with no raid_events query when awarded_date is absent (never matches the server's today)", async () => {
      const { client, calls } = makeClient(nightFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(insertPayload(calls).raid_event_id).toBeNull()
      expect(body.data.raid_night).toBe('no_date')
      expect(calls.some(c => c.table === 'raid_events')).toBe(false)
    })

    it("uses the raider's team night in a team guild", async () => {
      const { client, calls } = makeClient(nightFixture({
        raidEvents: [
          { id: 'ev-team-a', guild_id: GUILD_ID, raid_date: DATE, raid_team_id: 'team-a' },
          { id: 'ev-team-b', guild_id: GUILD_ID, raid_date: DATE, raid_team_id: 'team-b' },
        ],
        teamMembers: [
          { guild_id: GUILD_ID, character_id: 'char-1', raid_team_id: 'team-b' },
          { guild_id: GUILD_ID, character_id: 'char-2', raid_team_id: 'team-a' },
        ],
      }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'thrall', awarded_date: DATE }))
      expect(res.status).toBe(200)
      expect(insertPayload(calls).raid_event_id).toBe('ev-team-b')
    })

    it('saves unlinked with 200 and reports the error when the night lookup throws', async () => {
      const { client, calls } = makeClient(nightFixture({ errorOn: 'raid_events' }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(insertPayload(calls).raid_event_id).toBeNull()
      expect(body.data.raid_night).toBe('lookup_failed')
      expect(trackApiError).toHaveBeenCalledWith('unknown', 'POST /api/addon/loot-award', expect.any(Error))
    })

    it('a re-send on the same night returns 200 already_recorded with the existing id and no side effects', async () => {
      const { client } = makeClient(nightFixture({ insertError: { code: '23505', message: 'duplicate key' }, lookupRow: { id: 'hist-old' } }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data).toMatchObject({ id: 'hist-old', raid_event_id: 'ev-mine', already_recorded: true })
      expect(notifyLootAward).not.toHaveBeenCalled()
      expect(trackEvent).not.toHaveBeenCalled()
      expect(evaluateGuildFunnel).not.toHaveBeenCalled()
      expect(recomputeBlpForItems).not.toHaveBeenCalled()
    })

    it('slot locks: a re-send on the same night does not ask for a lock', async () => {
      const { client } = makeClient(nightFixture({ insertError: { code: '23505', message: 'duplicate key' }, lookupRow: { id: 'hist-old' } }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(body.data.already_recorded).toBe(true)
      expect(lockAwardedSlots).not.toHaveBeenCalled()
    })

    it('an unmatched name already on the night is already_recorded with no insert', async () => {
      const { client, calls } = makeClient(nightFixture({
        characters: [],
        existingUnmatched: [{ id: 'hist-name', character_name: 'Pugrogue' }],
      }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'pugrogue', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data).toMatchObject({ id: 'hist-name', already_recorded: true })
      expect(lootHistoryInsert(calls)).toBeUndefined()
    })

    it('a non-duplicate insert error still returns 500 Failed to record award', async () => {
      const { client } = makeClient(nightFixture({ insertError: { code: '23514', message: 'trigger' } }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Thrall', awarded_date: DATE }))
      const body = await res.json()

      expect(res.status).toBe(500)
      expect(body.error).toBe('Failed to record award')
      expect(notifyLootAward).not.toHaveBeenCalled()
    })

    describe('FU-1 of #331, #293: optional awarded_at gives the award its addon key', () => {
      const AWARDED_AT = '2026-09-20T20:00:00Z'
      const bindingsFixture = (extra: Partial<Fixture> = {}) =>
        nightFixture({ items: [{ id: 'item-20928', name: 'Qiraji Bindings of Command', raid_tier_id: 'tier-1', wowhead_id: 20928 }], ...extra })
      const fullPayload = (calls: Call[]) =>
        lootHistoryInsert(calls)?.filters.find(([col]) => col === '__insert_payload__')?.[1] as Record<string, unknown>
      const keyLookups = (calls: Call[]) =>
        calls.filter(c => c.table === 'loot_history' && c.filters.some(([col]) => col === 'source_award_key'))

      it('L1 a valid awarded_at writes the same key the export-string import builds for that award', async () => {
        const { client, calls } = makeClient(bindingsFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE, awarded_at: AWARDED_AT }))
        expect(res.status).toBe(200)

        const expected = addonAwardKey({ awardedAt: AWARDED_AT, wowheadId: 20928, characterName: 'Thrall' })
        expect(expected).toBe('addon:2026-09-20T20:00:00Z:20928:thrall')
        expect(fullPayload(calls).source_award_key).toBe(expected)
        expect(fullPayload(calls).award_copy).toBe(1)
      })

      it('L2 an already recorded key returns 200 already_recorded with the existing id and no side effects', async () => {
        const { client, calls } = makeClient(bindingsFixture({ lookupRow: { id: 'hist-keyed' } }))
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE, awarded_at: AWARDED_AT }))
        const body = await res.json()

        expect(res.status).toBe(200)
        expect(body.data).toMatchObject({ id: 'hist-keyed', already_recorded: true })
        expect(lootHistoryInsert(calls)).toBeUndefined()
        expect(keyLookups(calls)).toHaveLength(1)
        expect(notifyLootAward).not.toHaveBeenCalled()
        expect(trackEvent).not.toHaveBeenCalled()
        expect(evaluateGuildFunnel).not.toHaveBeenCalled()
        expect(recomputeBlpForItems).not.toHaveBeenCalled()
      })

      it('L3 a malformed awarded_at is ignored: no key, and a 23505 re-send is already_recorded as today', async () => {
        for (const awarded_at of ['yesterday', 1758398400]) {
          vi.clearAllMocks()
          vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
          vi.mocked(verifyOfficerPermissions).mockResolvedValue({ hasPermission: true } as never)
          const { client, calls } = makeClient(bindingsFixture({ insertError: { code: '23505', message: 'duplicate key' }, lookupRow: { id: 'hist-old' } }))
          vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

          const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE, awarded_at }))
          const body = await res.json()

          expect(res.status).toBe(200)
          expect(fullPayload(calls)).not.toHaveProperty('source_award_key')
          expect(keyLookups(calls)).toHaveLength(0)
          expect(body.data).toMatchObject({ id: 'hist-old', already_recorded: true })
        }
      })

      it('L4 without awarded_at the payload carries no key or copy and runs no key lookup', async () => {
        const { client, calls } = makeClient(bindingsFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE }))
        expect(res.status).toBe(200)
        expect(fullPayload(calls)).not.toHaveProperty('source_award_key')
        expect(fullPayload(calls)).not.toHaveProperty('award_copy')
        expect(keyLookups(calls)).toHaveLength(0)
      })
    })

    describe('FU-C of 261001-tv5: optional award_id keys the award by the addon award id', () => {
      const AWARDED_AT = '2026-09-20T20:00:00Z'
      const AWARD_ID = '2026-09-20T20:00:00Z-1-a1b2c3'
      const ADDON2_KEY = 'addon2:2026-09-20T20:00:00Z-1-a1b2c3:20928:thrall'
      const LEGACY_KEY = 'addon:2026-09-20T20:00:00Z:20928:thrall'
      const bindingsFixture = (extra: Partial<Fixture> = {}) =>
        nightFixture({ items: [{ id: 'item-20928', name: 'Qiraji Bindings of Command', raid_tier_id: 'tier-1', wowhead_id: 20928 }], ...extra })
      const fullPayload = (calls: Call[]) =>
        lootHistoryInsert(calls)?.filters.find(([col]) => col === '__insert_payload__')?.[1] as Record<string, unknown>
      const keyLookupValues = (calls: Call[]) =>
        calls
          .filter(c => c.table === 'loot_history')
          .flatMap(c => c.filters.filter(([col]) => col === 'source_award_key').map(([, val]) => val))

      it('L5 award_id with awarded_at writes the addon2 key and the key lookup includes the legacy key', async () => {
        const { client, calls } = makeClient(bindingsFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({
          guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE,
          awarded_at: AWARDED_AT, award_id: AWARD_ID,
        }))
        expect(res.status).toBe(200)
        expect(fullPayload(calls).source_award_key).toBe(ADDON2_KEY)
        expect(keyLookupValues(calls)).toEqual([[ADDON2_KEY, LEGACY_KEY]])
      })

      it('L6 a malformed award_id falls back to the awarded_at key and still returns 200', async () => {
        const { client, calls } = makeClient(bindingsFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({
          guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE,
          awarded_at: AWARDED_AT, award_id: 'x y',
        }))
        expect(res.status).toBe(200)
        expect(fullPayload(calls).source_award_key).toBe(LEGACY_KEY)
        expect(keyLookupValues(calls)).toEqual([LEGACY_KEY])
      })

      it('L7 award_id without awarded_at uses the addon2 key with no alternates', async () => {
        const { client, calls } = makeClient(bindingsFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({
          guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE, award_id: AWARD_ID,
        }))
        expect(res.status).toBe(200)
        expect(fullPayload(calls).source_award_key).toBe(ADDON2_KEY)
        expect(keyLookupValues(calls)).toEqual([ADDON2_KEY])
      })

      it('L5b a re-send already stored under the legacy key is already_recorded with no side effects', async () => {
        const { client, calls } = makeClient(bindingsFixture({ lookupRow: { id: 'hist-legacy' } }))
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(request({
          guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', awarded_date: DATE,
          awarded_at: AWARDED_AT, award_id: AWARD_ID,
        }))
        const body = await res.json()
        expect(res.status).toBe(200)
        expect(body.data).toMatchObject({ id: 'hist-legacy', already_recorded: true })
        expect(lootHistoryInsert(calls)).toBeUndefined()
        expect(notifyLootAward).not.toHaveBeenCalled()
        expect(recomputeBlpForItems).not.toHaveBeenCalled()
      })
    })
  })

  describe('GH #355: raid night in the guild time zone', () => {
    const thrall = [{ character_id: 'char-1', characters: { id: 'char-1', name: 'Thrall' } }]
    const NIGHT_1013 = { id: 'ev-1013', guild_id: GUILD_ID, raid_date: '2026-10-13', raid_team_id: null }
    const NIGHT_1014 = { id: 'ev-1014', guild_id: GUILD_ID, raid_date: '2026-10-14', raid_team_id: null }

    function zoneFixture(extra: Partial<Fixture> = {}): Fixture {
      return {
        ...singleItemFixture({ id: 'item-20928', name: 'Qiraji Bindings of Command', wowhead_id: 20928 }),
        characters: thrall,
        raidEvents: [NIGHT_1013, NIGHT_1014],
        raidTimeZone: 'America/New_York',
        ...extra,
      }
    }

    const payloadOf = (calls: Call[]) =>
      lootHistoryInsert(calls)?.filters.find(([col]) => col === '__insert_payload__')?.[1] as Record<string, unknown>
    const award = (extra: Record<string, unknown>) =>
      request({ guild_id: GUILD_ID, wowhead_id: 20928, character_name: 'Thrall', ...extra })
    const zoneReads = (calls: Call[]) =>
      calls.filter(c => c.table === 'guilds' && c.columns?.includes('timezone'))

    it('Z1 a 22:30 EDT award links the evening night, not the next UTC date', async () => {
      const { client, calls } = makeClient(zoneFixture())
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: '2026-10-14T02:30:00Z' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data).toMatchObject({ raid_event_id: 'ev-1013', raid_night: 'linked' })
      expect(payloadOf(calls)).toMatchObject({ raid_event_id: 'ev-1013', awarded_date: '2026-10-13' })
      expect(payloadOf(calls).source_award_key).toBe(
        addonAwardKey({ awardedAt: '2026-10-14T02:30:00Z', wowheadId: 20928, characterName: 'Thrall' }),
      )
    })

    it('Z2 the 06:00 local rollover splits Berlin awards between nights', async () => {
      for (const [awardedAt, eventId] of [
        ['2026-10-14T03:59:00Z', 'ev-1013'],
        ['2026-10-14T04:00:00Z', 'ev-1014'],
      ]) {
        vi.clearAllMocks()
        vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
        vi.mocked(verifyOfficerPermissions).mockResolvedValue({ hasPermission: true } as never)
        const { client } = makeClient(zoneFixture({ raidTimeZone: 'Europe/Berlin' }))
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: awardedAt }))
        const body = await res.json()

        expect(res.status).toBe(200)
        expect(body.data.raid_event_id).toBe(eventId)
      }
    })

    it('Z3 with only the UTC-dated night present, links it and stores that date (legacy fallback)', async () => {
      const { client, calls } = makeClient(zoneFixture({ raidEvents: [NIGHT_1014] }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: '2026-10-14T02:30:00Z' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data).toMatchObject({ raid_event_id: 'ev-1014', raid_night: 'linked' })
      expect(payloadOf(calls)).toMatchObject({ raid_event_id: 'ev-1014', awarded_date: '2026-10-14' })
    })

    it('Z4 with no nights saves unlinked under the zoned date', async () => {
      const { client, calls } = makeClient(zoneFixture({ raidEvents: [] }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: '2026-10-14T02:30:00Z' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data).toMatchObject({ raid_event_id: null, raid_night: 'no_raid_night' })
      expect(payloadOf(calls)).toMatchObject({ raid_event_id: null, awarded_date: '2026-10-13' })
    })

    it('Z5 a missing or malformed awarded_at reads no time zone and uses awarded_date', async () => {
      for (const extra of [{}, { awarded_at: 'yesterday' }, { awarded_at: 1758398400 }, { awarded_at: '2026-10-14T02:30:00' }]) {
        vi.clearAllMocks()
        vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
        vi.mocked(verifyOfficerPermissions).mockResolvedValue({ hasPermission: true } as never)
        const { client, calls } = makeClient(zoneFixture())
        vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

        const res = await POST(award({ awarded_date: '2026-10-14', ...extra }))
        const body = await res.json()

        expect(res.status).toBe(200)
        expect(zoneReads(calls)).toHaveLength(0)
        expect(body.data.raid_event_id).toBe('ev-1014')
        expect(payloadOf(calls).awarded_date).toBe('2026-10-14')
      }
    })

    it('Z6 a failed time zone read carries on with the UTC date and tracks the error', async () => {
      const { client, calls } = makeClient(zoneFixture({ raidTimeZoneError: true }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)
      vi.spyOn(console, 'error').mockImplementation(() => {})

      const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: '2026-10-14T02:30:00Z' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(zoneReads(calls)).toHaveLength(1)
      expect(body.data.raid_event_id).toBe('ev-1014')
      expect(payloadOf(calls).awarded_date).toBe('2026-10-14')
      expect(trackApiError).toHaveBeenCalled()
    })

    it('Z7 a guild with no active expansion time zone behaves like America/New_York', async () => {
      const { client, calls } = makeClient(zoneFixture({ raidTimeZone: null }))
      vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

      const res = await POST(award({ awarded_date: '2026-10-14', awarded_at: '2026-10-14T02:30:00Z' }))
      const body = await res.json()

      expect(res.status).toBe(200)
      expect(body.data.raid_event_id).toBe('ev-1013')
      expect(payloadOf(calls).awarded_date).toBe('2026-10-13')
    })
  })
})

describe('POST /api/addon/loot-award slot locks (quick task 261028-0gx)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAuthenticatedUser).mockResolvedValue({ user: { id: 'user-1' }, error: null } as never)
    vi.mocked(verifyOfficerPermissions).mockResolvedValue({ hasPermission: true } as never)
  })

  it('an inserted award asks for one lock with no reason', async () => {
    const { client } = makeClient(singleItemFixture({ id: 'item-19003', name: 'Head of Nefarian', wowhead_id: 19003 }))
    vi.mocked(createServiceRoleClient).mockReturnValue(client as never)

    const res = await POST(request({ guild_id: GUILD_ID, wowhead_id: 19003, character_name: 'Test Raider' }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(lockAwardedSlots).toHaveBeenCalledTimes(1)
    expect(lockAwardedSlots).toHaveBeenCalledWith(expect.anything(), GUILD_ID, [{ lootHistoryId: body.data.id, reason: null }])
  })
})
