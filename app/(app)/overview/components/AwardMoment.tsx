'use client'

import { useEffect, useState } from 'react'
import ItemLink from '@/app/components/ItemLink'
import { MomentModal } from '@/components/ui/moment-modal'
import { NEED_BOSS_NAME } from '@/domain/loot/needs'
import { getBrowserStorage } from '@/lib/announcements'
import { awardsToCelebrate, rememberCelebrated } from '@/lib/award-moment'

export interface AwardMomentItem {
  id: string
  item_name: string
  /** Null for a need award, which has no Wowhead item. */
  wowhead_id: number | null
  boss_name: string
  raid_tier_name: string
  awarded_date: string
}

interface AwardMomentProps {
  /** Recorded awards for this character. Pass none while loading or after a failed read. */
  awards: readonly AwardMomentItem[]
  characterName?: string
  /** Lets the page settle first. Tests pass 0. */
  delayMs?: number
}

// Awaiting owner sign-off, see finding 63 in UX-OVERHAUL-2026-12.md.
export const AWARD_MOMENT_COPY = {
  titleOne: 'This one is',
  titleMany: (count: number) => `${count} drops, all`,
  highlight: 'yours',
  body: (count: number, name?: string) =>
    `Your officers awarded ${count === 1 ? 'it' : 'them'} to ${name || 'you'}. Grats!`,
  close: 'Loot it',
} as const

/** Where it dropped, leaving out the stand-ins the page uses for a missing name. */
function sourceLine(award: AwardMomentItem): string {
  return [award.boss_name, award.raid_tier_name]
    .filter((part) => part && part !== NEED_BOSS_NAME && !part.startsWith('Unknown'))
    .join(' · ')
}

/**
 * The one screen every raider is here for: an officer gave you something. Shows
 * once per award on each device, for awards from the last week.
 */
export default function AwardMoment({ awards, characterName, delayMs = 1200 }: AwardMomentProps) {
  // Kept apart from the props so a background refresh cannot empty an open dialog.
  const [shown, setShown] = useState<readonly AwardMomentItem[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (open || awardsToCelebrate(awards, getBrowserStorage()).length === 0) return
    let timer: ReturnType<typeof setTimeout>
    const tryOpen = () => {
      // Wait behind any other dialog, such as the welcome or an announcement.
      if (document.querySelector('[role="dialog"]')) {
        timer = setTimeout(tryOpen, 1000)
        return
      }
      const storage = getBrowserStorage()
      const fresh = awardsToCelebrate(awards, storage)
      // Remember first: a browser that cannot remember would show this every visit.
      if (fresh.length === 0 || !rememberCelebrated(fresh.map((award) => award.id), storage)) return
      setShown(fresh)
      setOpen(true)
    }
    timer = setTimeout(tryOpen, delayMs)
    return () => clearTimeout(timer)
  }, [awards, open, delayMs])

  return (
    <MomentModal
      open={open}
      onClose={() => setOpen(false)}
      art="award"
      title={shown.length > 1 ? AWARD_MOMENT_COPY.titleMany(shown.length) : AWARD_MOMENT_COPY.titleOne}
      highlight={AWARD_MOMENT_COPY.highlight}
      closeLabel={AWARD_MOMENT_COPY.close}
    >
      <ul className="space-y-2">
        {shown.map((award) => {
          const source = sourceLine(award)
          return (
            <li key={award.id} className="rounded-xl border border-border bg-muted px-4 py-3">
              <ItemLink
                name={award.item_name}
                wowheadId={award.wowhead_id}
                className="text-16 font-semibold"
              />
              {source && <p className="mt-0.5 text-12 text-muted-foreground">{source}</p>}
            </li>
          )
        })}
      </ul>
      <p>{AWARD_MOMENT_COPY.body(shown.length, characterName)}</p>
    </MomentModal>
  )
}
