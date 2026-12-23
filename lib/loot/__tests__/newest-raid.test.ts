import { describe, expect, it } from 'vitest'
import { newestRaid } from '../newest-raid'

const raid = (id: string, raid_date: string, raid_team_id: string | null, is_bonus = false) => ({ id, raid_date, raid_team_id, is_bonus })

/** The answer, after checking it does not depend on the order of the rows. */
const pick = (raids: ReturnType<typeof raid>[], teamId: string | null = null) => {
  const id = newestRaid(raids, teamId)?.id
  expect(newestRaid([...raids].reverse(), teamId)?.id).toBe(id)
  return id
}

describe('newestRaid', () => {
  it('takes the latest date, and nothing when there are no raids', () => {
    expect(pick([raid('a', '2026-12-10', 'red'), raid('b', '2026-12-17', 'blue')])).toBe('b')
    expect(pick([])).toBeUndefined()
  })

  it('takes the selected team\'s own raid before one for every team on the same date', () => {
    expect(pick([raid('a', '2026-12-17', null), raid('b', '2026-12-17', 'red', true)], 'red')).toBe('b')
  })

  it('takes a scheduled raid before a bonus one, then always the same one', () => {
    expect(pick([raid('a', '2026-12-17', 'red', true), raid('b', '2026-12-17', 'blue')])).toBe('b')
    expect(pick([raid('b', '2026-12-17', 'red'), raid('a', '2026-12-17', 'blue')])).toBe('a')
  })
})
