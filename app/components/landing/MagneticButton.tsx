'use client'

import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Spinner } from '@/components/ui/loading-spinner'
import { cn } from '@/lib/utils'

interface MagneticButtonProps {
  children: React.ReactNode
  className?: string
  as?: 'button' | 'a'
  href?: string
  onClick?: (e: React.MouseEvent) => void
  strength?: number
  /**
   * The click started a wait (a checkout redirect). The button disables
   * itself, keeps its colour and width, and swaps its label for a spinner;
   * screen readers still hear the label, with the button marked busy.
   * Buttons only.
   */
  loading?: boolean
  /** Buttons only. A disabled button that is not loading dims. */
  disabled?: boolean
}

export default function MagneticButton({
  children,
  className,
  as = 'button',
  href,
  onClick,
  strength = 0.3,
  loading = false,
  disabled = false,
}: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ x: 0, y: 0 })

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    setPosition({
      x: (e.clientX - centerX) * strength,
      y: (e.clientY - centerY) * strength,
    })
  }

  const handleMouseLeave = () => {
    setPosition({ x: 0, y: 0 })
  }

  const Component = as === 'a' ? 'a' : 'button'

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={{ x: position.x, y: position.y }}
      transition={{ type: 'spring', stiffness: 200, damping: 15, mass: 0.5 }}
      className="inline-block"
    >
      {Component === 'a' ? (
        <a href={href} onClick={onClick} className={className}>
          {children}
        </a>
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled || loading}
          aria-busy={loading || undefined}
          className={cn(
            className,
            loading && 'relative',
            'disabled:cursor-default [&:disabled:not([aria-busy=true])]:opacity-50',
          )}
        >
          {loading ? (
            <>
              <span className="opacity-0">{children}</span>
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                <Spinner className="animate-fade-in" />
              </span>
            </>
          ) : (
            children
          )}
        </button>
      )}
    </motion.div>
  )
}
