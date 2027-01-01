import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buttonVariants } from '@/components/ui/button'

/**
 * The owner decided on 2026-12-19 that orange is never a button colour. The main
 * button is white (dark in light mode) and a chosen filter or tab is neutral.
 */
const ROOT = process.cwd()

// A card you pick one of works like a radio button and keeps its orange outline.
// The numbered steps in Create a guild show progress.
const CHOICE_CARDS = new Set([
  'app/(app)/raid-tracking/components/RecordLootModal.tsx',
  'app/(app)/reserve/components/CreateReserveRunModal.tsx',
  'app/components/CreateGuildModal.tsx',
])

const ORANGE = /bg-(?:accent|primary-accent|orange-\d+|\[#(?:ff8000|e67300)\])/i

/** The opening tag of every button, with braces balanced so arrow functions do not end it. */
export function buttonTags(source: string): string[] {
  const tags: string[] = []
  for (const match of source.matchAll(/<(?:button|Button)\b/g)) {
    let depth = 0
    let i = match.index + match[0].length
    for (; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') depth--
      else if (source[i] === '>' && depth === 0) break
    }
    tags.push(source.slice(match.index, i))
  }
  return tags
}

const files = ['app', 'components'].flatMap((dir) =>
  (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
    .filter((name) => name.endsWith('.tsx') && !name.includes('__tests__'))
    .map((name) => relative(ROOT, join(ROOT, dir, name)).replaceAll('\\', '/'))
)

describe('no orange buttons', () => {
  it('reads a whole tag, past an arrow function and a nested class', () => {
    const [tag] = buttonTags('<Button onClick={() => go()} className={on ? "bg-accent/20" : ""}>Go</Button>')
    expect(tag).toMatch(ORANGE)
  })

  it('has buttons to check', () => {
    expect(files.length).toBeGreaterThan(100)
  })

  it('offers no orange variant', () => {
    for (const variant of ['primary', 'default', 'selected', 'outline', 'ghost'] as const) {
      expect(buttonVariants({ variant })).not.toMatch(/(?:bg|border|text)-accent/)
    }
    expect(readFileSync(join(ROOT, 'components/ui/button.tsx'), 'utf8')).not.toMatch(ORANGE)
  })

  it('fills no button with orange', () => {
    const found = files
      .filter((file) => !CHOICE_CARDS.has(file))
      .flatMap((file) =>
        buttonTags(readFileSync(join(ROOT, file), 'utf8'))
          .filter((tag) => ORANGE.test(tag))
          .map((tag) => `${file}: ${tag.slice(0, 80).replace(/\s+/g, ' ')}`)
      )
    expect(found).toEqual([])
  })
})
