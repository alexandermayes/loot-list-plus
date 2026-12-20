import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The owner noticed on 2026-12-19 that the game font was regular beside bold words
 * in the same headline. It keeps the headline's weight, so nothing sets its own.
 */
const ROOT = process.cwd()
const CLASSES_WITH_GAME_FONT = /["'`][^"'`]*(?<!-)\bfont-wow\b[^"'`]*["'`]/g
const OWN_WEIGHT = /\bfont-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/

const uses = ['app', 'components'].flatMap((dir) =>
  (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
    .filter((name) => name.endsWith('.tsx') && !name.includes('__tests__'))
    .flatMap((name) => {
      const path = join(ROOT, dir, name)
      const file = relative(ROOT, path).replaceAll('\\', '/')
      return (readFileSync(path, 'utf8').match(CLASSES_WITH_GAME_FONT) ?? []).map((classes) => ({ file, classes }))
    })
)

describe('headline font weight', () => {
  it('finds the headlines', () => {
    expect(uses.length).toBeGreaterThan(5)
  })

  it('never gives the game font a weight of its own', () => {
    expect(uses.filter(({ classes }) => OWN_WEIGHT.test(classes))).toEqual([])
  })

  it('uses the shared HeadlineWord outside the website pages', () => {
    const own = uses.map(({ file }) => file).filter((file) => !file.startsWith('app/components/landing/') && file !== 'app/pricing/page.tsx')
    expect(own).toEqual(['components/ui/typography.tsx'])
  })
})
