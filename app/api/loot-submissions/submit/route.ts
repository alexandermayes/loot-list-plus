import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { validateBracketRules, type BracketItem, type BracketLimits, type BracketViolation } from '@/domain/loot/bracket-validation'
import { validateItemCopyLimits } from '@/domain/loot/item-copies'
import { isNeedRow } from '@/domain/loot/item-identity'
import { checkNeedList, checkNeedShape } from '@/domain/loot/need-list-rules'
import { MAX_NEED_TIER_SLOTS } from '@/domain/loot/need-picks'
import { NEED_BUDGET_CODE, needOverBudgetSentence } from '@/domain/loot/need-budget'
import { NEED_NOT_ELIGIBLE_CODE, NEED_NOT_ELIGIBLE_ERROR } from '@/domain/loot/need-eligibility'
import { findLockViolations, lockViolationMessage } from '@/domain/loot/slot-locks'
import { logStatusChange } from '@/utils/audit/log'
import { trackEvent, setUserMilestone } from '@/utils/analytics/server'
import { revalidatePendingSubmissions } from '@/lib/cache/submission-tag'
import { findInvalidCharacterIds } from '@/lib/loot/guild-award-refs'
import { fetchActiveSlotLocks } from '@/lib/loot/slot-locks'
import { fetchListPrioItems } from '@/lib/loot/prio-check'
import { findPrioViolations, prioViolationMessage, PRIO_VIOLATION_CODE } from '@/domain/loot/prio-violations'
import {
  parseSubmissionNote,
  SUBMISSION_NOTE_ERROR,
  SUBMISSION_NOTE_NOT_SAVED_CODE,
  SUBMISSION_NOTE_NOT_SAVED_ERROR,
} from '@/domain/loot/submission-note'

// Shown to the raider when the list's character is not an active member of
// the list's guild (the same text auto-save shows).
const NOT_ACTIVE_MEMBER_ERROR = 'Your character needs to rejoin this guild.'

// API-only copy, owner review pending (04-19 sign-off predates it). The editor
// and the picker never save a row outside these slots, so only a hand-built
// save_submission_items call can see these lines.
const ITEM_SLOT_DETAIL = 'Items use slot 1 or 2.'
const NEED_SLOT_DETAIL = `Needs use slots 1 to ${MAX_NEED_TIER_SLOTS}.`

// PostgREST can return a to-one embed as an object or a one-element array.
function oneEmbed<T>(embed: T | T[] | null | undefined): T | null {
  return (Array.isArray(embed) ? embed[0] : embed) ?? null
}

/**
 * POST /api/loot-submissions/submit
 *
 * Validate a draft submission's items against bracket rules and promote
 * to 'pending' status. The items must already be saved (via auto-save
 * or manual draft save).
 *
 * Body: { submission_id, submission_note? }
 *
 * submission_note is the raider's optional note to officers (at most 500
 * characters, 400 if longer). It belongs to this submission: it replaces the
 * note sent last time, and sending none removes that one. A list without a note
 * never waits on the notes table: if removing the old note fails, the list is
 * submitted anyway. A note that cannot be stored refuses the submit with code
 * SUBMISSION_NOTE_NOT_SAVED, and the raider can send the list without it.
 *
 * Flow:
 * 1. Verify the user owns the character on this submission
 * 2. Verify the character is an active member of the list's guild (403 if
 *    not, before any write). The database applies the same rule to every
 *    pending or approved list, so a 23514 from the status update (membership
 *    lost after the check) gets the same 403.
 * 3. Read current items + item metadata from DB
 * 4. Read guild enforce_slot_restrictions setting
 * 4a. Refuse an item row outside slots 1 and 2, or a need row outside the
 *    tier slot range (422, before any write; CR-01)
 * 5. Validate bracket rules and item copy limits (the same per-item rule the
 *    loot list applies; see domain/loot/item-copies.ts). Rows whose item is
 *    from a raid tier the guild turned off (raid_tiers.is_guild_active = false)
 *    are skipped, because the loot list page never shows them (GH #357)
 * 5a. Check the Discovery need rows (422, before any write): the 10-point
 *    budget counted once per (rank, need key) answers NEED_BUDGET_EXCEEDED,
 *    and a need the character's class and spec cannot use answers
 *    NEED_NOT_ELIGIBLE, and a list that breaks the picker's shape (more
 *    than five picks, a rank outside 50 to 46, two keys at one rank) answers
 *    NEED_SHAPE_INVALID. All three read the same checked rows as step 5
 * 6. Check officer class prio (#484): a ranked item outside its zone's prio
 *    pool is refused with 400 and code PRIO_VIOLATION, naming the items.
 *    The items and flags are recomputed over the list's phase-group tiers;
 *    rows held by an active award lock are never re-judged
 * 7. If valid: store the raider's note, then set status to 'pending'. Both get
 *    the same submitted_at, which is how the notes route tells this
 *    submission's note from one an earlier submission left behind
 * 8. If invalid: return violations, status stays as-is
 */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { submission_id, submission_note } = await request.json()

    if (!submission_id) {
      return NextResponse.json({ error: 'submission_id is required' }, { status: 400 })
    }

    const parsedNote = parseSubmissionNote(submission_note)
    if (!parsedNote.ok) {
      return NextResponse.json({ error: SUBMISSION_NOTE_ERROR }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    // Get the submission
    const { data: submission, error: subError } = await serviceSupabase
      .from('loot_submissions')
      .select('id, guild_id, character_id, expansion_id, phase, status, resubmission_count, submitted_at')
      .eq('id', submission_id)
      .single()

    if (subError || !submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 })
    }

    // Verify user owns the character
    const { data: character } = await serviceSupabase
      .from('characters')
      .select('id, user_id, class:wow_classes(name), spec:class_specs(name)')
      .eq('id', submission.character_id)
      .single()

    if (!character || character.user_id !== user.id) {
      return NextResponse.json({ error: 'You can only submit your own lists' }, { status: 403 })
    }

    // A pending list needs an active membership. Checked before any write, so
    // resubmission_count is not incremented for a list that cannot be
    // submitted. A lookup error throws and returns 500.
    const notActiveMember = !submission.character_id
      || (await findInvalidCharacterIds(serviceSupabase, submission.guild_id, [submission.character_id])).length > 0
    if (notActiveMember) {
      return NextResponse.json({ error: NOT_ACTIVE_MEMBER_ERROR }, { status: 403 })
    }

    // Get current submission items with item metadata
    const { data: submissionItems, error: itemsError } = await serviceSupabase
      .from('loot_submission_items')
      .select(`
        rank,
        slot,
        loot_item_id,
        loot_item:loot_items(id, name, classification, item_type, item_slot, wowhead_id, allocation_cost, kind, need_key, raid_tier:raid_tiers(is_guild_active))
      `)
      .eq('submission_id', submission_id)
      .is('removed_at', null)

    if (itemsError) {
      return NextResponse.json({ error: 'Failed to read submission items' }, { status: 500 })
    }

    // Award slot locks: every saved live row counts here, including rows of
    // tiers hidden from the editor, because the database lock does not skip
    // them either. A fetch error reaches the catch (500) rather than skipping
    // the check. The message matches the one save_submission_items raises.
    const locks = await fetchActiveSlotLocks(serviceSupabase, submission_id)
    const lockViolations = findLockViolations(
      locks,
      (submissionItems || []).map((row) => ({ rank: row.rank, slot: row.slot, loot_item_id: row.loot_item_id })),
    )
    if (lockViolations.length > 0) {
      return NextResponse.json({
        error: lockViolationMessage(lockViolations[0]),
        locked_ranks: lockViolations,
      }, { status: 422 })
    }

    // Get guild settings for bracket rules
    const { data: settings } = await serviceSupabase
      .from('guild_settings')
      .select('enforce_slot_restrictions, max_allocation_points_per_bracket, max_tokens_per_bracket, max_category_per_bracket')
      .eq('guild_id', submission.guild_id)
      .single()

    const enforceSlotRestrictions = settings?.enforce_slot_restrictions ?? false
    const bracketLimits: BracketLimits = {
      maxAllocationPoints: settings?.max_allocation_points_per_bracket ?? 3,
      maxTokens: settings?.max_tokens_per_bracket ?? 1,
      maxCategory: settings?.max_category_per_bracket ?? 1,
    }

    // Build validation input
    interface SubmissionItemRow {
      rank: number
      slot: string
      loot_item_id: string
      loot_item?: {
        name?: string | null
        wowhead_id?: number | null
        classification?: string | null
        item_type?: string | null
        item_slot?: string | null
        allocation_cost?: number | null
        kind?: string | null
        need_key?: string | null
        // PostgREST can return a to-one embed as an object or a one-element array.
        raid_tier?: { is_guild_active?: boolean | null } | Array<{ is_guild_active?: boolean | null }> | null
      } | null
    }
    const itemRows = (submissionItems || []) as unknown as SubmissionItemRow[]

    // CR-01: the Phase 4 migration widened the table check to slot 1..8 for
    // every row so need rows can fan out one slot per Discovery tier, and
    // save_submission_items never reads the slot, so this is the only gate
    // that keeps item rows at slots 1 and 2. The officer review table places
    // only slots 1 and 2, so a row outside them would be approved unseen.
    // Every live row is checked, including rows of tiers the guild turned off:
    // the GH #357 skip below exists for rows a raider cannot fix, and no
    // editor or picker save ever puts a row here, so nothing legitimate is
    // refused.
    const slotViolations: BracketViolation[] = []
    const slotOf = (row: SubmissionItemRow) => Number(row.slot)
    if (itemRows.some((row) => !isNeedRow(row.loot_item) && slotOf(row) !== 1 && slotOf(row) !== 2)) {
      slotViolations.push({ bracket: 'List', rule: 'item_slot', detail: ITEM_SLOT_DETAIL })
    }
    if (itemRows.some((row) => {
      if (!isNeedRow(row.loot_item)) return false
      const slot = slotOf(row)
      return !Number.isInteger(slot) || slot < 1 || slot > MAX_NEED_TIER_SLOTS
    })) {
      slotViolations.push({ bracket: 'List', rule: 'need_slot', detail: NEED_SLOT_DETAIL })
    }
    if (slotViolations.length > 0) {
      return NextResponse.json({
        error: 'List violates bracket rules',
        violations: slotViolations,
      }, { status: 422 })
    }

    // GH #357: the loot list page only receives items from raid tiers with
    // is_guild_active = true (resolveTierIdsForPhases in lib/loot-items-query.ts),
    // so a saved row from a turned-off tier is invisible there and not counted.
    // Validating the same rows keeps the server from blocking a raider on rows
    // they cannot see or fix. Rows are still saved and promoted; only validation
    // skips them. Missing or malformed tier metadata keeps the row (fails closed).
    const checkedRows = itemRows.filter((si) => {
      const tier = si.loot_item?.raid_tier
      const flag = Array.isArray(tier) ? tier[0]?.is_guild_active : tier?.is_guild_active
      return flag !== false
    })
    // Need rows are outside the bracket rules: their cost is the need's size
    // (3, 2, 1), not a classification, so summing it against the bracket limit
    // would reject valid need lists. Their 10-point budget is checked by
    // checkNeedList below (DISC-03). Copy caps below still apply to them.
    const validationItems = checkedRows.filter((si) => !isNeedRow(si.loot_item)).map((si) => ({
      rank: si.rank,
      slot: si.slot,
      item: {
        id: si.loot_item_id,
        classification: si.loot_item?.classification,
        item_type: si.loot_item?.item_type,
        item_slot: si.loot_item?.item_slot,
        allocation_cost: si.loot_item?.allocation_cost,
      } as BracketItem,
    }))

    const toCopyEntry = (si: SubmissionItemRow) => ({
      rank: si.rank,
      item: {
        id: si.loot_item_id,
        name: si.loot_item?.name,
        item_slot: si.loot_item?.item_slot,
        wowhead_id: si.loot_item?.wowhead_id,
        kind: si.loot_item?.kind,
      },
    })

    // A need pick is fanned out over every Discovery tier, and each tier's row
    // is its own copy group, so a need ranked twice breaks its cap once per
    // tier with the same words. Collapsing identical lines gives the raider one
    // message per need (D-29). Item rows are counted exactly as before.
    const needCopyViolations = [
      ...new Map(
        validateItemCopyLimits(checkedRows.filter((si) => isNeedRow(si.loot_item)).map(toCopyEntry))
          .map((v) => [`${v.bracket}|${v.rule}|${v.detail}`, v] as const),
      ).values(),
    ]

    // Validate bracket rules, then copies per item (GH #293, #331)
    const violations = [
      ...validateBracketRules(
        validationItems as unknown as Parameters<typeof validateBracketRules>[0],
        enforceSlotRestrictions,
        bracketLimits
      ),
      ...validateItemCopyLimits(checkedRows.filter((si) => !isNeedRow(si.loot_item)).map(toCopyEntry)),
      ...needCopyViolations,
    ]

    if (violations.length > 0) {
      return NextResponse.json({
        error: 'List violates bracket rules',
        violations,
      }, { status: 422 })
    }

    // Need rows: the budget (D-07) and the character's eligibility (D-10), after
    // the same GH #357 filter as the bracket rules so a need in a tier the guild
    // turned off never blocks a raider who cannot see it. Nothing has been
    // written yet, so a refusal leaves status, submitted_at and
    // resubmission_count as they were.
    const needRows = checkedRows.filter((si) => isNeedRow(si.loot_item))
    if (needRows.length > 0) {
      const { budget, ineligible } = checkNeedList(
        needRows.map((si) => ({
          loot_item_id: si.loot_item_id,
          rank: si.rank,
          need_key: si.loot_item?.need_key ?? null,
          allocation_cost: si.loot_item?.allocation_cost ?? null,
        })),
        { className: oneEmbed(character.class)?.name ?? null, specName: oneEmbed(character.spec)?.name ?? null },
      )
      if (!budget.ok) {
        return NextResponse.json({
          error: needOverBudgetSentence(budget.bigPicks),
          code: NEED_BUDGET_CODE,
          used: budget.used,
          limit: budget.limit,
        }, { status: 422 })
      }
      if (ineligible.length > 0) {
        return NextResponse.json({
          error: NEED_NOT_ELIGIBLE_ERROR,
          code: NEED_NOT_ELIGIBLE_CODE,
          ineligible,
        }, { status: 422 })
      }

      // WR-01: the picker's shape (at most five picks at ranks 50 to 46, one
      // key per rank), which the budget cannot see when picks stack at one
      // rank. It runs after the budget and eligibility so a list that breaks
      // those gets their signed-off words first. It reads the same active-tier
      // rows: the picker carries an earlier save's rows in a tier the guild
      // turned off through unchanged (GH #357), and those can sit at other
      // ranks or keys, so counting them would refuse the picker's own output.
      const shape = checkNeedShape(needRows.map((si) => ({
        rank: si.rank,
        slot: si.slot,
        need_key: si.loot_item?.need_key ?? null,
      })))
      if (!shape.ok) {
        return NextResponse.json({
          error: shape.message,
          code: shape.code,
          details: shape.details,
        }, { status: 422 })
      }
    }

    // Lists saved before an officer changed prio keep items the editor would
    // now refuse, and a direct save never went through the editor (#484).
    // A read failure throws to the catch (500) rather than skipping the check.
    const prioItems = await fetchListPrioItems(serviceSupabase, {
      character_id: submission.character_id,
      expansion_id: submission.expansion_id,
      phase: submission.phase,
    })
    const prioViolations = findPrioViolations(
      itemRows.map((row) => ({ loot_item_id: row.loot_item_id, rank: row.rank, slot: Number(row.slot) })),
      prioItems,
      locks,
    )
    if (prioViolations.length > 0) {
      const nameById = new Map(itemRows.map((row) => [row.loot_item_id, row.loot_item?.name]))
      const named = prioViolations.map((v) => ({ ...v, item_name: nameById.get(v.loot_item_id) || 'an item' }))
      return NextResponse.json({
        error: prioViolationMessage(named),
        code: PRIO_VIOLATION_CODE,
        prio_violations: named,
      }, { status: 400 })
    }

    const submittedAt = new Date().toISOString()

    if (parsedNote.note) {
      // Before the promotion, so a list never goes out without the note its
      // raider wrote. Nothing is submitted if this fails.
      const { error: noteError } = await serviceSupabase
        .from('loot_submission_notes')
        .upsert({ submission_id, note: parsedNote.note, submitted_at: submittedAt })
      if (noteError) {
        console.error('Error saving the raider note:', noteError)
        return NextResponse.json(
          { error: SUBMISSION_NOTE_NOT_SAVED_ERROR, code: SUBMISSION_NOTE_NOT_SAVED_CODE },
          { status: 500 },
        )
      }
    } else {
      // Only tidying up: a note left behind keeps its old submitted_at, so
      // officers never see it beside this submission.
      const { error: noteError } = await serviceSupabase
        .from('loot_submission_notes')
        .delete()
        .eq('submission_id', submission_id)
      if (noteError) console.error('Error removing the last raider note:', noteError)
    }

    // Increment resubmission count if this is a resubmission
    if (submission.submitted_at) {
      const currentCount = submission.resubmission_count ?? 0
      await serviceSupabase
        .from('loot_submissions')
        .update({ resubmission_count: currentCount + 1 })
        .eq('id', submission_id)
    }

    // Promote to pending. Clear any prior rejected-change marker — the raider
    // has acted on the feedback and resubmitted, so the callout should go away
    // (GH #123 pass 2). The officer's note goes with it: it told the raider
    // what to do before submitting (a reviewer's note stays in the audit log).
    const { error: updateError } = await serviceSupabase
      .from('loot_submissions')
      .update({
        status: 'pending',
        submitted_at: submittedAt,
        updated_at: submittedAt,
        change_rejected_at: null,
        review_notes: null,
        // Resubmitting ends the needs-resubmit episode; reset the reminder
        // throttle so a future rejection gets a fresh run of reminders.
        resubmit_reminded_at: null,
        resubmit_reminder_count: 0,
      })
      .eq('id', submission_id)

    if (updateError?.code === '23514') {
      return NextResponse.json({ error: NOT_ACTIVE_MEMBER_ERROR }, { status: 403 })
    }

    if (updateError) {
      console.error('Error promoting submission:', updateError)
      return NextResponse.json({ error: 'Failed to submit' }, { status: 500 })
    }

    // Audit log (fire and forget)
    logStatusChange({
      supabase: serviceSupabase,
      guildId: submission.guild_id,
      tableName: 'loot_submissions',
      recordId: submission_id,
      userId: user.id,
      oldStatus: submission.status,
      newStatus: 'pending',
      additionalData: { character_id: submission.character_id, item_count: itemRows.length },
    })

    // Analytics
    trackEvent({
      event: 'loot_submission_submitted',
      userId: user.id,
      guildId: submission.guild_id,
      properties: {
        guild_id: submission.guild_id,
        submission_id,
        item_count: itemRows.length,
        is_resubmission: !!submission.submitted_at,
        has_note: parsedNote.note !== null,
      },
    })
    setUserMilestone(user.id, 'first_list_submitted_at')

    // Invalidate the per-guild pending count so officers see fresh badge
    revalidatePendingSubmissions(submission.guild_id)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in POST /api/loot-submissions/submit:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
