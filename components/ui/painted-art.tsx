import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * The painted cast, in the same style as the getlootlist.com hero: people of all
 * eight original races, a few animals and a few objects. They wear the LootList+
 * emblem, not Horde or Alliance colours, so every guild can see them.
 *
 * Use them for moments (a welcome, a genuine empty screen, an announcement),
 * never beside data, errors or a filter that matched nothing. Each scene belongs
 * to one moment, so a new screen gets a new picture. Page titles have their own
 * small objects, see page-emblem.tsx.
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
  /** Raider trying on a helmet. Creating a character. */
  character: { src: '/images/app/character.webp', width: 716, height: 800 },
  /** Guard sitting on a chained chest with the key. Needs Premium. */
  locked: { src: '/images/app/locked.webp', width: 758, height: 800 },
  /** Guild banker checking a coin. Donations. */
  bank: { src: '/images/app/bank.webp', width: 800, height: 728 },
  /** Tauren swinging the winning hammer, gnome cheering on the shoulder. Loot is yours. */
  award: { src: '/images/app/award.webp', width: 800, height: 784 },
  /** Troll running with a scroll. A ranked list is on its way to the officers. */
  courier: { src: '/images/app/courier.webp', width: 739, height: 800 },
  /** Night elf sending an owl with a list tied in five ribbons. Five needs are sent. */
  owl: { src: '/images/app/owl.webp', width: 626, height: 743 },
  /** Undead apothecary studying a beetle. Thanks for the feedback. */
  bug: { src: '/images/app/bug.webp', width: 800, height: 598 },
  /** Mage waving at an orc through a portal. Join with Discord. */
  portal: { src: '/images/app/portal.webp', width: 800, height: 682 },
  /** A door with a key in it, light behind. Join with an invite code. */
  door: { src: '/images/app/door.webp', width: 562, height: 800 },
  /** Six races around a table, mugs up. You joined the guild. */
  mugs: { src: '/images/app/mugs.webp', width: 800, height: 574 },
  /** Scout with a spyglass. No guilds in sight. */
  spyglass: { src: '/images/app/spyglass.webp', width: 800, height: 734 },
  /** Tauren alone at a campfire. Not in a guild yet. */
  campfire: { src: '/images/app/campfire.webp', width: 800, height: 580 },
  /** Raven on a pile of letters. No invite codes yet. */
  raven: { src: '/images/app/raven.webp', width: 688, height: 800 },
  /** Undead raider being measured by a gnome. A list needs a character first. */
  tailor: { src: '/images/app/tailor.webp', width: 757, height: 800 },
  /** Armour on a stand, nobody in it. No characters yet. */
  armorstand: { src: '/images/app/armorstand.webp', width: 511, height: 800 },
  /** Squire beside an empty podium. No rankings yet. */
  podium: { src: '/images/app/podium.webp', width: 800, height: 630 },
  /** Orc drawing wishes in crayon. No priority items yet. */
  crayons: { src: '/images/app/crayons.webp', width: 800, height: 542 },
  /** Troll shaking out an empty pack. No loot of your own yet. */
  bags: { src: '/images/app/bags.webp', width: 800, height: 770 },
  /** A bare weapon rack. The guild has no loot history yet. */
  rack: { src: '/images/app/rack.webp', width: 800, height: 758 },
  /** Night elf sentinel with a finger to the lips. The audit log is for officers. */
  sentinel: { src: '/images/app/sentinel.webp', width: 677, height: 800 },
  /** A chained book. The audit log needs a plan. */
  lockedtome: { src: '/images/app/lockedtome.webp', width: 800, height: 691 },
  /** Night guard yawning, owl asleep on the helmet. Nothing in the audit log. */
  nightwatch: { src: '/images/app/nightwatch.webp', width: 502, height: 800 },
  /** Bank vault door. Donations are for officers. */
  vault: { src: '/images/app/vault.webp', width: 734, height: 800 },
  /** Donation box with a cat asleep on the lid. Donation bonuses are off. */
  donationbox: { src: '/images/app/donationbox.webp', width: 800, height: 743 },
  /** Tauren and gnome planning over a map. No raid teams yet. */
  wartable: { src: '/images/app/wartable.webp', width: 800, height: 585 },
  /** Dragon asleep on its gold. No raids to show yet. */
  dragon: { src: '/images/app/dragon.webp', width: 800, height: 655 },
  /** Orc hugging a tagged sword. No reserve runs yet. */
  reserve: { src: '/images/app/reserve.webp', width: 796, height: 800 },
  /** A signpost with blank boards. No guild to connect. */
  signpost: { src: '/images/app/signpost.webp', width: 586, height: 800 },
  /** Officer showing the raider a book. Help. */
  tome: { src: '/images/app/tome.webp', width: 800, height: 626 },
  /** Dwarf smith lifting a legendary hammer off the anvil. The Premium offer. */
  forge: { src: '/images/app/forge.webp', width: 545, height: 800 },
  /** Gryphon delivering a ribboned chest. Premium is on. */
  gryphon: { src: '/images/app/gryphon.webp', width: 519, height: 585 },
  /** Human and orc captains, each with a banner. More than one raid team. */
  captains: { src: '/images/app/captains.webp', width: 800, height: 761 },
  /** Undead scribe and a very long scroll. The officer activity feed. */
  scribe: { src: '/images/app/scribe.webp', width: 668, height: 800 },
  /** Troll healer running with a lantern. Priority support. */
  healer: { src: '/images/app/healer.webp', width: 733, height: 800 },
  /** Gnome building a clockwork chest. Support development. */
  tinkerer: { src: '/images/app/tinkerer.webp', width: 656, height: 800 },
  /** Sooty gnome in the bits of a machine that just blew up. The app broke. */
  backfire: { src: '/images/app/backfire.webp', width: 797, height: 800 },
  /** Four strangers at a dungeon door, waving you over. A reserve run's invite. */
  meetup: { src: '/images/app/meetup.webp', width: 800, height: 711 },
  /** Troll tying a name tag to a dagger. Your reserves are in. */
  nametag: { src: '/images/app/nametag.webp', width: 713, height: 800 },
  /** Lost tauren with a map. That reserve run is not there. */
  lostmap: { src: '/images/app/lostmap.webp', width: 575, height: 800 },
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
