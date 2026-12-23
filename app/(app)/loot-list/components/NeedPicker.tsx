'use client'

/**
 * NeedPicker: the five-row list a Discovery group's raider fills in instead of
 * the 50-rank editor (D-11, D-12, D-27).
 *
 * Edits stay off the server until the primary button: the editor's autosave does
 * not run here, because saveSubmission with explicit rankings writes the whole
 * list at once (five picks fanned out over every Discovery tier, D-02). Until
 * then they are kept on this device, so leaving the page does not lose them
 * (LL-04). Both save buttons submit to officer review; nothing is approved here
 * (D-27).
 *
 * All copy was signed off by the owner on 2026-11-11 (04-19), so it sits in one
 * table. The LL-04 lines are logged in the UX audit.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'

import { NeedPickerRow } from '@/app/(app)/loot-list/components/NeedPickerRow'
import { ListSentMoment } from '@/app/components/ListSentMoment'
import { SubmissionNoteField } from '@/app/components/SubmissionNoteField'
import { BudgetLine } from '@/app/components/need-picker/BudgetLine'
import { NeedQuestionSheet } from '@/app/components/need-picker/NeedQuestionSheet'
import type { NeedOptionContext } from '@/app/components/need-picker/NeedQuestionFlow'
import { useGuildContext, type Character } from '@/app/contexts/GuildContext'
import { useLootList, type SaveSubmissionResult } from '@/app/contexts/LootListContext'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-modal'
import { StatusBadge, type SubmissionStatus } from '@/components/ui/status-badge'
import { LoadingRegion, NeedPickerSkeleton } from '@/components/ui/skeletons'
import { badgeVariants } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { isNeedRow } from '@/domain/loot/item-identity'
import { positionKey } from '@/domain/loot/list-row-updates'
import {
  NEED_BUDGET_CODE,
  NEED_BUDGET_POINTS,
  budgetForPicks,
  costForSlot,
  needCopyViolation,
  needOverBudgetSentence,
  wouldGoOver,
} from '@/domain/loot/need-budget'
import { defaultNeedsFor, matchesSpecDefault } from '@/domain/loot/need-defaults'
import {
  NEED_NOT_ELIGIBLE_CODE,
  NEED_NOT_ELIGIBLE_ERROR,
  eligibleNeedsFor,
} from '@/domain/loot/need-eligibility'
import {
  NEED_PICK_COUNT,
  NEED_PICK_RANKS,
  buildNeedRankings,
  readNeedPositions,
} from '@/domain/loot/need-picks'
import type { NeedQuestion, NeedOptionKey } from '@/domain/loot/need-questions'
import type { NeedDefinition, NeedSlotKey } from '@/domain/loot/needs'
import { lockedRankTitle } from '@/domain/loot/slot-locks'
import { SUBMISSION_NOTE_NOT_SAVED_CODE, SUBMISSION_NOTE_NOT_SAVED_ERROR } from '@/domain/loot/submission-note'
import {
  forgetUnsentNeeds,
  keepUnsentNeeds,
  readUnsentNeeds,
  sameNeedPositions,
  unsentNeedsKey,
  type NeedPositions,
} from '@/lib/loot/unsent-needs'
import { cn } from '@/lib/utils'
import { classTextColor } from '@/lib/class-text-color'

const EditCharacterModal = dynamic(() =>
  import('@/app/components/EditCharacterModal').then((mod) => ({ default: mod.EditCharacterModal })),
)
const CreateCharacterModal = dynamic(() =>
  import('@/app/components/CreateCharacterModal').then((mod) => ({ default: mod.CreateCharacterModal })),
)

// Copy signed off 2026-11-11 (04-19), UI-SPEC "Picker (surface 1)". The over-budget sentence comes from
// needOverBudgetSentence so the picker and the submit route say the same words.
export const NEED_PICKER_COPY = {
  title: 'Your top 5 for Forever raids',
  orderHelper: 'Number 1 is the gear you want most.',
  noDefaultHelper: 'Pick the five gear needs you want most.',
  thirdCopy: 'You already have two of these in your 5.',
  duplicate: 'That need is already in your 5.',
  lookRight: 'Looks right',
  save: 'Save my 5',
  saving: 'Saving…',
  noCharacterTitle: 'Create a character first',
  noCharacterBody: 'You need a character in this guild before you can set your 5.',
  noCharacterAction: 'Create character',
} as const

// Copy signed off 2026-11-11 (04-19), UI-SPEC "After submit (D-27)" and the
// Change my 5 confirm. One frozen table, so a sign-off edit touches this
// constant and NeedPicker.test.tsx only. No em dashes.
export const NEED_PICKER_STATUS_COPY = Object.freeze({
  // LL-04, finding 59: the not sent lines and Undo my changes.
  notSent: 'Not sent yet. Save your 5 to send it to officers.',
  notSentDefault: 'Not sent yet. Tap Looks right to send these to officers.',
  undo: 'Undo my changes',
  undoTitle: 'Undo your changes?',
  undoBody: 'Your 5 goes back to the last one you sent.',
  undoCancel: 'Keep them',
  pending: 'Waiting for an officer to review your 5.',
  approved: 'Officers approved your 5.',
  sentBack: 'Officers sent your 5 back. Change what they asked for, then save to send it again.',
  recentChangeRejected: 'Your recent changes were rejected. Your last approved list is still active.',
  changed: 'You changed your 5. Save to send it to officers.',
  change: 'Change my 5',
  confirmTitle: 'Change your 5?',
  confirmBody: 'This list is approved. Once you save a change, officers review it again before it counts.',
  confirmAction: 'Change my 5',
  confirmCancel: 'Keep it',
  saved: 'Saved. Officers will review your 5.',
  saveError: "Couldn't save your 5. Try again.",
  retrySave: 'Retry saving my 5',
  loadError: "Couldn't load your 5. Check your connection and try again.",
  retryLoad: 'Retry loading my 5',
})

const officerNote = (notes: string) => `Officer note: ${notes}`

const defaultHelper = (specLabel: string) => `We picked these for ${specLabel}. Tap a row to change it.`
const incompleteHelper = (picked: number) => `Pick all 5 to save. ${picked} of ${NEED_PICK_COUNT} picked.`
const scopeLine = (raids: number) =>
  raids === 1 ? 'One list for the Forever raid this phase.' : `One list for all ${raids} Forever raids this phase.`

const EMPTY_POSITIONS: NeedPositions = Array.from({ length: NEED_PICK_COUNT }, () => null)

interface StatusBlock {
  badge: SubmissionStatus
  sentence: string
  /** The officer's note for a list sent back, shown under the sentence. */
  note: string | null
}

/**
 * The one badge and sentence above the rows (D-27, UI-SPEC "After submit").
 * Unsent edits read as Draft, except on a list the officers sent back: their
 * note says what to change, so it stays in view while the raider changes it. A
 * list that was never sent says so, because five filled rows look done (LL-04).
 */
function statusBlockFor(
  status: string | null,
  options: {
    changed: boolean
    /** An earlier version of this list went to officers. */
    sentBefore: boolean
    picked: number
    looksRight: boolean
    recentChangeRejected: boolean
    notes: string | null
    justSaved: boolean
  },
): StatusBlock | null {
  // Right after a save the list is pending, whatever the cache has caught up to yet.
  if (options.justSaved) return { badge: 'pending', sentence: NEED_PICKER_STATUS_COPY.saved, note: null }
  if (status === null || status === 'draft') {
    if (options.picked === 0) return null
    const sentence = options.sentBefore
      ? NEED_PICKER_STATUS_COPY.changed
      : options.looksRight
        ? NEED_PICKER_STATUS_COPY.notSentDefault
        : NEED_PICKER_STATUS_COPY.notSent
    return { badge: 'draft', sentence, note: null }
  }
  const sentBack = status === 'needs_revision' || status === 'rejected'
  if (options.changed && !sentBack) {
    return { badge: 'draft', sentence: NEED_PICKER_STATUS_COPY.changed, note: null }
  }
  switch (status) {
    case 'pending':
      return { badge: 'pending', sentence: NEED_PICKER_STATUS_COPY.pending, note: null }
    case 'approved':
      return {
        badge: 'approved',
        sentence: options.recentChangeRejected
          ? NEED_PICKER_STATUS_COPY.recentChangeRejected
          : NEED_PICKER_STATUS_COPY.approved,
        note: null,
      }
    case 'needs_revision':
    case 'rejected':
      return {
        badge: status,
        sentence: NEED_PICKER_STATUS_COPY.sentBack,
        note: options.notes?.trim() ? officerNote(options.notes.trim()) : null,
      }
    default:
      return null
  }
}

type FailedSave = Extract<SaveSubmissionResult, { ok: false }>

/**
 * The sentence the server refused a budget with. Its 422 body carries the
 * fixed over-budget sentence in `error`; the message is the fallback, so a
 * body without one still says something.
 */
function budgetRefusalSentence(result: FailedSave): string {
  const details = result.details
  if (details && typeof details === 'object' && 'error' in details && typeof details.error === 'string') {
    return details.error
  }
  return result.message
}

/**
 * The need keys the server refused as unusable by the character. Only keys are
 * read from the body, never its text, so nothing else the server sent reaches
 * the screen (T-04-20-03).
 */
function ineligibleNeedKeys(result: FailedSave): string[] {
  const details = result.details
  if (!details || typeof details !== 'object' || !('ineligible' in details) || !Array.isArray(details.ineligible)) {
    return []
  }
  return details.ineligible.flatMap((entry: unknown) =>
    entry && typeof entry === 'object' && 'need_key' in entry && typeof entry.need_key === 'string'
      ? [entry.need_key]
      : [],
  )
}

/** The load error, shared by the list failing to load and by a gap in the need rows. */
function NeedPickerLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="mx-auto w-full max-w-xl">
      <ErrorState
        message={NEED_PICKER_STATUS_COPY.loadError}
        onRetry={onRetry}
        retryLabel={NEED_PICKER_STATUS_COPY.retryLoad}
        size="lg"
      />
    </section>
  )
}

/** Gate: the picker needs a character in this guild and a loaded list. */
export function NeedPicker() {
  const { activeCharacter, activeGuild, viewingExpansionId, currentExpansion } = useGuildContext()
  const { isLoading, isContentLoading, loadFailed, refreshData, selectedPhase } = useLootList()
  const [creating, setCreating] = useState(false)

  if (!activeCharacter) {
    return (
      <>
        <EmptyState
          art="tailor"
          title={NEED_PICKER_COPY.noCharacterTitle}
          description={NEED_PICKER_COPY.noCharacterBody}
          action={{ label: NEED_PICKER_COPY.noCharacterAction, onClick: () => setCreating(true) }}
          variant="card"
          size="lg"
        />
        {creating ? <CreateCharacterModal isOpen onClose={() => setCreating(false)} /> : null}
      </>
    )
  }
  // The skeleton stands in for the title, rows and footer, so the footer is
  // absent until the list is in and the layout does not jump.
  if (isLoading || isContentLoading) {
    return (
      <LoadingRegion label="Loading your 5">
        <NeedPickerSkeleton />
      </LoadingRegion>
    )
  }
  // Without the raider's list the picker would show a default and invite a save over it.
  if (loadFailed) return <NeedPickerLoadError onRetry={refreshData} />
  const unsentKey = unsentNeedsKey({
    guildId: activeGuild?.id,
    characterId: activeCharacter.id,
    specId: activeCharacter.spec_id,
    expansionId: viewingExpansionId || currentExpansion?.expansion_id,
    phase: selectedPhase,
  })
  // The key keeps one list's edits from showing on another.
  return <NeedPickerBody key={unsentKey} character={activeCharacter} unsentKey={unsentKey} />
}

function NeedPickerBody({ character, unsentKey }: { character: Character; unsentKey: string }) {
  const {
    lootItems,
    submission,
    rankings,
    phaseTiers,
    needTierSlots,
    lockedPositions,
    isSaving,
    saveSubmission,
    refreshData,
  } = useLootList()
  const className = character.class?.name
  const specName = character.spec?.name

  const eligibility = useMemo(() => eligibleNeedsFor({ className, specName }), [className, specName])

  const needRows = useMemo(() => lootItems.filter(isNeedRow), [lootItems])
  const rowsById = useMemo(
    () =>
      new Map(
        needRows.map((row) => [
          row.id,
          { need_key: row.need_key ?? null, raid_tier_id: row.raid_tier_id ?? null, kind: row.kind ?? null },
        ]),
      ),
    [needRows],
  )
  const rowIdByTierAndKey = useMemo(() => {
    const byTierAndKey = new Map<string, string>()
    for (const row of needRows) {
      if (row.need_key) byTierAndKey.set(`${row.raid_tier_id}|${row.need_key}`, row.id)
    }
    return byTierAndKey
  }, [needRows])

  // need_tier_slots counts every tier of the group, turned-off ones included, so
  // a lock never moves. The server serves need rows for the active tiers only,
  // so the picker builds rows for those; a turned-off tier's saved rows are
  // carried over untouched on save.
  const activeSlots = useMemo(() => {
    const active = new Set(phaseTiers.filter((tier) => tier.is_guild_active !== false).map((tier) => tier.id))
    return Object.fromEntries(Object.entries(needTierSlots ?? {}).filter(([tierId]) => active.has(tierId)))
  }, [phaseTiers, needTierSlots])
  const raidCount = Object.keys(activeSlots).length

  const saved = useMemo(() => {
    const slots = new Set(Object.values(activeSlots))
    const visible: Record<string, string> = {}
    for (const [key, id] of Object.entries(rankings)) {
      if (slots.has(Number(key.split('-')[1]))) visible[key] = id
    }
    return readNeedPositions({ rankings: visible, rowsById, tierIds: Object.keys(activeSlots) })
  }, [rankings, rowsById, activeSlots])

  const hasSavedList = saved.positions.some((key) => key !== null)
  const defaults = defaultNeedsFor(className, specName)
  const base: NeedPositions = hasSavedList ? saved.positions : (defaults ?? EMPTY_POSITIONS)
  const keptBase = hasSavedList ? saved.positions : null

  // D-05: an award on this rank in any tier, turned-off ones included, pins the row.
  const allSlots = useMemo(() => Object.values(needTierSlots ?? {}), [needTierSlots])
  const locks = useMemo(
    () =>
      NEED_PICK_RANKS.map((rank) => {
        for (const slot of allSlots) {
          const lock = lockedPositions[positionKey(rank, slot)]
          if (lock) return lock
        }
        return null
      }),
    [allSlots, lockedPositions],
  )

  // Picks left here unsent last time. They come back only on the list they were
  // made on, and only if no row they changed has been awarded since. Checked on
  // every render, because the saved list can still be on its way in.
  const [kept, setKept] = useState(() => readUnsentNeeds(unsentKey))
  const restored =
    kept !== null &&
    sameNeedPositions(kept.base, keptBase) &&
    locks.every((lock, row) => lock === null || kept.positions[row] === base[row])
      ? kept.positions
      : null

  // null until the raider changes something; the kept, saved or default list shows until then.
  const [edited, setEdited] = useState<NeedPositions | null>(null)
  const positions = edited ?? restored ?? base
  const unsent = !sameNeedPositions(positions, base)

  // A saved list the picker cannot read back cleanly opens as changed, so a
  // re-save writes the rows that were missing.
  const changed = unsent || (hasSavedList && (!saved.consistent || saved.missingTiers.length > 0))
  const status = submission?.status ?? null
  // An approved list stays read-only until the raider confirms Change my 5. The
  // confirm only unlocks the rows: the audited reopen runs inside
  // saveSubmission when the change is saved, so nothing is demoted before the
  // raider has actually changed something (D-05, D-27).
  const [unlocked, setUnlocked] = useState(false)
  // Unsent edits always show as edits: never under an Approved badge, whether
  // they came back after a reload or an officer approved the older list meanwhile.
  const readOnly = status === 'approved' && !unlocked && !unsent
  const isDefaultList = matchesSpecDefault(positions, className, specName)
  const looksRight = isDefaultList && !changed && (status === null || status === 'draft')

  const picked = positions.filter((key) => key !== null).length
  const complete = picked === NEED_PICK_COUNT
  const budget = budgetForPicks(positions)
  const overSentence = budget.used > NEED_BUDGET_POINTS ? needOverBudgetSentence(budget.bigPicks) : null

  // What the last save came back with. The footer sentence (a budget or
  // eligibility refusal) and the save error clear at the next edit; a refused
  // need's mark clears when that row changes; the success line clears at the
  // next edit too.
  const [footerRefusal, setFooterRefusal] = useState<string | null>(null)
  const [refusedNeeds, setRefusedNeeds] = useState<readonly string[]>([])
  const [failedPayload, setFailedPayload] = useState<Record<string, string> | null>(null)
  // The server had no trouble with the list, only with the note sent along.
  const [noteFailed, setNoteFailed] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [rowsMissing, setRowsMissing] = useState(false)
  // Goes out with the next save, and only that one.
  const [note, setNote] = useState('')

  // Unlocking is a local choice; a server call happens only at save time.
  const { confirm, ConfirmDialog } = useConfirm()
  const askToChange = () =>
    confirm({
      title: NEED_PICKER_STATUS_COPY.confirmTitle,
      description: NEED_PICKER_STATUS_COPY.confirmBody,
      confirmLabel: NEED_PICKER_STATUS_COPY.confirmAction,
      cancelLabel: NEED_PICKER_STATUS_COPY.confirmCancel,
      variant: 'default',
      onConfirm: () => setUnlocked(true),
    })

  const statusBlock = statusBlockFor(status, {
    // A saved list that reads back short only counts as changed once it can be changed.
    changed: changed && !readOnly,
    sentBefore: Boolean(submission?.submitted_at),
    picked,
    looksRight,
    recentChangeRejected: Boolean(submission?.change_rejected_at),
    notes: submission?.review_notes ?? null,
    justSaved,
  })

  // The save announces itself by taking focus, so a screen reader reads the
  // status line it just wrote (UI-SPEC surface 1).
  const statusRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (justSaved) statusRef.current?.focus()
  }, [justSaved])
  // The first five a raider sends also gets its moment. Closing it lands back on
  // the status line.
  const [listSentOpen, setListSentOpen] = useState(false)

  // Picks the browser would not store are lost on the way out, so only then
  // does it ask before the page closes or reloads.
  const notKept = useRef(false)
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (notKept.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [])

  const forgetEdits = () => {
    forgetUnsentNeeds(unsentKey)
    notKept.current = false
    setKept(null)
    setEdited(null)
  }

  // The rows stay usable while a save runs, so this holds a change made during one.
  const editedWhileSaving = useRef<NeedPositions | null>(null)

  const edit = (next: NeedPositions) => {
    setEdited(next)
    editedWhileSaving.current = next
    // An edit that lands back on the saved list leaves nothing to send.
    if (sameNeedPositions(next, base)) {
      forgetUnsentNeeds(unsentKey)
      notKept.current = false
    } else {
      notKept.current = !keepUnsentNeeds(unsentKey, { positions: next, base: keptBase })
    }
  }

  // Leaving no longer drops the edits, so this is the way back to the list
  // officers have.
  const canUndo = unsent && !justSaved && status !== null && status !== 'draft'
  const undone = useRef(false)
  const askToUndo = () =>
    confirm({
      title: NEED_PICKER_STATUS_COPY.undoTitle,
      description: NEED_PICKER_STATUS_COPY.undoBody,
      confirmLabel: NEED_PICKER_STATUS_COPY.undo,
      cancelLabel: NEED_PICKER_STATUS_COPY.undoCancel,
      variant: 'default',
      onConfirm: () => {
        undone.current = true
        forgetEdits()
        setUnlocked(false)
        clearOutcome()
        setRefusedNeeds([])
      },
    })

  // The button that had focus is gone after an undo, so the status line takes it
  // once the confirm has closed.
  useEffect(() => {
    if (ConfirmDialog !== null || !undone.current) return
    undone.current = false
    statusRef.current?.focus()
  }, [ConfirmDialog])

  const [sheetRow, setSheetRow] = useState(0)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [highlightRow, setHighlightRow] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [specOpen, setSpecOpen] = useState(false)

  const mainRefs = useRef<Array<HTMLButtonElement | null>>([])
  const moveRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pendingFocus = useRef<number | null>(null)

  // Focus follows the moved row, but only after React has put the rows in
  // their new order.
  useEffect(() => {
    const row = pendingFocus.current
    if (row === null) return
    pendingFocus.current = null
    // Row 1 has no Move up, so focus falls to its main button.
    ;(row === 0 ? mainRefs.current[row] : moveRefs.current[row])?.focus()
  }, [positions])

  useEffect(() => {
    if (highlightRow === null) return
    const timer = setTimeout(() => setHighlightRow(null), 600)
    return () => clearTimeout(timer)
  }, [highlightRow])

  // The list is padded by the footer's height so the sticky footer can never
  // sit over the last row. No setState here: the padding is written straight to
  // the element from the observer.
  const footerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const footer = footerRef.current
    const list = listRef.current
    if (!footer || !list || typeof ResizeObserver === 'undefined') return
    const apply = () => {
      list.style.paddingBottom = `${footer.offsetHeight}px`
      // A row scrolled into view by Tab must also clear the footer (NeedPickerRow reads this).
      list.style.setProperty('--need-footer-height', `${footer.offsetHeight}px`)
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(footer)
    return () => observer.disconnect()
  }, [])

  // Any edit makes the last save's outcome stale. Refused needs are cleared per
  // row by replaceRow, because a Move up leaves a refused need refused.
  const clearOutcome = () => {
    setFooterRefusal(null)
    setFailedPayload(null)
    setNoteFailed(false)
    setJustSaved(false)
  }

  const replaceRow = (row: number, key: string) => {
    const next = [...positions]
    const replaced = positions[row]
    next[row] = key
    edit(next)
    clearOutcome()
    setRefusedNeeds((marked) => marked.filter((marker) => marker !== replaced))
    setHighlightRow(row)
  }

  const moveUp = (row: number) => {
    if (row < 1 || locks[row] || locks[row - 1]) return
    const next = [...positions]
    ;[next[row - 1], next[row]] = [next[row], next[row - 1]]
    pendingFocus.current = row - 1
    edit(next)
    clearOutcome()
    setAnnouncement(`Moved to number ${row}.`)
  }

  // The sheet asks this for every option it could show. Budget is judged on the
  // slot question (cost depends on the slot alone), duplicates and copy caps on
  // the need the tap would finish.
  const optionState = (question: NeedQuestion, option: NeedOptionKey, context: NeedOptionContext): string | null => {
    if (question === 'slot') {
      const slot = option as NeedSlotKey
      const cost = costForSlot(slot)
      if (wouldGoOver(positions, sheetRow, cost)) {
        const others = positions.map((key, position) => (position === sheetRow ? null : key))
        return needOverBudgetSentence(budgetForPicks(others).bigPicks + (cost === 3 ? 1 : 0))
      }
    }
    if (context.need !== null) {
      const violation = needCopyViolation(positions, sheetRow, context.need.key)
      if (violation === 'third-copy') return NEED_PICKER_COPY.thirdCopy
      if (violation === 'duplicate') return NEED_PICKER_COPY.duplicate
    }
    return null
  }

  // quiet: this screen shows the outcome itself, so the editor's toast stays out.
  const send = async (payload: Record<string, string>) => {
    clearOutcome()
    setRefusedNeeds([])
    const sent = positions
    editedWhileSaving.current = null
    const neverSent = !submission?.submitted_at && (status === null || status === 'draft')
    const result = await saveSubmission(true, { rankings: payload, quiet: true, note })
    if (result.ok) {
      // The field stays usable during a save, so text typed since then is kept.
      setNote((current) => (current === note ? '' : current))
      // The saved list is pending now; the next approval starts locked again.
      setUnlocked(false)
      const newer = editedWhileSaving.current
      if (newer !== null && !sameNeedPositions(newer, sent)) {
        // Changed again during the save: still unsent, now on top of what went out.
        notKept.current = !keepUnsentNeeds(unsentKey, { positions: newer, base: sent })
        return
      }
      forgetEdits()
      setJustSaved(true)
      setListSentOpen(neverSent)
      return
    }
    if (result.code === NEED_BUDGET_CODE) {
      setFooterRefusal(budgetRefusalSentence(result))
      return
    }
    if (result.code === NEED_NOT_ELIGIBLE_CODE) {
      const keys = ineligibleNeedKeys(result)
      if (keys.length > 0) {
        setRefusedNeeds(keys)
        setFooterRefusal(NEED_NOT_ELIGIBLE_ERROR)
        return
      }
    }
    // Anything else, or a refusal that names no row: a fixed sentence and a
    // retry of exactly this list. The server's text is never shown.
    setNoteFailed(result.code === SUBMISSION_NOTE_NOT_SAVED_CODE)
    setFailedPayload(payload)
  }

  const handleSave = async () => {
    if (!complete || overSentence !== null || isSaving) return
    const { rankings: fanOut, missing } = buildNeedRankings({
      positions,
      tierSlots: activeSlots,
      needRowFor: (tierId, needKey) => rowIdByTierAndKey.get(`${tierId}|${needKey}`),
    })
    // Need rows are seeded data, so a gap means the load is incomplete. Saving
    // fewer rows than the tiers need would be silent data loss.
    if (missing.length > 0) {
      setRowsMissing(true)
      return
    }

    // Rows the picker cannot see (a turned-off tier's) ride along unchanged.
    const carried: Record<string, string> = {}
    for (const [key, id] of Object.entries(rankings)) {
      if (!rowsById.has(id)) carried[key] = id
    }
    await send({ ...carried, ...fanOut })
  }

  if (rowsMissing) {
    return (
      <NeedPickerLoadError
        onRetry={() => {
          setRowsMissing(false)
          refreshData()
        }}
      />
    )
  }

  // Some specs carry the class name, and "Mage Mage" reads as a mistake.
  const specLabel = specName && specName !== className ? `${specName} ${className}` : `${className ?? 'Class'}`
  const showDefaultHelper = defaults !== null && isDefaultList
  const showNoDefaultHelper = picked === 0

  return (
    <section className="mx-auto w-full max-w-xl">
      <div ref={listRef}>
        <div>
          <h2 className="text-3xl font-semibold">{NEED_PICKER_COPY.title}</h2>
          <p className="mt-1 text-md text-foreground-secondary">{NEED_PICKER_COPY.orderHelper}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold" style={{ color: classTextColor(character.class?.color_hex) }}>
              {character.name}
            </span>
            <button
              type="button"
              aria-label={`${specLabel}. Change spec.`}
              onClick={() => setSpecOpen(true)}
              className={cn(badgeVariants({ variant: 'outline' }), 'min-h-11 gap-2 px-3 hover:bg-muted')}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: character.class?.color_hex }}
              />
              <span className="text-12 font-semibold">{specLabel}</span>
            </button>
          </div>
        </div>

        {statusBlock ? (
          <div
            ref={statusRef}
            role="status"
            data-need-status=""
            tabIndex={-1}
            className="mt-4 flex flex-col items-start gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <StatusBadge status={statusBlock.badge} />
            <p className="text-md text-foreground">{statusBlock.sentence}</p>
            {statusBlock.note ? <p className="break-words text-md text-foreground">{statusBlock.note}</p> : null}
          </div>
        ) : null}
        {canUndo ? (
          <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={isSaving} onClick={askToUndo}>
            {NEED_PICKER_STATUS_COPY.undo}
          </Button>
        ) : null}

        {showDefaultHelper ? (
          <p className="mt-4 text-md text-foreground-secondary">{defaultHelper(specLabel)}</p>
        ) : showNoDefaultHelper ? (
          <p className="mt-4 text-md text-foreground-secondary">{NEED_PICKER_COPY.noDefaultHelper}</p>
        ) : null}

        <ol className="mt-4 space-y-2">
          {positions.map((key, row) => (
            <NeedPickerRow
              key={row}
              number={row + 1}
              needKey={key}
              locked={locks[row] !== null}
              lockTitle={locks[row] ? lockedRankTitle(locks[row].locked_at) : undefined}
              canMoveUp={row > 0 && !locks[row] && !locks[row - 1]}
              readOnly={readOnly}
              warning={key !== null && refusedNeeds.includes(key) ? NEED_NOT_ELIGIBLE_ERROR : null}
              highlighted={highlightRow === row}
              onChange={() => {
                setSheetRow(row)
                setSheetOpen(true)
              }}
              onMoveUp={() => moveUp(row)}
              mainRef={(element) => {
                mainRefs.current[row] = element
              }}
              moveUpRef={(element) => {
                moveRefs.current[row] = element
              }}
            />
          ))}
        </ol>

        <p className="mt-4 text-12 text-muted-foreground">{scopeLine(raidCount)}</p>
        {readOnly ? null : (
          <SubmissionNoteField
            className="mt-4"
            value={note}
            onChange={setNote}
            // Right after a save the loaded copy can still lack its sent date.
            sentBefore={Boolean(submission?.submitted_at) || (status !== null && status !== 'draft')}
          />
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>

      <div
        ref={footerRef}
        className="sticky bottom-0 mt-4 border-t border-border bg-background-subtle p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        {failedPayload ? (
          <Alert variant="destructive" className="mb-4 flex flex-col items-start gap-2 text-foreground">
            <p className="text-md">{noteFailed ? SUBMISSION_NOTE_NOT_SAVED_ERROR : NEED_PICKER_STATUS_COPY.saveError}</p>
            <Button type="button" variant="outline" disabled={isSaving} onClick={() => send(failedPayload)}>
              {NEED_PICKER_STATUS_COPY.retrySave}
            </Button>
          </Alert>
        ) : null}
        <BudgetLine used={budget.used} overSentence={overSentence ?? footerRefusal} />
        <Button
          type="button"
          variant={readOnly ? 'outline' : 'primary'}
          size="lg"
          className="mt-4 w-full"
          disabled={!readOnly && (!complete || overSentence !== null)}
          loading={isSaving}
          loadingText={NEED_PICKER_COPY.saving}
          aria-describedby={complete || readOnly ? undefined : 'need-picker-incomplete'}
          onClick={readOnly ? askToChange : handleSave}
        >
          {readOnly
            ? NEED_PICKER_STATUS_COPY.change
            : looksRight
              ? NEED_PICKER_COPY.lookRight
              : NEED_PICKER_COPY.save}
        </Button>
        {complete || readOnly ? null : (
          <p id="need-picker-incomplete" className="mt-2 text-12 text-foreground-secondary">
            {incompleteHelper(picked)}
          </p>
        )}
      </div>

      <NeedQuestionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        // An empty flow value, not the row's need: pre-filled answers would count as decided and skip the questions.
        currentNeedKey={positions[sheetRow]}
        eligibility={eligibility}
        optionState={optionState}
        onComplete={(need: NeedDefinition) => replaceRow(sheetRow, need.key)}
      />

      {ConfirmDialog}

      <ListSentMoment open={listSentOpen} onClose={() => setListSentOpen(false)} mode="needs" />

      {specOpen ? <EditCharacterModal isOpen onClose={() => setSpecOpen(false)} character={character} /> : null}
    </section>
  )
}
