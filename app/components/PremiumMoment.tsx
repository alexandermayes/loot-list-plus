'use client'

import { MomentModal } from '@/components/ui/moment-modal'

// Awaiting owner sign-off, see finding 71 in UX-OVERHAUL-2026-12.md.
export const PREMIUM_MOMENT_COPY = {
  title: 'Welcome to',
  highlight: 'Premium',
  body: (guild: string) =>
    `Raid teams, reserve runs, the officer activity feed and Discord bot lookups are on for everyone in ${guild}.`,
  close: 'Got it',
} as const

/** Shown once, when an officer comes back from checkout and Premium is on. */
export function PremiumMoment({ open, onClose, guildName }: { open: boolean; onClose: () => void; guildName?: string }) {
  return (
    <MomentModal
      open={open}
      onClose={onClose}
      art="gryphon"
      title={PREMIUM_MOMENT_COPY.title}
      highlight={PREMIUM_MOMENT_COPY.highlight}
      closeLabel={PREMIUM_MOMENT_COPY.close}
    >
      <p className="[overflow-wrap:anywhere]">{PREMIUM_MOMENT_COPY.body(guildName || 'your guild')}</p>
    </MomentModal>
  )
}
