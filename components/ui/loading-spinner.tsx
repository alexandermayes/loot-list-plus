import { cn } from '@/lib/utils'

/**
 * Spinner: a thin ring with one rounded arc, drawn in the current text colour.
 *
 * Use it only where the shape of what is coming is unknown or the wait belongs
 * to an action (a button, a refresh). When the layout is known, draw a
 * Skeleton instead. With reduced motion it turns at half speed rather than
 * stopping, because a frozen spinner reads as a hang.
 *
 * Sizes: xs 12px, sm 14px, default 16px, lg 20px, xl 24px. Inside a Button the
 * button sets the size.
 */
interface SpinnerProps {
  size?: 'xs' | 'sm' | 'default' | 'lg' | 'xl'
  className?: string
}

const spinnerSizes = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  default: 'w-4 h-4',
  lg: 'w-5 h-5',
  xl: 'w-6 h-6',
}

export function Spinner({ size = 'default', className }: SpinnerProps) {
  return (
    <svg
      aria-hidden="true"
      data-spinner=""
      className={cn('shrink-0 animate-spinner', spinnerSizes[size], className)}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2.5" opacity="0.2" />
      <path
        d="M21.5 12A9.5 9.5 0 0 0 12 2.5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * LoadingSpinner: a centred spinner with an optional line under it, for a
 * region whose shape is unknown (search results, a picker that is fetching).
 * It announces itself to screen readers and waits 150ms before it appears, so
 * a quick answer never flashes it.
 *
 * Sizes: sm for inline and card regions, default for content areas, lg for a
 * whole screen.
 */
interface LoadingSpinnerProps {
  className?: string
  /** Shown under the spinner and read to screen readers. Name what is loading */
  text?: string
  size?: 'sm' | 'default' | 'lg'
}

const loadingSpinnerSizes = {
  sm: 'default',
  default: 'lg',
  lg: 'xl',
} as const

export function LoadingSpinner({
  className,
  text,
  size = 'default'
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-foreground-muted animate-loading-in',
        className,
      )}
    >
      <Spinner size={loadingSpinnerSizes[size]} />
      {text ? (
        <p className="text-sm text-foreground-muted">{text}</p>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  )
}
