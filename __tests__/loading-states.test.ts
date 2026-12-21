/**
 * Loading goes through the primitives (DESIGN.md, Components > Loading).
 *
 * The old ways of showing a wait each looked different: a pulsing box here,
 * a spinning icon there, "Loading..." text somewhere else. This guard keeps
 * them from coming back. Each check names the file and line it caught.
 */
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = join(__dirname, '..')
const SCANNED = ['app', 'components']

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

const files = SCANNED.flatMap((d) => sourceFiles(join(ROOT, d))).map((full) => ({
  path: relative(ROOT, full).split(sep).join('/'),
  lines: readFileSync(full, 'utf8').split('\n'),
}))

function offenders(pattern: RegExp, allow: (path: string) => boolean = () => false): string[] {
  const hits: string[] = []
  for (const file of files) {
    if (allow(file.path)) continue
    file.lines.forEach((line, i) => {
      if (pattern.test(line)) hits.push(`${file.path}:${i + 1}  ${line.trim()}`)
    })
  }
  return hits
}

describe('loading states use the primitives', () => {
  it('nothing pulses: animate-pulse is gone, skeletons use the shared bone', () => {
    expect(offenders(/\banimate-pulse\b/)).toEqual([])
  })

  it('nothing spins by hand: animate-spin is gone, Spinner turns with animate-spinner', () => {
    expect(offenders(/\banimate-spin\b(?!ner)/)).toEqual([])
  })

  it('no "Loading..." text stands in for a loading state', () => {
    expect(offenders(/Loading\.\.\./)).toEqual([])
  })

  it('in-progress words on buttons and spinners use the ellipsis character, not three dots', () => {
    expect(offenders(/(loadingText|text)=["'{][^"'}]*\.\.\.["'}]/)).toEqual([])
  })

  it('a button label is never swapped for a "Saving..." ternary; Button loading does that', () => {
    expect(offenders(/\?\s*['"][A-Z][a-z]+ing\b[^'"]*\.\.\.['"]\s*:/)).toEqual([])
  })
})
