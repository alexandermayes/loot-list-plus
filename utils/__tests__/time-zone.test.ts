import { afterEach, describe, expect, it, vi } from 'vitest'

import { browserTimeZone, readTimeZone } from '../time-zone'

afterEach(() => vi.restoreAllMocks())

describe('readTimeZone', () => {
  it('keeps a zone Intl knows, trimmed', () => {
    expect(readTimeZone('Australia/Sydney')).toBe('Australia/Sydney')
    expect(readTimeZone(' Europe/Paris ')).toBe('Europe/Paris')
  })

  it.each([undefined, null, '', '  ', 'Azeroth/Orgrimmar', 5, {}, ['UTC']])('gives null for %j', value => {
    expect(readTimeZone(value)).toBeNull()
  })
})

describe('browserTimeZone', () => {
  it("gives the browser's zone", () => {
    expect(browserTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  })

  it('gives undefined when the browser has none', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new RangeError('no zone') })
    expect(browserTimeZone()).toBeUndefined()
  })
})
