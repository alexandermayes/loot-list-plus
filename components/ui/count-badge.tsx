import * as React from 'react'

import { cn } from '@/lib/utils'

export interface CountBadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  count: number
}

/**
 * Number badge for navigation items. The minimum width matches the height, so
 * one digit is a circle and longer numbers widen into a pill.
 */
export function CountBadge({ count, className, ...props }: CountBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-11 font-bold leading-none text-accent-foreground',
        className
      )}
      {...props}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
