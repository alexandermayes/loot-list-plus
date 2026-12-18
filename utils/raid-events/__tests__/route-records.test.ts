// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { findOrCreateTeamEvent, routeRecordsToTeamEvents } from '../team-routing'

interface EventRow {
  id: string
  guild_id: string
  raid_date: string
  raid_team_id: string | null
  raid_tier_id: string | null
  is_bonus: boolean
  notes: string | null
}

interface Fixture {
  raidEvents: Array<Partial<EventRow> & { id: string; raid_date: string; raid_team_id: string | null }>
  teamMembers: Array<{ character_id: string; raid_team_id: string }>
}

type Filter = ['eq' | 'is' | 'in', string, unknown]

/**
 * In-memory fake for raid_events and raid_team_members. Inserts are appended,
 * so a later lookup in the same call sees an event routing just created.
 */
function makeService(fixture: Fixture) {
  const events: EventRow[] = fixture.raidEvents.map(e => ({
    guild_id: GUILD,
    raid_tier_id: null,
    is_bonus: false,
    notes: null,
    ...e,
  }))
  const inserts: Array<Record<string, unknown>> = []
  let nextId = 1

  const client = {
    from(table: string) {
      const filters: Filter[] = []
      let insertPayload: Record<string, unknown> | null = null

      const matches = () =>
        events.filter(e =>
          filters.every(([kind, col, val]) => {
            const actual = (e as unknown as Record<string, unknown>)[col]
            if (kind === 'in') return (val as unknown[]).includes(actual)
            return actual === val
          }),
        )

      const resolveMany = () => {
        if (table === 'raid_team_members') {
          return { data: fixture.teamMembers.map(m => ({ ...m, guild_id: GUILD })), error: null }
        }
        return { data: matches(), error: null }
      }

      const resolveOne = () => {
        if (insertPayload) {
          const created: EventRow = {
            id: `created-${nextId++}`,
            guild_id: insertPayload.guild_id as string,
            raid_date: insertPayload.raid_date as string,
            raid_team_id: (insertPayload.raid_team_id as string | null) ?? null,
            raid_tier_id: (insertPayload.raid_tier_id as string | null) ?? null,
            is_bonus: insertPayload.is_bonus === true,
            notes: (insertPayload.notes as string | null) ?? null,
          }
          events.push(created)
          return { data: created, error: null }
        }
        return { data: matches()[0] ?? null, error: null }
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {
        select: () => builder,
        insert: (payload: Record<string, unknown>) => {
          insertPayload = payload
          inserts.push(payload)
          return builder
        },
        eq: (col: string, val: unknown) => { filters.push(['eq', col, val]); return builder },
        is: (col: string, val: unknown) => { filters.push(['is', col, val]); return builder },
        in: (col: string, val: unknown) => { filters.push(['in', col, val]); return builder },
        limit: () => builder,
        maybeSingle: () => Promise.resolve(resolveOne()),
        single: () => Promise.resolve(resolveOne()),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(resolveMany()).then(resolve),
      }
      return builder
    },
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { service: client as any, events, inserts }
}

const GUILD = 'guild-1'
const THURSDAY = '2026-12-17'
const TEAM_A = 'team-a'
const TEAM_B = 'team-b'

describe('findOrCreateTeamEvent', () => {
  it('creates a plain event when there is no bonus source', async () => {
    const { service, inserts } = makeService({ raidEvents: [], teamMembers: [] })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_A)

    expect(id).toBe('created-1')
    expect(inserts).toEqual([
      { guild_id: GUILD, raid_date: THURSDAY, raid_team_id: TEAM_A, raid_tier_id: null },
    ])
  })

  it('creates a bonus event with the notes of a bonus source', async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, raid_tier_id: 'tier-1', is_bonus: true }],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: 'Alt run' })

    expect(id).toBe('created-1')
    expect(inserts).toEqual([
      {
        guild_id: GUILD,
        raid_date: THURSDAY,
        raid_team_id: TEAM_B,
        raid_tier_id: 'tier-1',
        is_bonus: true,
        notes: 'Alt run',
      },
    ])
  })

  it("picks the team's bonus event over its scheduled event for a bonus source", async () => {
    const { service, inserts } = makeService({
      raidEvents: [
        { id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B },
        { id: 'bonus-b', raid_date: THURSDAY, raid_team_id: TEAM_B, is_bonus: true },
      ],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: null })

    expect(id).toBe('bonus-b')
    expect(inserts).toEqual([])
  })

  it("uses the team's existing event when it has no bonus event that date", async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B }],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: null })

    expect(id).toBe('scheduled-b')
    expect(inserts).toEqual([])
  })
})

describe('routeRecordsToTeamEvents', () => {
  it('leaves records alone in a guild with no raid teams', async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'night', raid_date: THURSDAY, raid_team_id: null }],
      teamMembers: [],
    })
    const records = [{ raid_event_id: 'night', character_id: 'char-1' }]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records[0].raid_event_id).toBe('night')
    expect(inserts).toEqual([])
  })

  it("moves a mark made on another team's bonus day to a bonus day for the raider's own team", async () => {
    const { service, events, inserts } = makeService({
      raidEvents: [
        { id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, raid_tier_id: 'tier-1', is_bonus: true, notes: 'Thursday run' },
      ],
      teamMembers: [
        { character_id: 'char-a', raid_team_id: TEAM_A },
        { character_id: 'char-b1', raid_team_id: TEAM_B },
        { character_id: 'char-b2', raid_team_id: TEAM_B },
      ],
    })
    const records = [
      { raid_event_id: 'bonus-a', character_id: 'char-a' },
      { raid_event_id: 'bonus-a', character_id: 'char-b1' },
      { raid_event_id: 'bonus-a', character_id: 'char-b2' },
    ]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records.map(r => r.raid_event_id)).toEqual(['bonus-a', 'created-1', 'created-1'])
    expect(inserts).toHaveLength(1)
    const created = events.find(e => e.id === 'created-1')
    expect(created).toMatchObject({
      raid_date: THURSDAY,
      raid_team_id: TEAM_B,
      raid_tier_id: 'tier-1',
      is_bonus: true,
      notes: 'Thursday run',
    })
  })

  it('moves a mark made on a bonus day with no team to a bonus day for the team', async () => {
    const { service, events } = makeService({
      raidEvents: [{ id: 'bonus-none', raid_date: THURSDAY, raid_team_id: null, is_bonus: true }],
      teamMembers: [{ character_id: 'char-b1', raid_team_id: TEAM_B }],
    })
    const records = [{ raid_event_id: 'bonus-none', character_id: 'char-b1' }]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records[0].raid_event_id).toBe('created-1')
    expect(events.find(e => e.id === 'created-1')).toMatchObject({ raid_team_id: TEAM_B, is_bonus: true })
  })

  it("keeps a mark on the team's own bonus day when the team also has a scheduled raid that date", async () => {
    const { service, inserts } = makeService({
      raidEvents: [
        { id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B },
        { id: 'bonus-b', raid_date: THURSDAY, raid_team_id: TEAM_B, is_bonus: true },
      ],
      teamMembers: [{ character_id: 'char-b1', raid_team_id: TEAM_B }],
    })
    const records = [{ raid_event_id: 'bonus-b', character_id: 'char-b1' }]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records[0].raid_event_id).toBe('bonus-b')
    expect(inserts).toEqual([])
  })

  it("moves a mark made on another team's scheduled raid to a plain event for the raider's team", async () => {
    const { service, events } = makeService({
      raidEvents: [{ id: 'scheduled-a', raid_date: THURSDAY, raid_team_id: TEAM_A }],
      teamMembers: [{ character_id: 'char-b1', raid_team_id: TEAM_B }],
    })
    const records = [{ raid_event_id: 'scheduled-a', character_id: 'char-b1' }]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records[0].raid_event_id).toBe('created-1')
    expect(events.find(e => e.id === 'created-1')).toMatchObject({ raid_team_id: TEAM_B, is_bonus: false })
  })

  it('leaves a raider on two teams, and a raider on no team, where the officer put them', async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, is_bonus: true }],
      teamMembers: [
        { character_id: 'char-both', raid_team_id: TEAM_A },
        { character_id: 'char-both', raid_team_id: TEAM_B },
      ],
    })
    const records = [
      { raid_event_id: 'bonus-a', character_id: 'char-both' },
      { raid_event_id: 'bonus-a', character_id: 'char-unassigned' },
      { raid_event_id: 'bonus-a', character_id: null },
    ]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records.map(r => r.raid_event_id)).toEqual(['bonus-a', 'bonus-a', 'bonus-a'])
    expect(inserts).toEqual([])
  })
})
