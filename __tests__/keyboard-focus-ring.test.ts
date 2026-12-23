import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import tailwindConfig from '../tailwind.config.js'
import { INPUT_MODALITY_ATTR } from '../lib/input-modality'
import { matchesIn, sourceFiles } from './design-tokens/source-files'

// The orange focus ring is for keyboard users only (DESIGN.md, "Focus is drawn
// for keyboard users only"). These guards hold the two halves together: the
// compiled variant respects the mark, and no component goes round the variant.

const GATE = `:where(html:not([${INPUT_MODALITY_ATTR}="pointer"]))`

// focus:border-*, focus:ring-*, focus:outline-<colour> and any focus-within:
// style, with or without a variant in front (sm:focus:ring-2). Not matched:
// focus-visible:*, focus:outline-none, focus:bg-* and focus:text-*.
const SHOWS_ON_CLICK =
  /(?<![\w-])(?:focus:(?:border|ring|shadow|outline(?!-(?:none|hidden)\b))|focus-within:)/

async function compile(...classes: string[]): Promise<string> {
  const config = { ...tailwindConfig, content: [{ raw: classes.join(' ') }] }
  const result = await postcss([tailwindcss(config as never)]).process('@tailwind utilities;', {
    from: undefined,
  })
  return result.css
}

describe('focus is drawn for keyboard users only', () => {
  it.each(['focus-visible:ring-2', 'focus-visible:border-accent', 'focus-visible-within:border-accent'])(
    '%s compiles to one rule, and that rule is off after a click',
    async (className) => {
      const selectors: string[] = []
      postcss.parse(await compile(className)).walkRules((rule) => {
        // The animate plugin adds keyframe steps (from, to) to every build.
        if (rule.selector.includes(':focus')) selectors.push(rule.selector)
      })
      expect(selectors).toHaveLength(1)
      expect(selectors[0].startsWith(`${GATE} .`), selectors[0]).toBe(true)
    }
  )

  it('globals.css gates its own focus rules too', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'app/globals.css'), 'utf8')
    const ungated: string[] = []
    let seen = 0
    postcss.parse(css).walkRules((rule) => {
      if (!/:focus/.test(rule.selector)) return
      seen += 1
      if (!rule.selector.includes(INPUT_MODALITY_ATTR)) ungated.push(rule.selector)
    })
    expect(seen).toBeGreaterThan(0)
    expect(ungated).toEqual([])
  })

  it('no component draws a focus border or ring that a click would show', () => {
    const files = sourceFiles(['app', 'components', 'lib']).filter(
      (file) => /\.(tsx?|css)$/.test(file) && !file.includes('__tests__')
    )
    const report = matchesIn(files, SHOWS_ON_CLICK).map((m) => `${m.file}:${m.line}: ${m.text}`)
    expect(report, 'use focus-visible: or focus-visible-within: instead').toEqual([])
  })

  it.each([
    ['focus:border-accent', true],
    ['sm:focus:ring-2', true],
    ['focus-within:border-accent', true],
    ['focus:outline-accent', true],
    ['focus-visible:border-accent', false],
    ['focus-visible-within:border-accent', false],
    ['focus:outline-none', false],
    ['focus:bg-background-subtle', false],
  ])('the scan reads %s as shown on click: %s', (className, shown) => {
    expect(SHOWS_ON_CLICK.test(className)).toBe(shown)
  })

  it('the root layout mounts the tracker', () => {
    const layout = fs.readFileSync(path.resolve(process.cwd(), 'app/layout.tsx'), 'utf8')
    expect(layout).toMatch(/<InputModalityTracker \/>/)
  })
})
