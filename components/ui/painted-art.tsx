import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * The painted cast: one gnome raider, one orc officer, one dwarf guard, in the
 * same style as the getlootlist.com hero. They wear the LootList+ emblem, not
 * Horde or Alliance colours, so every guild can see them.
 *
 * Use them for moments (a welcome, a genuine empty screen, an announcement),
 * never beside data, errors or a filter that matched nothing.
 *
 * Every picture is decoration: the heading next to it says what happened, so
 * the image has an empty alt.
 */
export const PAINTED_ART = {
  /** Raider bursting out of a loot chest. Welcome. */
  chest: { src: '/images/app/chest.webp', width: 800, height: 682 },
  /** Raider writing a wish list. Building a loot list. */
  scroll: { src: '/images/app/scroll.webp', width: 800, height: 679 },
  /** Raider holding up a burning sword. Getting loot. */
  victory: { src: '/images/app/victory.webp', width: 639, height: 800 },
  /** Officer stamping lists. Reviewing and approving. */
  stamp: { src: '/images/app/stamp.webp', width: 800, height: 597 },
  /** Raider sounding a war horn. Calling the guild together. */
  horn: { src: '/images/app/horn.webp', width: 769, height: 800 },
  /** Sealed letter and key. Invite codes. */
  invite: { src: '/images/app/invite.webp', width: 800, height: 657 },
  /** Officer planting a banner. Starting a guild or a team. */
  banner: { src: '/images/app/banner.webp', width: 800, height: 792 },
  /** Gnome looking into an empty chest. No loot yet. */
  empty: { src: '/images/app/empty.webp', width: 800, height: 650 },
  /** Officer asleep at an empty tray. Nothing to do yet. */
  asleep: { src: '/images/app/asleep.webp', width: 800, height: 714 },
  /** Guard holding up a hand. Officers only. */
  guard: { src: '/images/app/guard.webp', width: 751, height: 800 },
} as const

export type PaintedArtName = keyof typeof PAINTED_ART

interface PaintedArtProps {
  name: PaintedArtName
  /** Set the size here, for example `h-40 w-auto`. */
  className?: string
  /** Load straight away, for art in a dialog that opens on page load. */
  priority?: boolean
  /** Widest the picture is drawn, so phones fetch a small file. */
  sizes?: string
}

export function PaintedArt({ name, className, priority, sizes = '400px' }: PaintedArtProps) {
  const art = PAINTED_ART[name]
  return (
    <Image
      src={art.src}
      alt=""
      width={art.width}
      height={art.height}
      sizes={sizes}
      priority={priority}
      draggable={false}
      className={cn('select-none object-contain', className)}
    />
  )
}

interface ArtStageProps {
  children: React.ReactNode
  className?: string
}

/**
 * The lit stage a piece of art stands on: warm light and still rays behind it,
 * fading into the dialog surface. It holds still; only the art on it moves, and
 * only when the step changes.
 */
export function ArtStage({ children, className }: ArtStageProps) {
  return (
    <div className={cn('relative isolate flex items-center justify-center overflow-hidden', className)}>
      <div aria-hidden="true" className="art-stage-glow absolute inset-0 -z-10" />
      <div aria-hidden="true" className="art-stage-rays absolute inset-0 -z-10" />
      {children}
    </div>
  )
}
