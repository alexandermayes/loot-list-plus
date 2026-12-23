'use client'

import { useId, type ComponentProps } from 'react'

import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SUBMISSION_NOTE_MAX_LENGTH } from '@/domain/loot/submission-note'
import { cn } from '@/lib/utils'

// Proposed copy; owner sign-off is pending.
export const SUBMISSION_NOTE_COPY = {
  label: 'Note for officers',
  optional: '(optional)',
  first: 'Only officers see it, when they review your list.',
  resubmit: "Say what changed and why. Only officers see it. Your last note isn't sent again.",
} as const

interface SubmissionNoteFieldProps extends Pick<ComponentProps<'textarea'>, 'className' | 'disabled'> {
  value: string
  onChange: (note: string) => void
  /** Officers already got an earlier version of this list. */
  sentBefore: boolean
}

/** The optional note a raider sends with a loot list, in the ranked editor and the need picker. */
export function SubmissionNoteField({ value, onChange, sentBefore, disabled, className }: SubmissionNoteFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-2 block">
        {SUBMISSION_NOTE_COPY.label}{' '}
        <span className="font-normal text-muted-foreground">{SUBMISSION_NOTE_COPY.optional}</span>
      </Label>
      <Textarea
        id={id}
        size="sm"
        variant="rounded"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={SUBMISSION_NOTE_MAX_LENGTH}
        disabled={disabled}
        aria-describedby={hintId}
      />
      <div className="mt-2 flex items-start justify-between gap-4 text-12 text-foreground-secondary">
        <p id={hintId} className="text-pretty">
          {sentBefore ? SUBMISSION_NOTE_COPY.resubmit : SUBMISSION_NOTE_COPY.first}
        </p>
        {/* The field stops at the limit, so the count says why. */}
        <span className={cn('shrink-0 tabular-nums', value.length >= SUBMISSION_NOTE_MAX_LENGTH && 'font-semibold text-foreground')}>
          {value.length}/{SUBMISSION_NOTE_MAX_LENGTH}
        </span>
      </div>
    </div>
  )
}
