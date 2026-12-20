// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { importAttendanceByTeam, parseAttendanceMarks } from '../team-routing'
import { resolveStatus } from '@/domain/scoring'
import { makeFakeQueryDb, type Row } from '@/lib/addon/__tests__/fake-query-db'

const GUILD = 'g1'
const DATE = '2026-12-19'

const members = [
  { charId: 'c-jaina', name: 'jaina' },
  { charId: 'c-thrall', name: 'thrall' },
  { charId: 'c-arthas', name: 'arthas' },
  { charId: 'c-sylvanas', name: 'sylvanas' },
  { charId: 'c-uther', name: 'uther' },
]

function db(fixture: Record<string, Row[]> = {}, options?: Parameters<typeof makeFakeQueryDb>[1]) {
  return makeFakeQueryDb({
    raid_team_members: [],
    raid_events: [{ id: 'ev-1', guild_id: GUILD, raid_date: DATE, raid_team_id: null, raid_tier_id: null, is_bonus: false }],
    attendance_records: [],
    ...fixture,
  }, options)
}

const recordOf = (rows: Row[], charId: string) => rows.find(r => r.character_id === charId)

describe('importAttendanceByTeam marks (addon 2.1)', () => {
  it('writes each mark the way a Raid Tracking cell stores it, and leaves unmarked raiders as before', async () => {
    const fake = db()
    const result = await importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members,
      new Set(['jaina', 'thrall', 'arthas']),
      parseAttendanceMarks({ Thrall: 'late', Arthas: 'left_early', Sylvanas: 'benched', Uther: 'excused' }),
    )
    const rows = fake.tables.attendance_records

    // Unmarked attendee: the same columns the import always wrote.
    expect(recordOf(rows, 'c-jaina')).toEqual({
      id: expect.any(String), raid_event_id: 'ev-1', character_id: 'c-jaina', signed_up: false, attended: true, status: 'attended',
    })
    // Raid Tracking's Late cell.
    expect(recordOf(rows, 'c-thrall')).toMatchObject({
      attended: true, was_late: true, was_benched: false, is_excused: false, no_call_no_show: false, status: 'late', signed_up: false,
    })
    // Left early: the same row as late (no separate column).
    expect(recordOf(rows, 'c-arthas')).toMatchObject({
      attended: true, was_late: true, was_benched: false, is_excused: false, no_call_no_show: false, status: 'late',
    })
    // Benched raider, not in attended, still written: Raid Tracking's Standby cell.
    expect(recordOf(rows, 'c-sylvanas')).toMatchObject({
      attended: false, was_late: false, was_benched: true, is_excused: false, no_call_no_show: false, status: 'benched',
    })
    expect(recordOf(rows, 'c-uther')).toMatchObject({
      attended: false, was_late: false, was_benched: false, is_excused: true, no_call_no_show: false, status: 'excused',
    })
    expect(result).toEqual({ eventIds: ['ev-1'], attendedCount: 3, absentCount: 2 })
  })

  it('the scoring engine reads each written row as the matching status', async () => {
    const fake = db()
    await importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members, new Set(['jaina']),
      parseAttendanceMarks({ thrall: 'late', arthas: 'left_early', sylvanas: 'benched', uther: 'excused' }),
    )
    const rows = fake.tables.attendance_records
    // With the status column and with the flags alone, as older readers use.
    for (const [charId, status] of [['c-jaina', 'attended'], ['c-thrall', 'late'], ['c-arthas', 'late'], ['c-sylvanas', 'benched'], ['c-uther', 'excused']]) {
      const row = recordOf(rows, charId)!
      expect(resolveStatus(row)).toBe(status)
      expect(resolveStatus({ ...row, status: null })).toBe(status)
    }
  })

  it('a raider marked late but missing from attended counts as present, so their team gets its night', async () => {
    const fake = db({
      raid_team_members: [
        { guild_id: GUILD, character_id: 'c-jaina', raid_team_id: 'team-a' },
        { guild_id: GUILD, character_id: 'c-thrall', raid_team_id: 'team-b' },
      ],
      raid_events: [],
    })
    const result = await importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members.slice(0, 2), new Set<string>(),
      parseAttendanceMarks({ thrall: 'late' }),
    )
    // Team b raided (Thrall was late); team a had nobody, so no night for it.
    expect(result.eventIds).toHaveLength(1)
    expect(fake.tables.raid_events).toEqual([expect.objectContaining({ raid_team_id: 'team-b' })])
    expect(fake.tables.attendance_records).toEqual([expect.objectContaining({ character_id: 'c-thrall', status: 'late' })])
  })
})

describe('importAttendanceByTeam keeps signed_up', () => {
  it('does not wipe a sign-up recorded before the import (Raid-Helper or an officer), and still sets attendance', async () => {
    const fake = db({
      attendance_records: [
        { id: 'r-jaina', raid_event_id: 'ev-1', character_id: 'c-jaina', signed_up: true, attended: false, status: 'signed_up' },
        { id: 'r-thrall', raid_event_id: 'ev-1', character_id: 'c-thrall', signed_up: true, attended: false, status: 'signed_up' },
        { id: 'r-other-night', raid_event_id: 'ev-0', character_id: 'c-arthas', signed_up: true, attended: true, status: 'attended' },
      ],
    })
    await importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members.slice(0, 3), new Set(['jaina']),
      parseAttendanceMarks({ thrall: 'benched' }),
    )
    const rows = fake.tables.attendance_records
    expect(recordOf(rows.filter(r => r.raid_event_id === 'ev-1'), 'c-jaina')).toMatchObject({ id: 'r-jaina', signed_up: true, attended: true, status: 'attended' })
    expect(recordOf(rows.filter(r => r.raid_event_id === 'ev-1'), 'c-thrall')).toMatchObject({ id: 'r-thrall', signed_up: true, was_benched: true, status: 'benched' })
    // A new row (no sign-up yet) starts with signed_up false.
    expect(recordOf(rows.filter(r => r.raid_event_id === 'ev-1'), 'c-arthas')).toMatchObject({ signed_up: false, attended: false, status: 'absent' })
    // Updates never carry signed_up.
    const updates = fake.calls.filter(c => c.table === 'attendance_records' && c.kind === 'update')
    expect(updates).toHaveLength(2)
    for (const u of updates) expect(u.payload).not.toHaveProperty('signed_up')
  })

  it('a row created between the read and the insert (23505) is updated instead, keeping its signed_up', async () => {
    const fake = db({}, { insertError: { attendance_records: { code: '23505', message: 'duplicate key' } } })
    // The conflicting row appears after the read, as another request would leave it.
    const originalFrom = fake.client.from
    let injected = false
    fake.client.from = (table: string) => {
      if (table === 'attendance_records' && !injected && fake.calls.some(c => c.table === 'attendance_records')) {
        injected = true
        fake.tables.attendance_records.push({ id: 'r-race', raid_event_id: 'ev-1', character_id: 'c-jaina', signed_up: true })
      }
      return originalFrom(table)
    }
    const result = await importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members.slice(0, 1), new Set(['jaina']),
    )
    expect(result.attendedCount).toBe(1)
    expect(fake.tables.attendance_records).toEqual([
      { id: 'r-race', raid_event_id: 'ev-1', character_id: 'c-jaina', signed_up: true, attended: true, status: 'attended' },
    ])
  })

  it('a failed read of the night throws rather than overwrite sign-ups blind', async () => {
    const fake = db({}, { failOn: ['attendance_records'] })
    await expect(importAttendanceByTeam(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fake.client as any, GUILD, DATE, members, new Set(['jaina']),
    )).rejects.toThrow(/attendance/)
  })
})

describe('parseAttendanceMarks', () => {
  it('lowercases names and keeps only the four marks', () => {
    expect(parseAttendanceMarks({ Thrall: 'late', ' Jaina ': 'excused', Arthas: 'no_show', Uther: 3, Sylvanas: 'benched', Kel: 'left_early' }))
      .toEqual(new Map([['thrall', 'late'], ['jaina', 'excused'], ['sylvanas', 'benched'], ['kel', 'left_early']]))
  })

  it.each([undefined, null, 'late', ['late'], 5])('%j gives no marks', raw => {
    expect(parseAttendanceMarks(raw).size).toBe(0)
  })
})
