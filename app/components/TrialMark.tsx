import { cn } from '@/lib/utils'

/**
 * Marks a trial member next to their name.
 *
 * A fill with its own foreground, because DESIGN.md rules out status colours
 * as text on a light surface: yellow "(T)" read 1.98:1 there.
 *
 * `relative` keeps the screen-reader text inside the mark. Without it the text
 * is positioned against an ancestor outside the sheet's sideways scroller, so
 * a mark far to the right made the whole page 2411px wide at 1440.
 */
export function TrialMark({ className }: { className?: string }) {
  return (
    <span
      title="Trial member"
      className={cn(
        'relative inline-flex h-4 items-center rounded px-1 align-middle text-11 font-semibold leading-none bg-warning text-warning-foreground',
        className
      )}
    >
      T<span className="sr-only"> (trial member)</span>
    </span>
  )
}
