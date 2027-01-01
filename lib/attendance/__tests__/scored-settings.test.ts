import { describe, expect, it } from 'vitest'
import { computeAttendance } from '@/domain/scoring'
import type { ScoringConfig } from '@/domain/types'
import { SCORED_SETTINGS, SETTINGS_ROW, WEDNESDAYS, markRows } from './scored-settings'

// The route tests use these cases, so each one has to notice its setting missing.
describe('the settings that change an attendance score', () => {
  it.each(SCORED_SETTINGS)('$setting gives another score when it is left out', ({ setting, over, marks, score, without }) => {
    const row: Record<string, unknown> = { ...SETTINGS_ROW, ...over }
    const scoreWith = (settings: Record<string, unknown>) => computeAttendance({
      records: markRows('char-1', marks),
      raidEvents: WEDNESDAYS.map(date => ({ id: date, raid_date: date, is_bonus: false, raid_team_id: null })),
      config: settings as Partial<ScoringConfig>,
      raidDays: [3],
      asOfDate: '2026-12-31',
      weekResetDay: settings.week_reset_day as number | undefined,
    }).score
    expect(scoreWith(row)).toBe(score)
    expect(scoreWith(Object.fromEntries(Object.entries(row).filter(([name]) => name !== setting)))).toBe(without)
  })
})
