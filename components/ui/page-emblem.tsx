import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * One painted object per page, shown in front of the page title. Characters
 * mark moments (see painted-art.tsx); objects mark places. Each page has its
 * own, so do not use one object for two pages.
 */
export const PAGE_EMBLEMS = {
  /** Overview: the guild's campfire. */
  'campfire-pot': { width: 220, height: 224 },
  /** Loot Lists: a blank list and a quill. */
  quill: { width: 224, height: 197 },
  /** Loot Rankings: the winner's cup. */
  trophy: { width: 179, height: 224 },
  /** Loot Submissions: sealed lists waiting in a tray. */
  'sealed-scrolls': { width: 224, height: 188 },
  /** Loot Management: the guild's loot chest. */
  'loot-chest': { width: 218, height: 224 },
  /** Raid Tracking: a boss head on the wall. */
  'dragon-trophy': { width: 209, height: 224 },
  /** Attendance: the roll-call bell. */
  bell: { width: 184, height: 224 },
  /** Guild settings: the crest, with tools. */
  'guild-crest': { width: 211, height: 224 },
  /** Raid Teams: three banners. */
  banners: { width: 199, height: 224 },
  /** Reserve: a sword with a ribbon and a name tag. */
  'ribbon-sword': { width: 206, height: 224 },
  /** Audit log: the logbook under a magnifier. */
  logbook: { width: 224, height: 204 },
  /** My characters: a helmet on its stand. */
  helmet: { width: 164, height: 224 },
  /** Edit character: the anvil. */
  anvil: { width: 224, height: 203 },
  /** Import from spreadsheet: an abacus. */
  abacus: { width: 218, height: 224 },
  /** Import raid data: a crate of scrolls. */
  'scroll-crate': { width: 222, height: 224 },
  /** Platform analytics: a crystal ball. */
  'crystal-ball': { width: 192, height: 224 },
  /** WoW Addon: a gnomish messenger box. */
  clockwork: { width: 186, height: 224 },
} as const

export type PageEmblemName = keyof typeof PAGE_EMBLEMS

/**
 * As tall as the title text, inside its line, so it never pushes the page down. Hidden on
 * phones, where that space belongs to the title.
 */
export function PageEmblem({ name, className }: { name: PageEmblemName; className?: string }) {
  const { width, height } = PAGE_EMBLEMS[name]
  return (
    <Image
      src={`/images/app/emblems/${name}.webp`}
      alt=""
      width={width}
      height={height}
      sizes="40px"
      loading="eager"
      draggable={false}
      className={cn(
        '-my-2 mr-2.5 hidden size-10 select-none object-contain align-middle sm:inline-block',
        className
      )}
    />
  )
}
