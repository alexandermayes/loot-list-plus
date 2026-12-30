import { describe, it, expect } from 'vitest'
import { validateCharacterName } from '../character-name'

const formatted = (name: unknown) => {
  const result = validateCharacterName(name)
  return result.valid ? result.formatted : null
}
const errorOf = (name: unknown) => {
  const result = validateCharacterName(name)
  return result.valid ? null : result.error
}

describe('validateCharacterName', () => {
  it('accepts a WoW Forever first and last name (regression for #638)', () => {
    expect(formatted('Asha Brightvale')).toBe('Asha Brightvale')
  })

  it('allows 12 letters in each name', () => {
    expect(formatted('Abcdefghijkl Mnopqrstuvwx')).toBe('Abcdefghijkl Mnopqrstuvwx')
    expect(errorOf('Abcdefghijklm Brightvale')).toBe('First and last name must each be 12 letters or less')
    expect(errorOf('Asha Abcdefghijklm')).toBe('First and last name must each be 12 letters or less')
  })

  it('needs 2 letters in each name', () => {
    expect(formatted('Bo Li')).toBe('Bo Li')
    expect(errorOf('Asha B')).toBe('First and last name must each be at least 2 letters')
  })

  it('capitalizes both names and keeps one space between them', () => {
    expect(formatted('  aSHA \t  bRIGHTVALE ')).toBe('Asha Brightvale')
  })

  it('refuses a third name', () => {
    expect(errorOf('Asha of Brightvale')).toBe('Enter a first name and a last name only')
  })

  it('keeps the single name rules', () => {
    expect(formatted('zevinall')).toBe('Zevinall')
    expect(formatted('Abcdefghijkl')).toBe('Abcdefghijkl')
    expect(errorOf('Abcdefghijklm')).toBe('Character name must be 12 characters or less')
    expect(errorOf('Z')).toBe('Character name must be at least 2 characters')
  })

  it('counts an accented letter once, however it was typed', () => {
    const decomposed = 'Ze\u0301vinallabcd'
    expect(decomposed).toHaveLength(13)
    expect(formatted(decomposed)).toBe('Z\u00e9vinallabcd')
  })

  it('leaves a first letter alone when uppercasing would add letters', () => {
    expect(formatted('ßtorm')).toBe('ßtorm')
  })

  it('refuses digits, hyphens and apostrophes', () => {
    for (const name of ['Zev1nall', 'Thrall-Firemaw', "Asha O'Brien"]) {
      expect(errorOf(name)).toBe('Character name can only contain letters')
    }
  })

  it('refuses a missing, blank or non-text name', () => {
    for (const name of [undefined, null, '', '   ', 42]) {
      expect(errorOf(name)).toBe('Character name is required')
    }
  })
})
