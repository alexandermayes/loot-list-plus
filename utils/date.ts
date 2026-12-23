/**
 * Timezone-safe date utilities
 *
 * NEVER use `new Date(str + 'T00:00:00')` or `.toISOString().split('T')[0]`
 * for date-only strings. Both cause timezone shift (e.g., Sunday → Monday
 * in US timezones). Use these helpers instead.
 */

/** Parse a YYYY-MM-DD string into a local Date (avoids UTC timezone shift) */
export function parseDate(dateString: string): Date {
  const [y, m, d] = dateString.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * Parse an award or raid date from the API. Takes the calendar day whether it
 * comes as YYYY-MM-DD or with a time, so no one sees it a day early.
 */
export function parseDay(value: string): Date {
  return parseDate(value.slice(0, 10))
}

/**
 * Format one moment for the person reading it, with their timezone named, e.g.
 * "Wed, Dec 30, 8:00 PM EST". For moments only: a calendar day goes through
 * parseDate or parseDay.
 */
export function formatMoment(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  })
}

/** Format a Date as YYYY-MM-DD in local time (avoids toISOString UTC shift) */
export function toDateString(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
