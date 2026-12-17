import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import defaultImportedConfig from '../../tailwind.config.js'
import { cn } from '../utils'

// Same fallback as __tests__/type-scale-floor.test.ts: the config is CommonJS.
const tailwindConfig =
  defaultImportedConfig ?? createRequire(import.meta.url)('../../tailwind.config.js')

const fontSizes = Object.keys(tailwindConfig.theme?.extend?.fontSize ?? {})

describe('cn', () => {
  it('reads a non-empty font size scale from tailwind.config.js', () => {
    expect(fontSizes).toContain('12')
    expect(fontSizes).toContain('base')
  })

  // Runs over the real scale, so a size added to the config but not to
  // FONT_SIZES in lib/utils.ts fails here.
  it.each(fontSizes)('keeps text-%s beside a text colour, in either order', (size) => {
    expect(cn(`text-${size}`, 'text-accent')).toBe(`text-${size} text-accent`)
    expect(cn('text-foreground', `text-${size}`)).toBe(`text-foreground text-${size}`)
  })

  it('resolves two sizes to the last one', () => {
    expect(cn('text-12', 'text-13')).toBe('text-13')
    expect(cn('text-base', 'text-12')).toBe('text-12')
    expect(cn('text-12', 'text-base')).toBe('text-base')
  })

  it('resolves two text colours to the last one', () => {
    expect(cn('text-12 text-foreground', 'text-accent')).toBe('text-12 text-accent')
  })

  it('resolves sizes separately per breakpoint', () => {
    expect(cn('text-16 sm:text-13 text-foreground', 'sm:text-12')).toBe(
      'text-16 text-foreground sm:text-12'
    )
  })
})
