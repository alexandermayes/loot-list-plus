'use client'

import { useId, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { Card } from '@/components/ui/card'
import { parseDate } from '@/utils/date'
import { RAID_STATES, type YourRaid } from './your-raids'

/** The raider's own raids in words: date, team, what was recorded, and whether it counted. */
export function YourRaids({ raids, teams }: { raids: YourRaid[]; teams: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (raids.length === 0) return null

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-controls={listId}
        className="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-3 text-left text-14 font-medium text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        Which raids counted?
        <HugeiconsIcon icon={ArrowDown01Icon} size={16} className={`shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul id={listId} hidden={!open} className="divide-y divide-border border-t border-border">
        {raids.map(raid => {
          const team = raid.teamId ? teams.find(t => t.id === raid.teamId)?.name : null
          return (
            <li key={raid.id} className="px-4 py-2.5 flex flex-wrap items-baseline justify-between sm:grid sm:grid-cols-[220px_1fr] gap-x-4 gap-y-0.5 text-13">
              <span className="text-foreground tabular-nums">
                {parseDate(raid.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                {team && <span className="text-muted-foreground"> · {team}</span>}
              </span>
              <span className="text-muted-foreground">
                <span className="text-foreground font-medium">{RAID_STATES[raid.state].label}</span> · {raid.reason}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
