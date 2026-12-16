import { describe, expect, it } from 'vitest'
import { CUSTOM_FONT_SIZES, CUSTOM_RADII, CUSTOM_SHADOWS, cn } from '../utils'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require('../../tailwind.config.js')

const BUILT_IN = {
  fontSize: ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'],
  borderRadius: ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', '3xl', 'full'],
  boxShadow: ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', 'inner'],
}

const customKeys = (key: keyof typeof BUILT_IN) =>
  Object.keys({ ...config.theme?.[key], ...config.theme?.extend?.[key] }).filter(name => !BUILT_IN[key].includes(name)).sort()

describe('cn with the project scale', () => {
  it('knows every custom size, radius and shadow in tailwind.config.js', () => {
    expect([...CUSTOM_FONT_SIZES].sort()).toEqual(customKeys('fontSize'))
    expect([...CUSTOM_RADII].sort()).toEqual(customKeys('borderRadius'))
    expect([...CUSTOM_SHADOWS].sort()).toEqual(customKeys('boxShadow'))
  })

  it('keeps a size and a colour together in either order', () => {
    expect(cn('text-primary-foreground', 'text-11')).toBe('text-primary-foreground text-11')
    expect(cn('text-20 font-semibold text-foreground')).toBe('text-20 font-semibold text-foreground')
  })

  it('lets the later size, colour or radius win', () => {
    expect(cn('text-sm', 'text-11')).toBe('text-11')
    expect(cn('text-foreground text-13', 'text-warning')).toBe('text-13 text-warning')
    expect(cn('rounded-pill-sm', 'rounded-xl')).toBe('rounded-xl')
  })
})
