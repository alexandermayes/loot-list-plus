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
  /** Weekdays each team raids on (0 = Sunday). A team left out raids on none. */
  teamDays?: Record<string, number[]>
}

type Filter = ['eq' | 'is' | 'in', string, unknown]

/**
 * In-memory fake for raid_events and raid_team_members. Inserts are appended,
 * so a later lookup in the same call sees an event routing just created. An
 * insert fails like the database does: 23505 for a repeated id, or for a second
 * plain event on one date and team (bonus events are exempt from that index).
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
        if (table === 'raid_teams') {
          const teamId = filters.find(([, col]) => col === 'id')?.[2] as string
          const days = fixture.teamDays?.[teamId] ?? []
          return { data: { raid_days_override: null, schedule_history: [{ days, effective_from: '2026-01-01' }] }, error: null }
        }
        if (table !== 'raid_events') return { data: null, error: null }
        if (insertPayload) {
          const { id, raid_date, raid_team_id, is_bonus } = insertPayload
          const taken = events.some(e =>
            e.id === id ||
            (!is_bonus && !e.is_bonus && e.raid_date === raid_date && e.raid_team_id === raid_team_id))
          if (taken) return { data: null, error: { code: '23505', message: 'duplicate key value' } }
          const created: EventRow = {
            id: (insertPayload.id as string | undefined) ?? `created-${nextId++}`,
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
        order: () => builder,
        range: () => builder,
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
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

  it('creates a bonus event with the notes of a bonus day for every team', async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'bonus-all', raid_date: THURSDAY, raid_team_id: null, raid_tier_id: 'tier-1', is_bonus: true }],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: 'Alt run', raid_team_id: null })

    expect(id).toMatch(UUID)
    expect(inserts).toEqual([
      {
        id,
        guild_id: GUILD,
        raid_date: THURSDAY,
        raid_team_id: TEAM_B,
        raid_tier_id: 'tier-1',
        is_bonus: true,
        notes: 'Alt run',
      },
    ])
  })

  it("creates nothing from another team's bonus day when the team does not raid that day", async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, is_bonus: true }],
      teamMembers: [],
      teamDays: { [TEAM_B]: [2] },
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: null, raid_team_id: TEAM_A })

    expect(id).toBeNull()
    expect(inserts).toEqual([])
  })

  it('creates a plain event from a bonus day when the team was due to raid that day', async () => {
    for (const sourceTeam of [TEAM_A, null]) {
      const { service, inserts } = makeService({
        raidEvents: [{ id: 'bonus', raid_date: THURSDAY, raid_team_id: sourceTeam, is_bonus: true }],
        teamMembers: [],
        teamDays: { [TEAM_B]: [2, 4] },
      })

      const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: 'Run', raid_team_id: sourceTeam })

      expect(id).toBe('created-1')
      expect(inserts).toEqual([
        { guild_id: GUILD, raid_date: THURSDAY, raid_team_id: TEAM_B, raid_tier_id: null },
      ])
    }
  })

  it("picks the team's bonus event over its scheduled event for a bonus source", async () => {
    const { service, inserts } = makeService({
      raidEvents: [
        { id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B },
        { id: 'bonus-b', raid_date: THURSDAY, raid_team_id: TEAM_B, is_bonus: true },
      ],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: null, raid_team_id: TEAM_A })

    expect(id).toBe('bonus-b')
    expect(inserts).toEqual([])
  })

  it("uses the team's existing event when it has no bonus event that date", async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B }],
      teamMembers: [],
    })

    const id = await findOrCreateTeamEvent(service, GUILD, THURSDAY, TEAM_B, { is_bonus: true, notes: null, raid_team_id: TEAM_A })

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

  it("leaves a fill-in's mark on another team's bonus day, so their own team gets no extra raid", async () => {
    const { service, inserts } = makeService({
      raidEvents: [{ id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, is_bonus: true }],
      teamMembers: [
        { character_id: 'char-a', raid_team_id: TEAM_A },
        { character_id: 'char-b1', raid_team_id: TEAM_B },
      ],
      teamDays: { [TEAM_B]: [2] },
    })
    const records = [
      { raid_event_id: 'bonus-a', character_id: 'char-a' },
      { raid_event_id: 'bonus-a', character_id: 'char-b1' },
    ]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records.map(r => r.raid_event_id)).toEqual(['bonus-a', 'bonus-a'])
    expect(inserts).toEqual([])
  })

  it("moves a mark made on another team's bonus day to the raider's own raid that date", async () => {
    const { service, inserts } = makeService({
      raidEvents: [
        { id: 'bonus-a', raid_date: THURSDAY, raid_team_id: TEAM_A, is_bonus: true },
        { id: 'scheduled-b', raid_date: THURSDAY, raid_team_id: TEAM_B },
      ],
      teamMembers: [{ character_id: 'char-b1', raid_team_id: TEAM_B }],
    })
    const records = [{ raid_event_id: 'bonus-a', character_id: 'char-b1' }]

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records[0].raid_event_id).toBe('scheduled-b')
    expect(inserts).toEqual([])
  })

  it('moves marks made on a bonus day for every team to one bonus day per team', async () => {
    const { service, events } = makeService({
      raidEvents: [
        { id: 'bonus-all', raid_date: THURSDAY, raid_team_id: null, raid_tier_id: 'tier-1', is_bonus: true, notes: 'Thursday run' },
      ],
      teamMembers: [
        { character_id: 'char-a', raid_team_id: TEAM_A },
        { character_id: 'char-b1', raid_team_id: TEAM_B },
        { character_id: 'char-b2', raid_team_id: TEAM_B },
      ],
    })
    const records = ['char-a', 'char-b1', 'char-b2'].map(character_id => ({ raid_event_id: 'bonus-all', character_id }))

    await routeRecordsToTeamEvents(service, GUILD, records)

    const teamOf = (id: string) => events.find(e => e.id === id)
    expect(events).toHaveLength(3)
    expect(teamOf(records[0].raid_event_id)).toMatchObject({ raid_team_id: TEAM_A, is_bonus: true, notes: 'Thursday run' })
    expect(teamOf(records[1].raid_event_id)).toMatchObject({ raid_team_id: TEAM_B, is_bonus: true, raid_tier_id: 'tier-1' })
    expect(records[2].raid_event_id).toBe(records[1].raid_event_id)
  })

  it('two saves at once share one new event, on a bonus day and on a scheduled one', async () => {
    for (const is_bonus of [true, false]) {
      const { service, events, inserts } = makeService({
        raidEvents: [{ id: 'source', raid_date: THURSDAY, raid_team_id: is_bonus ? null : TEAM_A, is_bonus }],
        teamMembers: [
          { character_id: 'char-b1', raid_team_id: TEAM_B },
          { character_id: 'char-b2', raid_team_id: TEAM_B },
        ],
      })
      const first = [{ raid_event_id: 'source', character_id: 'char-b1' }]
      const second = [{ raid_event_id: 'source', character_id: 'char-b2' }]

      await Promise.all([
        routeRecordsToTeamEvents(service, GUILD, first),
        routeRecordsToTeamEvents(service, GUILD, second),
      ])

      // Both looked before either wrote, so both tried to insert.
      expect(inserts).toHaveLength(2)
      const teamEvents = events.filter(e => e.raid_team_id === TEAM_B)
      expect(teamEvents).toHaveLength(1)
      expect(first[0].raid_event_id).toBe(teamEvents[0].id)
      expect(second[0].raid_event_id).toBe(teamEvents[0].id)
    }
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

  it('never moves a raider on two teams, whichever raid the officer marked them on (GH #619)', async () => {
    const both = [{ character_id: 'char-both', raid_team_id: TEAM_A }, { character_id: 'char-both', raid_team_id: TEAM_B }]
    const { service, inserts } = makeService({
      raidEvents: [
        { id: 'night-a', raid_date: THURSDAY, raid_team_id: TEAM_A },
        { id: 'night-b', raid_date: THURSDAY, raid_team_id: TEAM_B },
        { id: 'night-c', raid_date: THURSDAY, raid_team_id: 'team-c' },
        { id: 'bonus-all', raid_date: THURSDAY, raid_team_id: null, is_bonus: true },
      ],
      teamMembers: both,
      teamDays: { [TEAM_A]: [4], [TEAM_B]: [4] },
    })
    const marked = ['night-a', 'night-b', 'night-c', 'bonus-all']
    const records = marked.map(raid_event_id => ({ raid_event_id, character_id: 'char-both' }))

    await routeRecordsToTeamEvents(service, GUILD, records)

    expect(records.map(r => r.raid_event_id)).toEqual(marked)
    expect(inserts).toEqual([])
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
