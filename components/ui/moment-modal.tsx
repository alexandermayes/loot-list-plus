'use client'

import { useId, useRef, type ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { Modal, ModalTitle, ModalBody, ModalFooter } from './modal'
import { Button } from './button'
import { ArtStage, PaintedArt, type PaintedArtName } from './painted-art'
import { HeadlineWord } from './typography'

interface MomentModalProps {
  open: boolean
  onClose: () => void
  art: PaintedArtName
  /** Plain lead-in, then the one word or name set in the game's own typeface. */
  title: string
  highlight: string
  children: ReactNode
  /** Closes the dialog; it only says how the reader answers. */
  closeLabel: string
}

/**
 * A moment worth stopping for: painted art on the lit stage, one line with one
 * word in Friz Quadrata, and a single button. Use it once per event, never for
 * a question, an error or something that happens every day; those are a toast or
 * a ConfirmModal.
 */
export function MomentModal({
  open,
  onClose,
  art,
  title,
  highlight,
  children,
  closeLabel,
}: MomentModalProps) {
  const bodyId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)

  return (
    <Modal open={open} onClose={onClose} size="sm" className="relative" aria-describedby={bodyId} initialFocusRef={closeRef}>
      {/* The art scrolls with the words and shrinks on a short screen, so the words stay in view. */}
      <ModalBody className="overflow-x-hidden p-0 text-center sm:p-0">
        <ArtStage className="h-[min(220px,30vh)] sm:h-[min(260px,34vh)]">
          <PaintedArt
            name={art}
            priority
            className="h-[89%] w-auto max-w-full animate-fade-in motion-reduce:animate-none"
          />
        </ArtStage>
        <div className="px-5 pb-5 pt-2 sm:px-8 sm:pb-6">
          <ModalTitle className="text-24 font-bold text-balance [overflow-wrap:anywhere] sm:text-28">
            {title} <HeadlineWord>{highlight}</HeadlineWord>
          </ModalTitle>
          <div id={bodyId} className="mt-3 space-y-3 text-14 text-foreground-secondary text-pretty">
            {children}
          </div>
        </div>
      </ModalBody>

      <ModalFooter className="justify-center">
        {/* Gets the keyboard: the words above can hold a link, which would otherwise take it. */}
        <Button ref={closeRef} className="w-full sm:w-auto sm:min-w-40" onClick={onClose}>
          {closeLabel}
        </Button>
      </ModalFooter>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={20} />
      </button>
    </Modal>
  )
}
