'use client'

import { useRef, useState } from 'react'

import { SubmissionNoteField } from '@/app/components/SubmissionNoteField'
import { Button } from '@/components/ui/button'
import { Modal, ModalBody, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal'

// Proposed copy; owner sign-off is pending. The empty column lines are the ones
// the earlier "Missing selections" confirm used.
const COPY = {
  submit: 'Submit for review',
  resubmit: 'Resubmit for review',
  submitAnyway: 'Submit anyway',
  cancel: 'Keep editing',
  description: 'Officers review your list before it counts for loot.',
}

interface SubmitListDialogProps {
  open: boolean
  onClose: () => void
  /** Sends the list. The dialog shows it is sending until this settles. */
  onSubmit: () => Promise<void>
  /** Officers already got an earlier version of this list. */
  sentBefore: boolean
  /** The item column with nothing in it, when the raider filled only one. */
  emptyColumn: string | null
  note: string
  onNoteChange: (note: string) => void
}

/** The last step before a ranked list goes to officers: an optional note, and a warning when one column is empty. */
export function SubmitListDialog({ open, onClose, onSubmit, sentBefore, emptyColumn, note, onNoteChange }: SubmitListDialogProps) {
  const [sending, setSending] = useState(false)
  // The note is optional, so focus starts on the button and no phone keyboard opens over the dialog.
  const submitRef = useRef<HTMLButtonElement>(null)
  const close = () => { if (!sending) onClose() }

  const submit = async () => {
    setSending(true)
    try {
      await onSubmit()
    } finally {
      setSending(false)
    }
  }

  const action = sentBefore ? COPY.resubmit : COPY.submit
  return (
    <Modal open={open} onClose={close} initialFocusRef={submitRef} aria-describedby="submit-list-description">
      <ModalHeader onClose={close}>
        <ModalTitle>{action}</ModalTitle>
        <ModalDescription id="submit-list-description">{COPY.description}</ModalDescription>
      </ModalHeader>
      <ModalBody className="space-y-4">
        {emptyColumn && (
          <div className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground">
            <p className="font-semibold">Missing {emptyColumn} selections</p>
            <p className="text-foreground-secondary">
              Your {emptyColumn} column is empty. Filling both columns gives you a backup if your first choice is taken.
            </p>
          </div>
        )}
        <SubmissionNoteField value={note} onChange={onNoteChange} sentBefore={sentBefore} disabled={sending} />
      </ModalBody>
      {/* The resubmit label and Keep editing don't fit side by side at 320px. */}
      <ModalFooter className="flex-wrap">
        <Button variant="outline" onClick={close} disabled={sending}>
          {COPY.cancel}
        </Button>
        <Button ref={submitRef} onClick={submit} loading={sending}>
          {emptyColumn ? COPY.submitAnyway : action}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
