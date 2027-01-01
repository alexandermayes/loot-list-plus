import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { DIALOG_EMBLEMS } from '@/components/ui/dialog-emblem'
import { PAGE_EMBLEMS } from '@/components/ui/page-emblem'
import { PAINTED_ART } from '@/components/ui/painted-art'

const ROOT = process.cwd()

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

const files = [...sources('app'), ...sources('components'), ...sources('lib')]
  // Page skeletons (components/ui/skeletons.tsx) draw their page's own title,
  // emblem and title art so nothing moves when the page arrives: the same
  // moment as the page, not a second use (DESIGN.md, Loading).
  .filter(
    (path) =>
      !path.endsWith('painted-art.tsx') &&
      !path.endsWith('page-emblem.tsx') &&
      !path.endsWith('components/ui/skeletons.tsx')
  )
  .map((path) => ({ path, text: readFileSync(join(ROOT, path), 'utf8') }))

/** Screens that show the same moment, so they share its picture on purpose. */
const SHARED: Record<string, string[]> = {
  // Joining a guild, from the first screen or from the dialog.
  portal: ['app/components/JoinGuildModal.tsx', 'app/components/WelcomeScreen.tsx'],
  door: ['app/components/JoinGuildModal.tsx', 'app/components/WelcomeScreen.tsx'],
  // A set of five needs a character first, from the page or from a link.
  tailor: [
    'app/(app)/loot-list/components/NeedPicker.tsx',
    'app/(app)/loot-list/components/SetYourFiveLinkEntry.tsx',
  ],
  // The app broke, whichever part of it.
  backfire: ['app/(app)/error.tsx', 'app/error.tsx'],
  // A reserve run that is not there, for its raiders and for its guild.
  lostmap: ['app/(app)/reserve/runs/[id]/_client.tsx', 'app/reserve/join/[token]/page.tsx'],
  // The Premium offer, wherever it is made.
  forge: [
    'app/(app)/guild-settings/components/BillingSection.tsx',
    'app/components/UpgradeModal.tsx',
    'app/pricing/page.tsx',
  ],
}

function usersOf(name: string) {
  const use = new RegExp(`(?:\\bart(?:=|:)[^\\n]*|<PaintedArt[^>]*name=[^\\n]*)["']${name}["']`)
  return files.filter((file) => use.test(file.text)).map((file) => file.path)
}

describe('painted art', () => {
  it.each(Object.entries(PAINTED_ART))('%s has a file of the size it claims', async (_name, art) => {
    const meta = await sharp(join(ROOT, 'public', art.src)).metadata()
    expect({ width: meta.width, height: meta.height }).toEqual({ width: art.width, height: art.height })
  })

  it.each(Object.keys(PAINTED_ART))('%s is used for one moment only', (name) => {
    const users = usersOf(name)
    expect(users.length).toBeGreaterThan(0)
    expect(users.sort()).toEqual(SHARED[name] ?? [users[0]])
  })
})

describe('page emblems', () => {
  it.each(Object.entries(PAGE_EMBLEMS))('%s has a file of the size it claims', async (name, art) => {
    const meta = await sharp(join(ROOT, `public/images/app/emblems/${name}.webp`)).metadata()
    expect({ width: meta.width, height: meta.height }).toEqual({ width: art.width, height: art.height })
  })

  it.each(Object.keys(PAGE_EMBLEMS))('%s belongs to one page', (name) => {
    const pages = new Set(
      files
        .filter((file) => file.text.includes(`emblem="${name}"`))
        .map((file) => file.path.replace(/\/(?:components\/[^/]+|page|_client)(?:\.tsx)?$/, ''))
    )
    expect([...pages]).toHaveLength(1)
  })
})

/** The same dialog, opened from two places. */
const SHARED_DIALOGS: Record<string, string[]> = {
  handshake: ['app/components/JoinGuildModal.tsx', 'app/components/WelcomeScreen.tsx'],
}

describe('dialog emblems', () => {
  it.each(Object.entries(DIALOG_EMBLEMS))('%s has a file of the size it claims', async (name, art) => {
    const meta = await sharp(join(ROOT, `public/images/app/emblems/${name}.webp`)).metadata()
    expect({ width: meta.width, height: meta.height }).toEqual({ width: art.width, height: art.height })
  })

  it.each(Object.keys(DIALOG_EMBLEMS))('%s belongs to one dialog', (name) => {
    expect(name in PAGE_EMBLEMS).toBe(false)
    const use = new RegExp(`<(?:ModalHeader[^\\n]*emblem=|DialogEmblem[^\\n]*name=)[^\\n>]*["']${name}["']`)
    const users = files.filter((file) => use.test(file.text)).map((file) => file.path)
    expect(users.length).toBeGreaterThan(0)
    expect(users.sort()).toEqual(SHARED_DIALOGS[name] ?? [users[0]])
  })
})
