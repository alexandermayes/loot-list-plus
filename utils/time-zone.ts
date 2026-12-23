/** This browser's time zone (an IANA name), or undefined when it gives none. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

/** A time zone name from a request, trimmed. Null unless Intl knows it. */
export function readTimeZone(value: unknown): string | null {
  const name = typeof value === 'string' ? value.trim() : ''
  if (name === '') return null
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: name })
    return name
  } catch {
    return null
  }
}
