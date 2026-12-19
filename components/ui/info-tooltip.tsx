'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'

/**
 * A small "i" that explains the label beside it. Opens on hover, keyboard
 * focus and tap; closes on Escape, blur, mouse leave and a tap anywhere else.
 *
 * The trigger is a real button, so put it beside a Label and not inside one: a
 * label activates the button it wraps, and its text would open the tooltip.
 */
interface InfoTooltipProps {
  content: string
  className?: string
  iconSize?: number
}

/** Space between the icon and the tooltip, and between the tooltip and the screen edge. */
const GAP = 8

export function InfoTooltip({ content, className, iconSize = 14 }: InfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, arrow: 0, below: false })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  // Set on press: this touch landed on a tooltip that was already open.
  const tapCloses = useRef(false)
  const descriptionId = useId()

  useLayoutEffect(() => {
    if (!open) return

    // Centred above the icon, as long as the whole text stays on screen: near a
    // side it slides in and the arrow keeps pointing at the icon, and with no
    // room above it goes below.
    const place = () => {
      if (!triggerRef.current || !tooltipRef.current) return
      const icon = triggerRef.current.getBoundingClientRect()
      const { offsetWidth, offsetHeight } = tooltipRef.current
      const center = icon.left + icon.width / 2
      const min = offsetWidth / 2 + GAP
      const max = document.documentElement.clientWidth - offsetWidth / 2 - GAP
      const left = Math.max(min, Math.min(center, max))
      const below = icon.top - GAP - offsetHeight < GAP
      setPosition({ top: below ? icon.bottom + GAP : icon.top - GAP, left, arrow: center - left, below })
    }

    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Handled here, so a dialog around the tooltip stays open. On the document
      // because a tooltip opened by hover does not hold focus.
      e.preventDefault()
      setOpen(false)
    }

    const closeOnOutsidePress = (e: PointerEvent) => {
      if (!triggerRef.current?.contains(e.target as Node)) setOpen(false)
    }

    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    document.addEventListener('keydown', closeOnEscape, true)
    document.addEventListener('pointerdown', closeOnOutsidePress, true)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      document.removeEventListener('keydown', closeOnEscape, true)
      document.removeEventListener('pointerdown', closeOnOutsidePress, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="More info"
        aria-describedby={descriptionId}
        className={cn(
          'relative inline-flex items-center cursor-help rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          className
        )}
        // A tap also sends enter and leave, so those two are for mouse and pen.
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') setOpen(true)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch' && !e.currentTarget.matches(':focus-visible')) setOpen(false)
        }}
        // Keyboard focus only. Opening on the focus a press gives would also
        // reopen it whenever the browser window gets focus back.
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) setOpen(true)
        }}
        onBlur={() => setOpen(false)}
        onPointerDown={(e) => {
          tapCloses.current = open && e.pointerType === 'touch'
        }}
        onClick={(e) => {
          // Explaining a row, link or header must not also activate it.
          e.preventDefault()
          e.stopPropagation()
          setOpen(!tapCloses.current)
          tapCloses.current = false
        }}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          className="text-foreground-secondary flex-shrink-0"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
          <text
            x="8"
            y="11.5"
            textAnchor="middle"
            fill="currentColor"
            fontSize="9"
            fontWeight="600"
            fontFamily="system-ui, sans-serif"
          >
            i
          </text>
        </svg>
        {/* A 28px target for fingers. Mouse hover keeps the size of the icon. */}
        <span className="absolute -inset-2 hidden [@media(pointer:coarse)]:block" />
        {/* Always here, so a screen reader can read the text without opening it. */}
        <span id={descriptionId} hidden>{content}</span>
      </button>
      {open && createPortal(
        <span
          ref={tooltipRef}
          className="fixed z-[9999] pointer-events-none"
          style={{
            top: position.top,
            left: position.left,
            transform: position.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
        >
          <Card
            role="tooltip"
            className="block w-[240px] px-3 py-2.5 shadow-lg text-12 leading-relaxed text-foreground-secondary animate-tooltip-fade-in"
          >
            {content}
            <span
              className={cn(
                'absolute -translate-x-1/2 border-[5px] border-transparent',
                position.below ? 'bottom-full border-b-border' : 'top-full border-t-border'
              )}
              style={{ left: `calc(50% + ${position.arrow}px)` }}
            />
          </Card>
        </span>,
        document.body
      )}
    </>
  )
}
