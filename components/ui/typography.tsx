import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { PageEmblem, type PageEmblemName } from './page-emblem'

/**
 * Typography Components - LootList+ Design System
 *
 * Font Size Scale (from Tailwind config):
 * - xs: 10px - Tiny labels, badges
 * - sm: 12px - Labels, captions, helper text
 * - base: 13px - Default body text
 * - md: 14px - Larger body text
 * - lg: 16px - Emphasized text, large body
 * - xl: 18px - Small headings (h4)
 * - 2xl: 20px - Medium headings (h3)
 * - 3xl: 24px - Section headings (h2)
 * - 4xl: 32px - Large headings
 * - 5xl: 42px - Page titles (h1)
 */

// =============================================================================
// HEADING COMPONENT
// =============================================================================

const headingVariants = cva('text-foreground text-balance', {
  variants: {
    level: {
      1: 'text-5xl font-bold leading-tight',      // 42px - Page titles
      2: 'text-3xl font-bold',                     // 24px - Section headers
      3: 'text-2xl font-semibold',                 // 20px - Subsections
      4: 'text-xl font-semibold',                  // 18px - Small sections
      5: 'text-lg font-medium',                    // 16px - Card titles
      6: 'text-base font-medium',                  // 13px - Mini headers
    },
  },
  defaultVariants: {
    level: 1,
  },
})

export interface HeadingProps
  extends React.HTMLAttributes<HTMLHeadingElement>,
    VariantProps<typeof headingVariants> {
  /** Heading level (1-6), determines both element and styling */
  level?: 1 | 2 | 3 | 4 | 5 | 6
  /** Override the rendered element (useful for SEO when visual style differs from semantic level) */
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span'
  /** Painted object in front of a page title. One per page, see page-emblem.tsx. */
  emblem?: PageEmblemName
}

const Heading = React.forwardRef<HTMLHeadingElement, HeadingProps>(
  ({ className, level = 1, as, emblem, children, ...props }, ref) => {
    const Tag = as || (`h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6')

    return (
      <Tag
        ref={ref}
        className={cn(headingVariants({ level }), className)}
        {...props}
      >
        {emblem && <PageEmblem name={emblem} className={level === 1 ? undefined : 'size-8 mr-2'} />}
        {children}
      </Tag>
    )
  }
)
Heading.displayName = 'Heading'

// =============================================================================
// TEXT COMPONENT
// =============================================================================

const textVariants = cva('text-pretty', {
  variants: {
    size: {
      xs: 'text-xs',       // 10px
      sm: 'text-sm',       // 12px
      base: 'text-base',   // 13px
      md: 'text-md',       // 14px
      lg: 'text-lg',       // 16px
    },
    weight: {
      normal: 'font-normal',
      medium: 'font-medium',
      semibold: 'font-semibold',
      bold: 'font-bold',
    },
    textColor: {
      default: 'text-foreground',
      secondary: 'text-foreground-secondary',
      muted: 'text-muted-foreground',
      accent: 'text-accent',
      success: 'text-success',
      destructive: 'text-destructive',
    },
  },
  defaultVariants: {
    size: 'base',
    weight: 'normal',
    textColor: 'default',
  },
})

export interface TextProps
  extends Omit<React.HTMLAttributes<HTMLElement>, 'color'>,
    VariantProps<typeof textVariants> {
  /** Render as a different element */
  as?: 'p' | 'span' | 'div' | 'label'
  /** Text color variant (renamed to avoid conflict with HTML color attribute) */
  color?: 'default' | 'secondary' | 'muted' | 'accent' | 'success' | 'destructive'
}

function Text({
  className,
  size,
  weight,
  color,
  as: Tag = 'p',
  children,
  ...props
}: TextProps) {
  return (
    <Tag
      className={cn(textVariants({ size, weight, textColor: color }), className)}
      {...props}
    >
      {children}
    </Tag>
  )
}
Text.displayName = 'Text'

// =============================================================================
// HEADLINE WORD
// =============================================================================

/**
 * The one orange word or guild name in a headline, in the game font. It takes the
 * headline's weight, and runs a tenth larger because Friz Quadrata has shorter
 * capitals than Poppins. Both match the website.
 */
const HeadlineWord = ({ children }: { children: React.ReactNode }) => (
  <span className="font-wow text-[1.1em] leading-none text-accent">{children}</span>
)

export { Heading, headingVariants, HeadlineWord, Text, textVariants }
