/**
 * The Overview greeting's raid-night line.
 *
 * Raid dates are calendar days in the guild's timezone, held as local-midnight
 * Dates. Comparing them with the current time counted hours to midnight, so the
 * line said "today" all through the day before a raid and nothing on the day.
 * These helpers compare calendar days instead.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** Today's calendar date in `timezone`, as a local-midnight Date. Falls back to the browser's date. */
export function todayInTimezone(timezone: string, now: Date = new Date()): Date {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    const [y, m, d] = fmt.format(now).split('-').map(Number)
    return new Date(y, m - 1, d)
  } catch {
    // Invalid timezone: fall back to browser local time
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    return today
  }
}

/** Whole calendar days from `today` to `raidDate`. Rounded, so a daylight-saving change cannot shift it. */
export function daysUntilRaid(raidDate: Date, today: Date): number {
  return Math.round((raidDate.getTime() - today.getTime()) / DAY_MS)
}

/** The greeting line for a raid `days` calendar days away, or null when it is not close. */
export function raidNightLine(days: number): string | null {
  if (days === 0) return 'Raid night is today. Flasks ready?'
  if (days === 1) return 'Raid night is tomorrow.'
  return null
}
