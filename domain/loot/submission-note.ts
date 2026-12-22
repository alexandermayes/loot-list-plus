/**
 * The optional note a raider sends to officers with a loot list. It belongs to
 * one submission: the next one replaces it, or removes it when no note is sent.
 */

/** Same limit as loot_submission_notes_note_length_check in the database. */
export const SUBMISSION_NOTE_MAX_LENGTH = 500

export const SUBMISSION_NOTE_ERROR = `Keep your note to ${SUBMISSION_NOTE_MAX_LENGTH} characters or fewer, then submit again.`

/** The submit route's refusal when only the note could not be stored. The list can still go out without one. */
export const SUBMISSION_NOTE_NOT_SAVED_CODE = 'SUBMISSION_NOTE_NOT_SAVED'

export const SUBMISSION_NOTE_NOT_SAVED_ERROR =
  "Couldn't save your note, so your list wasn't sent. Try again, or clear the note to send your list without it."

export type ParsedSubmissionNote = { ok: true; note: string | null } | { ok: false }

/**
 * Reads the note out of a request body. Missing, null and blank all mean no
 * note. JavaScript counts an emoji as two characters and Postgres as one, so a
 * note that passes here always fits the column.
 */
export function parseSubmissionNote(value: unknown): ParsedSubmissionNote {
  if (value === undefined || value === null) return { ok: true, note: null }
  if (typeof value !== 'string') return { ok: false }
  const note = value.trim()
  if (note.length > SUBMISSION_NOTE_MAX_LENGTH) return { ok: false }
  return { ok: true, note: note || null }
}
