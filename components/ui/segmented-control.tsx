'use client'

import { cn } from '@/lib/utils'

export interface SegmentedControlOption<T extends string> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedControlOption<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'default'
  /** Disables every option, e.g. while the change is being saved */
  disabled?: boolean
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'default',
  disabled = false
}: SegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        'inline-flex rounded-[40px] bg-background-elevated border border-border-strong p-0.5',
        className
      )}
    >
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          onClick={() => onChange(option.value)}
          disabled={disabled}
          aria-pressed={value === option.value}
          className={cn(
            'font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed',
            size === 'sm' ? 'px-3 py-1.5 text-12 rounded-[40px]' : 'px-5 py-2.5 text-13 rounded-[40px]',
            value === option.value
              ? 'bg-foreground/10 text-foreground ring-1 ring-inset ring-foreground/50 hover:bg-foreground/15 dark:bg-foreground/20 dark:hover:bg-foreground/25'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
