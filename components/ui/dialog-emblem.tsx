import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * One painted object per dialog, beside its title. Pages have their own set (page-emblem.tsx)
 * and big moments get a full scene (painted-art.tsx). Do not use one object for two dialogs.
 * Dialogs that delete, reset or remove have none: nothing there should look playful.
 */
export const DIALOG_EMBLEMS = {
  /** Record loot: the sack a boss dropped. */
  'loot-sack': { width: 196, height: 224 },
  /** Reassign loot: a hand passing a ring on. */
  'ring-gauntlet': { width: 224, height: 187 },
  /** Import or edit raid data: the raid notes. */
  clipboard: { width: 208, height: 224 },
  /** Bonus raid day: a starred day. */
  'star-calendar': { width: 224, height: 220 },
  /** Skip raid day: the raid sleeps in. */
  'nightcap-helm': { width: 211, height: 224 },
  /** Unmatched attendee: a stranger. */
  'masked-hood': { width: 197, height: 224 },
  /** Item not found: look it up. */
  magnifier: { width: 217, height: 224 },
  /** A raider's loot: what they carry. */
  backpack: { width: 224, height: 217 },
  /** Create reserve run: call a raid together. */
  'summoning-stone': { width: 157, height: 224 },
  /** Guild bank donation. */
  'coin-purse': { width: 224, height: 197 },
  /** A bonus for many raiders. */
  medals: { width: 168, height: 224 },
  /** Officer notes: a note pinned to the table. */
  'dagger-note': { width: 183, height: 224 },
  /** Loot system settings: the controls. */
  levers: { width: 224, height: 190 },
  /** Guild roles: king, knight and pawn. */
  'game-pieces': { width: 224, height: 224 },
  /** Transfer ownership: the crown changes heads. */
  crown: { width: 224, height: 169 },
  /** Invite code: keys to the guild. */
  'key-ring': { width: 198, height: 224 },
  /** How to rank: best item on the top step. */
  'loot-steps': { width: 184, height: 224 },
  /** Create or edit a raid team: its flag. */
  pennant: { width: 185, height: 224 },
  /** Manage roster: name tokens on a board. */
  'peg-board': { width: 224, height: 205 },
  /** Assign raid days to a team. */
  hourglass: { width: 132, height: 224 },
  /** Battle.net: your character, held in a crystal. */
  'soul-crystal': { width: 174, height: 224 },
  /** Import BiS items: the targets. */
  bullseye: { width: 224, height: 202 },
  /** Paste a BiS list. */
  'paste-pot': { width: 161, height: 224 },
  /** Import gear from WowSims. */
  'training-dummy': { width: 209, height: 224 },
  /** Edit character. */
  'hand-mirror': { width: 170, height: 224 },
  /** Create character: a figure half carved. */
  carving: { width: 141, height: 224 },
  /** Bear or cat: tank or DPS. */
  'bear-cat': { width: 224, height: 224 },
  /** Set item priority: the prize. */
  'gem-laurel': { width: 224, height: 223 },
  /** How loot scores work. */
  scales: { width: 224, height: 205 },
  /** Two raiders compared on one item. */
  'toy-knights': { width: 224, height: 163 },
  /** Copy loot lists for the addon. */
  'clockwork-bird': { width: 210, height: 224 },
  /** Add raid results from the addon. */
  mailbox: { width: 219, height: 224 },
  /** Report a bug: one caught. */
  'beetle-jar': { width: 158, height: 224 },
  /** Create a guild. */
  tabard: { width: 181, height: 224 },
  /** Join a guild. */
  handshake: { width: 224, height: 214 },
  /** Create a guild, before Discord is verified. */
  padlock: { width: 188, height: 224 },
} as const

export type DialogEmblemName = keyof typeof DIALOG_EMBLEMS

/** About as tall as a title with its description, so the header does not grow. */
export function DialogEmblem({ name, className }: { name: DialogEmblemName; className?: string }) {
  const { width, height } = DIALOG_EMBLEMS[name]
  return (
    <Image
      src={`/images/app/emblems/${name}.webp`}
      alt=""
      width={width}
      height={height}
      sizes="96px"
      loading="eager"
      draggable={false}
      className={cn('size-10 shrink-0 select-none object-contain sm:size-12', className)}
    />
  )
}
