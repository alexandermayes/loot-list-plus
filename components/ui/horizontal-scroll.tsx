'use client'

import { useRef, useState, useEffect, useCallback, ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { cn } from '@/lib/utils'

interface HorizontalScrollProps {
  children: ReactNode
  className?: string
  containerClassName?: string
  scrollAmount?: number
  showFade?: boolean
}

export function HorizontalScroll({
  children,
  className,
  containerClassName,
  scrollAmount = 200,
  showFade = true
}: HorizontalScrollProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollState, setScrollState] = useState({ canScrollLeft: false, canScrollRight: false })

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return

    const { scrollLeft, scrollWidth, clientWidth } = el
    const maxScroll = scrollWidth - clientWidth

    setScrollState({
      canScrollLeft: scrollLeft > 5,
      canScrollRight: scrollLeft < maxScroll - 5
    })
  }, [])

  useEffect(() => {
    updateScrollState()

    // Also check on resize
    const handleResize = () => updateScrollState()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [updateScrollState, children])

  const handleScroll = useCallback(() => {
    updateScrollState()
  }, [updateScrollState])

  const scrollLeft = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: -scrollAmount, behavior: 'smooth' })
  }, [scrollAmount])

  const scrollRight = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: scrollAmount, behavior: 'smooth' })
  }, [scrollAmount])

  const showArrows = scrollState.canScrollLeft || scrollState.canScrollRight

  const arrowButtonClass = cn(
    'flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-all duration-200',
    'bg-background-elevated border border-border hover:bg-muted hover:border-border-strong text-foreground cursor-pointer shadow-sm'
  )

  return (
    <div className={cn('relative overflow-visible', containerClassName)}>
      {/* Scroll Container */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn(
          // Scroll padding keeps a focused child out from under the arrow buttons.
          'overflow-x-auto scrollbar-hide -my-1 py-1 scroll-px-10',
          className
        )}
        style={showFade ? {
          maskImage: `linear-gradient(to right, ${scrollState.canScrollLeft ? 'transparent' : 'black'}, black ${scrollState.canScrollLeft ? '16px' : '0px'}, black calc(100% - ${scrollState.canScrollRight ? '16px' : '0px'}), ${scrollState.canScrollRight ? 'transparent' : 'black'})`,
          WebkitMaskImage: `linear-gradient(to right, ${scrollState.canScrollLeft ? 'transparent' : 'black'}, black ${scrollState.canScrollLeft ? '16px' : '0px'}, black calc(100% - ${scrollState.canScrollRight ? '16px' : '0px'}), ${scrollState.canScrollRight ? 'transparent' : 'black'})`
        } : undefined}
      >
        {children}
      </div>

      {/* Left Arrow - Floating overlay, hidden when at start */}
      {showArrows && scrollState.canScrollLeft && (
        <button
          onClick={scrollLeft}
          className={cn(arrowButtonClass, 'absolute left-0 top-1/2 -translate-y-1/2 z-10 hidden sm:flex')}
          aria-label="Scroll left"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
        </button>
      )}

      {/* Right Arrow - Floating overlay, hidden when at end */}
      {showArrows && scrollState.canScrollRight && (
        <button
          onClick={scrollRight}
          className={cn(arrowButtonClass, 'absolute right-0 top-1/2 -translate-y-1/2 z-10 hidden sm:flex')}
          aria-label="Scroll right"
        >
          <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
        </button>
      )}

      {/* Mobile arrows - grouped on right side */}
      {showArrows && (
        <div className="flex items-center gap-1 absolute right-0 top-1/2 -translate-y-1/2 z-10 sm:hidden">
          {scrollState.canScrollLeft && (
            <button
              onClick={scrollLeft}
              className={arrowButtonClass}
              aria-label="Scroll left"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
            </button>
          )}
          {scrollState.canScrollRight && (
            <button
              onClick={scrollRight}
              className={arrowButtonClass}
              aria-label="Scroll right"
            >
              <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
