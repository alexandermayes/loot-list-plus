import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * Every page in the signed-in app has its own loading.tsx, shaped like the
 * page (DESIGN.md, Loading). A page that only redirects never paints, so it
 * leaves its wait to app/(app)/loading.tsx.
 */

const APP_ROOT = join(process.cwd(), 'app', '(app)')

function pageDirs(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) found.push(...pageDirs(full))
    else if (entry === 'page.tsx') found.push(dir)
  }
  return found
}

/** A page.tsx whose body does nothing but call redirect() */
function onlyRedirects(pageFile: string): boolean {
  const source = readFileSync(pageFile, 'utf8')
  if (!/\bredirect\(/.test(source)) return false
  // No JSX and no other component rendered: nothing on screen to shape a skeleton for
  return !/<[A-Za-z]/.test(source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))
}

describe('loading routes', () => {
  const dirs = pageDirs(APP_ROOT)

  it('finds the app pages', () => {
    expect(dirs.length).toBeGreaterThan(15)
  })

  it('every page under app/(app) has its own loading.tsx, unless it only redirects', () => {
    const missing = dirs
      .filter(dir => dir !== APP_ROOT)
      .filter(dir => !onlyRedirects(join(dir, 'page.tsx')))
      .filter(dir => !existsSync(join(dir, 'loading.tsx')))
      .map(dir => relative(process.cwd(), dir).replace(/\\/g, '/'))

    expect(missing).toEqual([])
  })

  it('the redirect-only exemption covers only pages that really just redirect', () => {
    const exempt = dirs
      .filter(dir => onlyRedirects(join(dir, 'page.tsx')))
      .map(dir => relative(APP_ROOT, dir).replace(/\\/g, '/'))
      .sort()

    expect(exempt).toEqual(['loot-settings', 'master-loot'])
  })

  it('every loading.tsx renders a page skeleton from components/ui/skeletons', () => {
    const offenders = dirs
      .map(dir => join(dir, 'loading.tsx'))
      .filter(file => existsSync(file))
      .filter(file => !/from '@\/components\/ui\/skeletons'/.test(readFileSync(file, 'utf8')))
      .map(file => relative(process.cwd(), file).replace(/\\/g, '/'))

    expect(offenders).toEqual([])
  })
})
