import { describe, expect, it } from 'vitest'
import { parseDay, toDateString } from '../date'

describe('parseDay', () => {
  it.each(['2026-12-16', '2026-12-16T00:00:00+00:00', '2026-12-16T00:00:00Z'])('keeps the calendar day of %s in every time zone', value => {
    expect(toDateString(parseDay(value))).toBe('2026-12-16')
  })
})
