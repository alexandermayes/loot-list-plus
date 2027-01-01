import { describe, expect, it } from 'vitest'
import { heldPhases, isInstant, resolveRankingsHold, toInstant, type RankingsHoldConfig } from '../rankings-hold'

const DEADLINE = '2026-12-30T20:00:00.000Z'
const BEFORE = new Date('2026-12-30T19:59:59.999Z')
const AT = new Date(DEADLINE)

function config(overrides: Partial<RankingsHoldConfig> = {}): RankingsHoldConfig {
  return { hiddenPhases: [1], phaseDeadlines: { '1': DEADLINE }, phaseGroups: null, ...overrides }
}

describe('resolveRankingsHold', () => {
  it('holds the rankings before the deadline and opens them at it', () => {
    expect(resolveRankingsHold(1, config(), BEFORE)).toEqual({ held: true, deadline: DEADLINE, deadlinePhase: 1 })
    expect(resolveRankingsHold(1, config(), AT)).toEqual({ held: false, deadline: DEADLINE, deadlinePhase: 1 })
  })

  it('is null for a phase without the option, and when no phase has it', () => {
    expect(resolveRankingsHold(2, config(), BEFORE)).toBeNull()
    expect(resolveRankingsHold(1, config({ hiddenPhases: [] }), BEFORE)).toBeNull()
    expect(resolveRankingsHold(1, config({ hiddenPhases: null }), BEFORE)).toBeNull()
  })

  it.each([
    ['no deadlines at all', null],
    ['no deadline for the phase', { '2': DEADLINE }],
    ['a cleared deadline', { '1': null }],
    ['a deadline without a timezone', { '1': '2020-01-01T20:00' }],
    ['an unreadable deadline', { '1': 'soon' }],
  ])('stays hidden with %s', (_name, phaseDeadlines) => {
    expect(resolveRankingsHold(1, config({ phaseDeadlines }), AT)).toEqual({
      held: true, deadline: null, deadlinePhase: null,
    })
  })

  it('merged phases share the hold and the deadline of the lowest phase that has one', () => {
    const merged = config({
      hiddenPhases: [2],
      phaseGroups: [[2, 1]],
      phaseDeadlines: { '1': DEADLINE, '2': '2026-12-01T00:00:00.000Z' },
    })
    for (const phase of [1, 2]) {
      expect(resolveRankingsHold(phase, merged, BEFORE)).toEqual({ held: true, deadline: DEADLINE, deadlinePhase: 1 })
      expect(resolveRankingsHold(phase, merged, AT)?.held).toBe(false)
    }
    const onlySecond = { ...merged, phaseDeadlines: { '1': null, '2': DEADLINE } }
    expect(resolveRankingsHold(1, onlySecond, BEFORE)).toEqual({ held: true, deadline: DEADLINE, deadlinePhase: 2 })
  })
})

describe('heldPhases', () => {
  it('lists every phase raiders may not see, merged ones included', () => {
    const phases = heldPhases(
      config({
        hiddenPhases: [1, 3, 4],
        phaseGroups: [[1, 2]],
        phaseDeadlines: { '1': DEADLINE, '3': '2026-12-01T00:00:00.000Z' },
      }),
      BEFORE,
    )
    // 3 has passed its deadline; 4 has none.
    expect([...phases].sort()).toEqual([1, 2, 4])
  })
})

describe('deadline values', () => {
  it('only a value with a timezone is one moment for everyone', () => {
    expect(isInstant(DEADLINE)).toBe(true)
    expect(isInstant('2026-12-30T20:00-05:00')).toBe(true)
    expect(isInstant('2026-12-30T20:00')).toBe(false)
    expect(isInstant('2026-12-30')).toBe(false)
  })

  it('reads the date field as local time and leaves a saved moment alone', () => {
    expect(toInstant('2026-12-30T20:00')).toBe(new Date(2026, 11, 30, 20, 0).toISOString())
    expect(toInstant(DEADLINE)).toBe(DEADLINE)
    expect(toInstant('soon')).toBeNull()
  })
})
