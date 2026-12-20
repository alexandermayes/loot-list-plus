// @vitest-environment node
// Runs in the root vitest suite, on a made-up WoW folder in the temp directory.
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WowFinder } from '../wow-finder'

let wow: string

beforeEach(() => {
  wow = fs.mkdtempSync(path.join(os.tmpdir(), 'llp-wow-'))
})

afterEach(() => {
  fs.rmSync(wow, { recursive: true, force: true })
})

/** Makes an account folder, with a LootListPlus.lua last saved at `saved` (seconds) when given. */
function account(version: string, name: string, saved?: number): string {
  const folder = path.join(wow, version, 'WTF', 'Account', name, 'SavedVariables')
  fs.mkdirSync(folder, { recursive: true })
  const file = path.join(folder, 'LootListPlus.lua')
  if (saved !== undefined) {
    fs.writeFileSync(file, 'LootListPlusDB = {}')
    fs.utimesSync(file, saved, saved)
  }
  return file
}

function syncFile(): string | null {
  const install = WowFinder.validate(wow)
  return install && WowFinder.findSyncFile(install)
}

describe('WowFinder', () => {
  it('knows WoW Forever and Classic Anniversary', () => {
    account('_forever_', 'ME')
    account('_anniversary_', 'ME')
    expect(WowFinder.validate(wow)?.versions.map(v => v.name)).toEqual(['WoW Forever', 'Classic Anniversary'])
  })

  it('picks the account that has the addon, not the first one', () => {
    account('_forever_', 'AAA')
    const played = account('_forever_', 'BBB', 1000)
    expect(syncFile()).toBe(played)
  })

  it('picks the file the game saved last, across accounts and versions', () => {
    account('_classic_era_', 'ME', 1000)
    account('_forever_', 'OLD', 2000)
    const latest = account('_forever_', 'NEW', 3000)
    expect(syncFile()).toBe(latest)
    const era = account('_classic_era_', 'ME', 4000)
    expect(syncFile()).toBe(era)
  })

  it('falls back to the first account before the addon has saved anything', () => {
    const first = account('_forever_', 'AAA')
    expect(syncFile()).toBe(first)
  })

  it('finds nothing without an account folder', () => {
    fs.mkdirSync(path.join(wow, '_forever_'))
    expect(syncFile()).toBeNull()
  })
})
