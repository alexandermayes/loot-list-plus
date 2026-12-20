import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getExpansionDisplayName, getExpansionVisuals } from '../expansionVisuals'

describe('getExpansionDisplayName', () => {
  it('maps Forever to the WoW Forever display label', () => {
    expect(getExpansionDisplayName('Forever')).toBe('WoW Forever')
  })

  it('leaves unmapped names unchanged', () => {
    expect(getExpansionDisplayName('Mists of Pandaria')).toBe('Mists of Pandaria')
    expect(getExpansionDisplayName('Classic WoW')).toBe('Classic WoW')
  })

  it('returns an empty string for null or undefined', () => {
    expect(getExpansionDisplayName(null)).toBe('')
    expect(getExpansionDisplayName(undefined)).toBe('')
  })
})

describe('getExpansionVisuals', () => {
  it('gives Forever an uncropped local logo', () => {
    const visuals = getExpansionVisuals('Forever')
    expect(visuals.logoUrl).toBe('/images/expansions/ForeverLogo.webp')
    expect(visuals.logoFit).toBe('contain')
  })

  it.each([
    'Classic', 'Classic WoW', 'The Burning Crusade', 'Wrath of the Lich King', 'Cataclysm', 'Mists of Pandaria', 'Forever',
  ])('has a scene and a boss on disk for %s', name => {
    const { sceneUrl, bossUrl } = getExpansionVisuals(name)
    for (const url of [sceneUrl, bossUrl]) {
      expect(url).toBeTruthy()
      expect(existsSync(join(process.cwd(), 'public', url!))).toBe(true)
    }
  })

  it('leaves logoFit undefined for expansions that keep the default cover fit', () => {
    expect(getExpansionVisuals('Classic').logoFit).toBeUndefined()
  })
})
