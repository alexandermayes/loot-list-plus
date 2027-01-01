'use client'

import { useRef, useState, type TouchEvent } from 'react'
import { useRouter } from 'next/navigation'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { Modal, ModalTitle, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { ArtStage, PaintedArt } from '@/components/ui/painted-art'
import { HeadlineWord } from '@/components/ui/typography'
import { onboardingSlides, type OnboardingListMode } from '@/lib/onboarding'
import { cn } from '@/lib/utils'

interface OnboardingModalProps {
  open: boolean
  onClose: () => void
  /** Can award loot. Sees the officer version. */
  isOfficer?: boolean
  /** Can open Guild Settings, where the invite codes are. */
  canInvite?: boolean
  guildName?: string
  listMode?: OnboardingListMode
}

const SWIPE_PX = 50

export default function OnboardingModal({
  open,
  onClose,
  isOfficer = false,
  canInvite = false,
  guildName,
  listMode = 'ranked',
}: OnboardingModalProps) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const slides = onboardingSlides({ isOfficer, guildName, listMode })
  const isLast = step === slides.length - 1

  const finish = isOfficer
    ? canInvite
      ? { label: 'Invite my raiders', href: '/guild-settings' }
      : { label: 'Open the Master Sheet', href: '/master-sheet' }
    : { label: listMode === 'needs' ? 'Pick my five' : 'Make my list', href: '/loot-list' }

  const goTo = (target: number) => {
    if (target < 0 || target >= slides.length) return
    setStep(target)
    // Back disappears on the first slide; keep the keyboard on a real control.
    if (target === 0) nextRef.current?.focus()
  }

  const handleTouchStart = (e: TouchEvent) => {
    const { clientX, clientY } = e.touches[0]
    touchStart.current = { x: clientX, y: clientY }
  }

  const handleTouchEnd = (e: TouchEvent) => {
    if (!touchStart.current) return
    const dx = e.changedTouches[0].clientX - touchStart.current.x
    const dy = e.changedTouches[0].clientY - touchStart.current.y
    touchStart.current = null
    // A mostly vertical move is a scroll on a short screen, not a swipe.
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) goTo(step + (dx < 0 ? 1 : -1))
  }

  const handleNext = () => {
    if (!isLast) {
      goTo(step + 1)
      return
    }
    onClose()
    router.push(finish.href)
  }

  return (
    <Modal open={open} onClose={onClose} size="default" className="relative">
      <ModalBody
        className="p-0 sm:p-0 overflow-x-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Every scene is in place from the start, so Next never waits on a picture.
            The vh cap keeps the words in view on a short screen or at 200% zoom. */}
        <ArtStage className="h-[min(220px,30vh)] sm:h-[min(300px,34vh)]">
          {slides.map((s, i) => (
            <div
              key={s.art}
              className={cn(
                'absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-slow ease-out motion-reduce:transition-none',
                i === step ? 'opacity-100' : 'opacity-0 translate-y-3 scale-95'
              )}
            >
              <PaintedArt name={s.art} priority className="h-[89%] w-auto max-w-full" />
            </div>
          ))}
        </ArtStage>

        {/* The other slides stay in the grid, unseen, so the dialog is as tall as the longest one
            and does not jump between steps. */}
        <div aria-live="polite" className="grid px-5 pb-5 pt-2 text-center sm:px-10 sm:pb-6">
          {slides.map((s, i) => {
            const isCurrent = i === step
            const title = (
              <>
                {s.title} <HeadlineWord>{s.highlight}</HeadlineWord>
              </>
            )
            const titleClass = 'text-24 sm:text-28 font-bold [overflow-wrap:anywhere]'
            return (
              <div
                key={`${s.art}-${isCurrent}`}
                aria-hidden={!isCurrent}
                className={cn(
                  '[grid-area:1/1]',
                  isCurrent ? 'animate-fade-in motion-reduce:animate-none' : 'invisible'
                )}
              >
                {isCurrent ? (
                  <>
                    <p className="sr-only">
                      Step {step + 1} of {slides.length}
                    </p>
                    <ModalTitle className={titleClass}>{title}</ModalTitle>
                  </>
                ) : (
                  <p className={titleClass}>{title}</p>
                )}
                <p className="mt-3 text-14 text-foreground-secondary text-pretty">{s.body}</p>
              </div>
            )
          })}
        </div>
      </ModalBody>

      <ModalFooter className="justify-between gap-4 py-4 sm:py-4">
        <div aria-hidden="true" className="flex items-center gap-2">
          {slides.map((s, i) => (
            <span
              key={s.art}
              className={cn(
                'h-2 rounded-full transition-[width,background-color] duration-normal motion-reduce:transition-none',
                i === step ? 'w-6 bg-accent' : 'w-2 bg-foreground/20'
              )}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <Button variant="ghost" onClick={() => goTo(step - 1)}>
              Back
            </Button>
          )}
          <Button ref={nextRef} onClick={handleNext}>
            {isLast ? finish.label : 'Next'}
            {!isLast && <HugeiconsIcon icon={ArrowRight01Icon} size={18} />}
          </Button>
        </div>
      </ModalFooter>

      {/* Last in the dialog so opening it puts the keyboard on Next, not on Close. */}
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
