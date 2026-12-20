'use client'

import { MomentModal } from '@/components/ui/moment-modal'

// Awaiting owner sign-off, see finding 63 in UX-OVERHAUL-2026-12.md.
export const LIST_SENT_COPY = {
  ranked: { title: 'Your list is', highlight: 'sent' },
  needs: { title: 'Your five are', highlight: 'sent' },
  body: 'An officer reviews it next. It counts for loot as soon as they approve it.',
  close: 'Got it',
} as const

interface ListSentMomentProps {
  open: boolean
  onClose: () => void
  mode: 'ranked' | 'needs'
}

/**
 * Shown the first time a raider sends a list. Sending changes to the same list
 * later is routine, so that keeps its toast or status line.
 */
export function ListSentMoment({ open, onClose, mode }: ListSentMomentProps) {
  return (
    <MomentModal
      open={open}
      onClose={onClose}
      art={mode === 'needs' ? 'owl' : 'courier'}
      title={LIST_SENT_COPY[mode].title}
      highlight={LIST_SENT_COPY[mode].highlight}
      closeLabel={LIST_SENT_COPY.close}
    >
      <p>{LIST_SENT_COPY.body}</p>
    </MomentModal>
  )
}
