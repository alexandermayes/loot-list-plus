import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Loading primitives: the one place a placeholder's look is decided.
 *
 * Skeleton is a bone: a muted shape the size of what will replace it. Every
 * bone on the screen shares one light sweep (`.skeleton` in globals.css pins
 * the gradient to the viewport), so a page reads as one loading surface, not
 * forty blinking boxes. Bones wait 150ms before they fade in, so a load that
 * finishes quickly never flashes a placeholder at all. With reduced motion the
 * sweep stops and the bones are simply there.
 *
 * Bones are decoration (`aria-hidden`). Wrap a loading screen in
 * `LoadingRegion` so a screen reader hears what is loading.
 *
 * Common shapes:
 * - Text line: <SkeletonText className="text-sm" />, sized by the text it stands in for
 * - Avatar:    <Skeleton className="h-10 w-10 rounded-full" />
 * - Button:    <Skeleton className="h-11 w-32 rounded-pill" />
 * - Card body: <Skeleton className="h-32 w-full rounded-xl" />
 */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      data-skeleton=""
      className={cn("skeleton rounded-md", className)}
      {...props}
    />
  )
}

/**
 * Lines of text that are not here yet. Each line is exactly one line box of
 * the surrounding text size (set it with a text class on `className`), so
 * nothing moves when the words arrive. The last of several lines is shorter,
 * the way a paragraph ends.
 */
function SkeletonText({
  lines = 1,
  className,
  lineClassName,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  lines?: number
  /** Extra classes for every bone, for example a fixed width */
  lineClassName?: string
}) {
  return (
    <div aria-hidden="true" className={cn("w-full", className)} {...props}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="flex h-[1.5em] items-center">
          <Skeleton
            className={cn(
              "h-[0.7em] w-full rounded-sm",
              lines > 1 && i === lines - 1 && "w-3/5",
              lineClassName,
            )}
          />
        </div>
      ))}
    </div>
  )
}

/**
 * The wrapper for any loading screen or loading region. It tells assistive
 * technology the region is busy and names what is coming ("Loading
 * attendance"), while the bones inside stay hidden from it.
 */
function LoadingRegion({
  label,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  /** Read to screen readers, for example "Loading attendance" */
  label: string
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-loading-region=""
      className={className}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export { Skeleton, SkeletonText, LoadingRegion }
