import { cn } from '@/lib/utils'

/**
 * Marks a trial member next to their name.
 *
 * A fill with its own foreground, because DESIGN.md rules out status colours
 * as text on a light surface: yellow "(T)" read 1.98:1 there.
 */
export function TrialMark({ className }: { className?: string }) {
  return (
    <span
      title="Trial member"
      className={cn(
        'inline-flex h-4 items-center rounded px-1 align-middle text-11 font-semibold leading-none bg-warning text-warning-foreground',
        className
      )}
    >
      T<span className="sr-only"> (trial member)</span>
    </span>
  )
}
