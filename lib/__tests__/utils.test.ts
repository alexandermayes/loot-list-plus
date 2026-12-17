import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'
import defaultImportedConfig from '../../tailwind.config.js'
import { CUSTOM_RADII, CUSTOM_SHADOWS, cn } from '../utils'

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

const BUILT_IN = {
  borderRadius: ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', '3xl', 'full'],
  boxShadow: ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', 'inner'],
}

const customKeys = (key: keyof typeof BUILT_IN) =>
  Object.keys({ ...tailwindConfig.theme?.[key], ...tailwindConfig.theme?.extend?.[key] })
    .filter(name => !BUILT_IN[key].includes(name))
    .sort()

describe('cn with the project radii, shadows and colours', () => {
  it('knows every custom radius and shadow in tailwind.config.js', () => {
    expect([...CUSTOM_RADII].sort()).toEqual(customKeys('borderRadius'))
    expect([...CUSTOM_SHADOWS].sort()).toEqual(customKeys('boxShadow'))
  })

  it('keeps a small label colour beside its size (the white-on-white button)', () => {
    expect(cn('text-primary-foreground', 'text-11')).toBe('text-primary-foreground text-11')
    expect(cn('text-20 font-semibold text-foreground')).toBe('text-20 font-semibold text-foreground')
  })

  it('lets the later radius or shadow win', () => {
    expect(cn('rounded-pill-sm', 'rounded-xl')).toBe('rounded-xl')
    expect(cn('shadow-glow-accent', 'shadow-lg')).toBe('shadow-lg')
  })
})
