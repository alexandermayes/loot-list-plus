import { parseDay } from '@/utils/date'

/**
 * Marks an item on a Loot List that the raider has already won, with the day
 * it was awarded. Leading an item never shows this; only a recorded award does.
 */
export function WonMark({ awardedDate }: { awardedDate: string }) {
  const day = parseDay(awardedDate)
  return (
    <span
      title={`Awarded ${day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
      className="text-11 font-medium px-1.5 py-0.5 rounded bg-success text-success-foreground whitespace-nowrap shrink-0"
    >
      Won {day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
    </span>
  )
}
