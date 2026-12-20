'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Modal, ModalTitle, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { ArtStage } from '@/components/ui/painted-art'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { trackClientEvent } from '@/utils/analytics/client'
import {
  FOREVER_CREATE_PATH,
  announcementEventProps,
  foreverModalSeenKey,
  getBrowserStorage,
  safeSetItem,
  shouldShowForeverModal,
} from '@/lib/announcements'

// Approved copy (D-01), locked 2026-09-27; PARAGRAPH_2 rewritten 2026-12-15
// because the raids have opened, and 2026-12-19 because new guilds start on
// ranked items. Kept as module-level string
// constants with straight apostrophes so JSX needs no entity escaping.
const TITLE = 'WoW Forever is here'
const PARAGRAPH_1 =
  "You can now set up a LootList+ guild for World of Warcraft: Forever. Pick WoW Forever when you create a guild, then choose your region and ruleset instead of a realm."
const PARAGRAPH_2 =
  "Barrow Deeps, Hyjal Summit and Onyxia's Lair are ready to use. Once your guild is set up, raiders can rank the drops they want most."
const CTA_LABEL = 'Create a Forever guild'
const DISMISS_LABEL = 'Not now'

interface ForeverAnnouncementModalProps {
  /** Delay before the dialog opens, letting the page paint first (D-01). */
  delayMs?: number
}

/**
 * Signed-in-only WoW Forever announcement dialog (D-01). Mounted once in
 * app/(app)/AppLayout.client.tsx; shows at most once per user per browser.
 *
 * The shared Modal owns the dialog semantics: its container is the single
 * dialog, named by ModalTitle through Modal's title context and described by
 * the two paragraphs through aria-describedby. Modal also supplies the Tab trap, initial
 * focus on the first control (Not now), Escape and focus restore on close,
 * makes the page behind the dialog inert while it is open and removes its
 * transitions under prefers-reduced-motion (GH #304 follow-up). Do not add a
 * second dialog element or a local focus trap here: that nesting left the
 * real dialog without an accessible name (GH #304).
 */
export default function ForeverAnnouncementModal({ delayMs = 800 }: ForeverAnnouncementModalProps) {
  const { loading, user, activeGuild } = useGuildContext()
  const [open, setOpen] = useState(false)
  const closedRef = useRef(false)
  const viewedRef = useRef(false)
  const bodyId = useId()

  const userId = user?.id ?? null
  const guildId = activeGuild?.id ?? null
  const guildGame = activeGuild?.game ?? null

  useEffect(() => {
    if (closedRef.current) {
      return
    }
    if (
      !shouldShowForeverModal(
        { loading, userId, guild: activeGuild ?? null },
        getBrowserStorage()
      )
    ) {
      return
    }
    const timer = setTimeout(() => {
      setOpen(true)
      if (!viewedRef.current) {
        viewedRef.current = true
        trackClientEvent('announcement_viewed', announcementEventProps('app_modal'))
      }
    }, delayMs)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, userId, guildId, guildGame, delayMs])

  const handleClose = useCallback(
    (action: 'dismiss' | 'cta') => {
      if (userId) {
        safeSetItem(getBrowserStorage(), foreverModalSeenKey(userId), '1')
      }
      closedRef.current = true
      setOpen(false)
      trackClientEvent(
        action === 'dismiss' ? 'announcement_dismissed' : 'announcement_cta_clicked',
        announcementEventProps('app_modal')
      )
    },
    [userId]
  )

  return (
    <Modal open={open} onClose={() => handleClose('dismiss')} size="sm" aria-describedby={bodyId}>
      {/* The art scrolls with the words, so a short screen still shows the text. */}
      <ModalBody className="p-0 sm:p-0 text-center">
        <ArtStage className="h-[min(180px,30vh)] sm:h-[min(208px,30vh)]">
          <Image
            src="/images/expansions/ForeverLogo.webp"
            alt=""
            width={274}
            height={224}
            className="h-[80%] w-auto"
          />
        </ArtStage>
        <div className="px-4 pb-4 sm:px-6 sm:pb-6">
          <ModalTitle className="text-24 font-bold">{TITLE}</ModalTitle>
          <div id={bodyId} className="mt-3 space-y-3 text-14 text-foreground-secondary text-pretty">
            <p>{PARAGRAPH_1}</p>
            <p>{PARAGRAPH_2}</p>
          </div>
        </div>
      </ModalBody>
      <ModalFooter className="flex-col-reverse sm:flex-row">
        <Button variant="outline" className="w-full sm:w-auto" onClick={() => handleClose('dismiss')}>
          {DISMISS_LABEL}
        </Button>
        <Button variant="primary" asChild className="w-full sm:w-auto">
          <Link href={FOREVER_CREATE_PATH} onClick={() => handleClose('cta')}>
            {CTA_LABEL}
          </Link>
        </Button>
      </ModalFooter>
    </Modal>
  )
}
