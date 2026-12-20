// @vitest-environment node
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { findManifestRaid, foreverRaidsForTierNames } from '../forever/lookup'
import { FOREVER_MANIFEST } from '../forever/manifest'
import type { ManifestRaid } from '@/domain/expansion/manifest-schema'

describe('findManifestRaid', () => {
  it('resolves an exact name via "name"', () => {
    const match = findManifestRaid('Barrow Deeps')
    expect(match?.raid.name).toBe('Barrow Deeps')
    expect(match?.index).toBe(0)
    expect(match?.via).toBe('name')
  })

  it.each([
    ['curly apostrophe', 'Onyxia’s Lair'],
    ['left curly apostrophe', 'Onyxia‘s Lair'],
    ['lowercase', "onyxia's lair"],
    ['uppercase', "ONYXIA'S LAIR"],
    ['surrounding and doubled spaces', "  Onyxia's   Lair  "],
  ])('resolves a %s variant to Onyxia\'s Lair', (_label, input) => {
    const match = findManifestRaid(input)
    expect(match?.raid.name).toBe("Onyxia's Lair")
    expect(match?.index).toBe(2)
    expect(match?.via).toBe('name')
  })

  it.each([
    ['Molten Core'],
    [42],
    [null],
    [undefined],
    [''],
    ['   '],
    ['constructor'],
    ['__proto__'],
  ])('resolves %j to null', input => {
    expect(findManifestRaid(input)).toBeNull()
  })

  it('resolves a previousNames alias with via "alias"', () => {
    const raids: ManifestRaid[] = FOREVER_MANIFEST.raids.map(raid =>
      raid.name === 'Hyjal Summit' ? { ...raid, previousNames: ['Mount Hyjal'] } : raid
    )

    const match = findManifestRaid('  mount   hyjal ', raids)

    expect(match?.raid.name).toBe('Hyjal Summit')
    expect(match?.index).toBe(1)
    expect(match?.via).toBe('alias')
  })

  it('lets the first raid in manifest order win on a shared name', () => {
    const [first, second] = FOREVER_MANIFEST.raids
    const raids: ManifestRaid[] = [
      { ...first, previousNames: ['Shared'] },
      { ...second, previousNames: ['Shared'] },
    ]

    expect(findManifestRaid('shared', raids)?.index).toBe(0)
  })
})

describe('foreverRaidsForTierNames', () => {
  it('returns unique matches in manifest order and skips misses', () => {
    const result = foreverRaidsForTierNames(["Onyxia's Lair", 'Barrow Deeps', 'Nope', 'barrow deeps'])

    expect(result.map(entry => entry.raid.name)).toEqual(['Barrow Deeps', "Onyxia's Lair"])
    expect(result.map(entry => entry.index)).toEqual([0, 2])
  })

  it('returns an empty list for no names or no matches', () => {
    expect(foreverRaidsForTierNames([])).toEqual([])
    expect(foreverRaidsForTierNames(['Custom Raid', null, 7])).toEqual([])
  })
})

// D-02: bosses are shown in one place only, the raid loot view (the setup guide
// dropped its list, owner decision 2026-12-19), so the lookup module's
// production importers are listed here.
describe('forever/lookup importers (D-02)', () => {
  const REPO_ROOT = path.resolve(__dirname, '../../..')
  const SCAN_ROOTS = ['app', 'lib', 'utils', 'domain', 'components', 'data']
  const SKIP_DIRS = new Set(['node_modules', '.next', '__tests__'])
  const ALLOWED = [
    'app/(app)/loot-list/components/RaidLootView.tsx',
      'app/services/expansionCatalogSync.ts',
  ]
  const ALIAS_IMPORT = /(?:from|import\(|require\()\s*['"][^'"]*forever\/lookup['"]/
  // data/expansions/forever files may reach it relatively.
  const SIBLING_IMPORT = /(?:from|import\(|require\()\s*['"]\.\/lookup['"]/

  function collect(dir: string, out: string[]): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) collect(full, out)
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
        out.push(full)
      }
    }
  }

  it('only the listed files import data/expansions/forever/lookup', () => {
    const files: string[] = []
    for (const root of SCAN_ROOTS) collect(path.join(REPO_ROOT, root), files)
    // Guards against a wrong REPO_ROOT making the scan pass on nothing.
    expect(files.length).toBeGreaterThan(100)

    const importers = files
      .filter(file => {
        const source = fs.readFileSync(file, 'utf8')
        const inForeverDir = path.dirname(file) === path.join(REPO_ROOT, 'data/expansions/forever')
        return ALIAS_IMPORT.test(source) || (inForeverDir && SIBLING_IMPORT.test(source))
      })
      .map(file => path.relative(REPO_ROOT, file).split(path.sep).join('/'))
      .sort()

    expect(importers).toEqual([...ALLOWED].sort())
  })
})
