// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { generateGuildApiKey, hashGuildApiKey, readBearerKey } from '../keys'

describe('guild API keys', () => {
  it('makes a different key each time, and keeps only its hash and last four characters', () => {
    const made = generateGuildApiKey()
    expect(made.key).toMatch(/^llp_[0-9a-f]{48}$/)
    expect(made.keyHash).toBe(hashGuildApiKey(made.key))
    expect(made.keyHash).toMatch(/^[0-9a-f]{64}$/)
    expect(made.keyHint).toBe(made.key.slice(-4))
    expect(generateGuildApiKey().key).not.toBe(made.key)
  })

  it('reads its own keys from an Authorization header and nothing else', () => {
    const { key } = generateGuildApiKey()
    expect(readBearerKey(`Bearer ${key}`)).toBe(key)
    expect(readBearerKey(`bearer ${key}`)).toBe(key)
    for (const header of [null, '', key, `Basic ${key}`, 'Bearer ', `Bearer ${key}0`, `Bearer ${key} extra`, 'Bearer llp_nothex', `Bearer ${key.toUpperCase()}`]) {
      expect(readBearerKey(header)).toBeNull()
    }
  })
})
