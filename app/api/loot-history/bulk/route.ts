import { NextRequest, NextResponse, after } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { logAudit } from '@/utils/audit/log'
import { trackEvent, setUserMilestone } from '@/utils/analytics/server'
import { evaluateGuildFunnel } from '@/utils/analytics/funnel'
import { notifyLootAward, type LootAward } from '@/lib/discord-loot-announcements'
import { recomputeBlpForItems } from '@/utils/blp/recompute'
import { routeRecordsToTeamEvents } from '@/utils/raid-events/team-routing'
import { resolveGuildLootItemIds, formatInvalidLootItemIdsError } from '@/lib/loot/guild-scoped-lookup'
import { normalizeRefId, findInvalidRaidEventIds, findInvalidCharacterIds, formatInvalidAwardRefsError } from '@/lib/loot/guild-award-refs'
import { buildBulkAwardRow } from '@/lib/loot/loot-history-rows'
import { lockAwardedSlots, releaseSlotLocksForAward, type SlotLockAward } from '@/lib/loot/slot-locks'
import { assignAwardCopies, isValidAwardCopy, nextAwardCopy } from '@/domain/loot/award-copies'
import type { AwardReason, AwardOutcomeType, ScoreComponents } from '@/domain/types'

const AWARD_REASON_VALUES = new Set<AwardReason>(['', 'score', 'loot_council', 'override', 'offspec', 'roll'])
const OUTCOME_TYPE_VALUES = new Set<AwardOutcomeType>(['score', 'roll', 'loot_council', 'override', 'offspec'])
// The Record type makes a ScoreComponents key missing from this map a compile
// error, so a future score component cannot be silently dropped from receipts again.
const COMPONENT_KEY_MAP: Record<keyof ScoreComponents, true> = {
  itemRank: true,
  attendanceScore: true,
  rankModifier: true,
  roleBonus: true,
  badLuckBonus: true,
  priorityBonus: true,
  trialPenalty: true,
  donationBonus: true,
  raiderBonus: true,
}
const ALLOWED_COMPONENT_KEYS = Object.keys(COMPONENT_KEY_MAP) as Array<keyof ScoreComponents>
const REASON_LABELS: Record<Exclude<AwardReason, '' | 'score'> | 'score', string> = {
  score: 'Score winner',
  loot_council: 'Loot council decision',
  override: 'Override',
  offspec: 'Offspec / no contest',
  roll: 'Won roll (tied scores)',
}
const MAX_AUDIT_PAYLOAD_BYTES = 4096
const INVALID_AWARD_COPY_ERROR = 'Every award_copy must be a whole number from 1 to 10'

/**
 * The highest stored award_copy for one item, raider and raid night, or
 * null when there is none. Throws on a query error so callers can decide
 * what a failed lookup means.
 */
async function highestAwardCopy(
  supabase: ReturnType<typeof createServiceRoleClient>,
  guildId: string,
  lootItemId: string,
  characterId: string,
  raidEventId: string,
): Promise<number | null> {
  const { data, error } = await supabase
    .from('loot_history')
    .select('award_copy')
    .eq('guild_id', guildId)
    .eq('loot_item_id', lootItemId)
    .eq('character_id', characterId)
    .eq('raid_event_id', raidEventId)
    .order('award_copy', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`Failed to read award copies: ${error.message}`)
  return (data as { award_copy: number } | null)?.award_copy ?? null
}

function asFiniteNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function sanitizeComponents(input: unknown): Record<string, number> | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Record<string, unknown>
  const out: Record<string, number> = {}
  for (const key of ALLOWED_COMPONENT_KEYS) {
    const n = asFiniteNumber(src[key])
    if (n !== null) out[key] = n
  }
  return out
}

function sanitizeCandidate(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Record<string, unknown>
  const character_id = typeof src.character_id === 'string' ? src.character_id.slice(0, 64) : null
  if (!character_id) return null
  return {
    character_id,
    player_name: typeof src.player_name === 'string' ? src.player_name.slice(0, 64) : null,
    loot_score: asFiniteNumber(src.loot_score),
    is_trial: typeof src.is_trial === 'boolean' ? src.is_trial : null,
    is_eligible: typeof src.is_eligible === 'boolean' ? src.is_eligible : null,
    has_received: typeof src.has_received === 'boolean' ? src.has_received : null,
    bad_luck_bonus: asFiniteNumber(src.bad_luck_bonus),
    components: sanitizeComponents(src.components),
  }
}

/**
 * Whitelist + size-cap an officer-supplied decision_context before persisting
 * to audit_logs. Drops any unknown keys, hard-caps top_candidates to 3, and
 * stamps `_truncated: true` if the serialized payload would exceed the cap.
 */
function sanitizeDecisionContext(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Record<string, unknown>
  const outcome_type = typeof src.outcome_type === 'string' && OUTCOME_TYPE_VALUES.has(src.outcome_type as AwardOutcomeType)
    ? (src.outcome_type as AwardOutcomeType)
    : null
  const topCandidatesRaw = Array.isArray(src.top_candidates) ? src.top_candidates.slice(0, 3) : []
  const top_candidates = topCandidatesRaw.map(sanitizeCandidate).filter((c): c is Record<string, unknown> => c !== null)

  const sanitized: Record<string, unknown> = {
    outcome_type,
    was_score_winner: typeof src.was_score_winner === 'boolean' ? src.was_score_winner : null,
    tied_at_top: typeof src.tied_at_top === 'boolean' ? src.tied_at_top : null,
    gap_to_next: asFiniteNumber(src.gap_to_next),
    awarded_character_id: typeof src.awarded_character_id === 'string' ? src.awarded_character_id.slice(0, 64) : null,
    winner_score: asFiniteNumber(src.winner_score),
    winner_components: sanitizeComponents(src.winner_components),
    top_candidates,
  }

  if (JSON.stringify(sanitized).length > MAX_AUDIT_PAYLOAD_BYTES) {
    return { outcome_type, awarded_character_id: sanitized.awarded_character_id, _truncated: true }
  }
  return sanitized
}

/** Compose the human-readable `loot_history.notes` from a structured reason+note pair. */
function composeNotesFromReason(reason: AwardReason | null | undefined, note: string | null | undefined): string | null {
  const trimmedNote = typeof note === 'string' ? note.trim() : ''
  const label = reason ? REASON_LABELS[reason] : null
  const parts = [label, trimmedNote || null].filter(Boolean) as string[]
  return parts.length ? parts.join(': ') : null
}

/**
 * The distinct loot_item_id values whose BLP a delete of these rows can change.
 * Rows without a raid_event_id are skipped on purpose: the SQL behind
 * recompute_blp_for_item reads only history rows that have a raid_event_id, so
 * they cannot affect BLP.
 */
function blpItemsToRecompute(rows: ReadonlyArray<{ loot_item_id: string | null; raid_event_id: string | null }> | null): string[] {
  const ids = new Set<string>()
  for (const row of rows ?? []) {
    if (row.loot_item_id && row.raid_event_id) ids.add(row.loot_item_id)
  }
  return [...ids]
}

/**
 * POST /api/loot-history/bulk
 *
 * Bulk insert loot history entries. Uses service role to bypass RLS
 * after verifying the caller has officer permissions.
 *
 * Body: { guild_id, items: Array<{ loot_item_id, raid_tier_id, raid_event_id, awarded_date, character_id?, character_name?, notes? }> }
 *
 * The body's `raid_tier_id` field is accepted for backward compatibility
 * but ignored (GH #294 D-02): every item's raid_tier_id and expansion_id
 * are resolved server-side from loot_item_id via resolveGuildLootItemIds.
 * Any loot_item_id the calling guild does not own is rejected with 400
 * before anything is written (D-03).
 *
 * GH #296: raid_event_id and character_id are also checked against the
 * calling guild before team routing or any write — a raid_event_id must
 * belong to this guild, and a character_id must have an active membership
 * here. null and absent values on either field stay allowed exactly as
 * before. A mismatch returns 400 with invalid_raid_event_ids and
 * invalid_character_ids, so an officer sees every problem at once.
 *
 * FU-1 of #331, #293: a raider can receive one item more than once on one
 * raid night. Each item may carry award_copy (a whole number from 1 to 10,
 * else 400 with invalid_award_copy_indexes before anything is written).
 * Items without one are numbered by assignAwardCopies after team routing,
 * so repeats of one item, raider and night within a request (a Gargul paste
 * with the same line twice) become copies 1, 2, 3 in request order; items
 * with no raid night or no character are always copy 1. A unique violation
 * on a linked item is answered with error 'duplicate' and next_award_copy,
 * the raider's next free copy (null when 10 copies exist; omitted if that
 * lookup failed), so the award modal can offer to record another copy.
 *
 * GH #619: raid_event_guessed: true says the caller filled in raid_event_id
 * itself and no officer picked it (the master sheet with "All teams"). It is
 * not stored. For a raider on several teams the award then goes to the raid that
 * night they are marked present at, or is saved with no raid.
 *
 * Each successful result carries the raid_event_id the award was saved to.
 * Team routing can move an award off the night that was sent, and the caller
 * needs to know where it went to show it.
 */
export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { guild_id, items } = body

    if (!guild_id || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'guild_id and items array are required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission, error: permError } = await verifyPermission(serviceSupabase, user.id, guild_id, 'manage_loot')
    if (!hasPermission) {
      return NextResponse.json({ error: permError || 'Insufficient permissions' }, { status: 403 })
    }

    // Every item needs a loot_item_id before any guild-scope resolution or
    // write happens (GH #294 D-02/D-03).
    const invalidItemIndexes = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !item || typeof item !== 'object' || typeof item.loot_item_id !== 'string' || item.loot_item_id.length === 0)
      .map(({ index }) => index)
    if (invalidItemIndexes.length > 0) {
      return NextResponse.json(
        { error: 'Every item needs a loot_item_id', invalid_item_indexes: invalidItemIndexes },
        { status: 400 }
      )
    }

    // FU-1 of #331, #293: an explicit award_copy must be a whole number from
    // 1 to 10 (the database CHECK); absent or null means "number it for me".
    const invalidAwardCopyIndexes = items
      .map((item: { award_copy?: unknown }, index: number) => ({ copy: item.award_copy, index }))
      .filter(({ copy }: { copy: unknown }) => copy !== undefined && copy !== null && !isValidAwardCopy(copy))
      .map(({ index }: { index: number }) => index)
    if (invalidAwardCopyIndexes.length > 0) {
      return NextResponse.json(
        { error: INVALID_AWARD_COPY_ERROR, invalid_award_copy_indexes: invalidAwardCopyIndexes },
        { status: 400 }
      )
    }

    // Resolve every item's loot_item_id to a scope (raid_tier_id,
    // expansion_id) owned by this guild. Ids the guild does not own are
    // rejected with 400 before team routing, the BLP settings read, or any
    // insert — never silently dropped (D-03).
    const idResolution = await resolveGuildLootItemIds(
      serviceSupabase,
      guild_id,
      items.map((item: { loot_item_id: string }) => item.loot_item_id)
    )
    if (idResolution.invalidIds.length > 0) {
      return NextResponse.json(
        {
          error: formatInvalidLootItemIdsError(idResolution.invalidIds),
          invalid_loot_item_ids: idResolution.invalidIds,
        },
        { status: 400 }
      )
    }

    // GH #296: normalize raid_event_id and character_id (null/undefined/''
    // all mean "absent") before checking or routing, then reject any value
    // that does not belong to this guild. Written back onto each item so
    // routing, the builder, audit and announcements all see the same
    // validated values (PD-02). Runs before routeRecordsToTeamEvents, which
    // reads raid_events by id with NO guild filter — a foreign id would
    // otherwise steer routing by another guild's raid date (PD-04).
    for (const item of items as Array<{ raid_event_id?: unknown; character_id?: unknown }>) {
      item.raid_event_id = normalizeRefId(item.raid_event_id)
      item.character_id = normalizeRefId(item.character_id)
    }
    const raidEventIdsToCheck = [...new Set(
      (items as Array<{ raid_event_id: string | null }>)
        .map((item) => item.raid_event_id)
        .filter((id): id is string => id !== null)
    )]
    const characterIdsToCheck = [...new Set(
      (items as Array<{ character_id: string | null }>)
        .map((item) => item.character_id)
        .filter((id): id is string => id !== null)
    )]
    const [invalidRaidEventIds, invalidCharacterIds] = await Promise.all([
      findInvalidRaidEventIds(serviceSupabase, guild_id, raidEventIdsToCheck),
      findInvalidCharacterIds(serviceSupabase, guild_id, characterIdsToCheck),
    ])
    if (invalidRaidEventIds.length > 0 || invalidCharacterIds.length > 0) {
      return NextResponse.json(
        {
          error: formatInvalidAwardRefsError(invalidRaidEventIds, invalidCharacterIds),
          invalid_raid_event_ids: invalidRaidEventIds,
          invalid_character_ids: invalidCharacterIds,
        },
        { status: 400 }
      )
    }

    // Team guilds: route each award onto the winner's team event for the night,
    // so loot lands where that raider's attendance lives (no-op for single-team /
    // no-team guilds). Mutates each item's raid_event_id in place before insert.
    await routeRecordsToTeamEvents(serviceSupabase, guild_id, items as Array<{ raid_event_id?: string | null; character_id?: string | null }>)

    // Numbered after routing, so two input nights routed onto one team night
    // become distinct copies instead of a duplicate.
    const awardCopies = assignAwardCopies(items as Array<{ loot_item_id: string; character_id: string | null; raid_event_id: string | null; award_copy?: unknown }>)

    const results: { index: number; success: boolean; error?: string; id?: string; raid_event_id?: string | null; next_award_copy?: number | null }[] = []
    // Parallel array of sanitized award metadata, used by the audit-log pass below.
    const awardMeta: { reason: AwardReason | null; note: string | null; notes: string | null; decisionContext: Record<string, unknown> | null }[] = []

    // Check BLP settings once (used after inserts).
    const { data: guildSettings } = await serviceSupabase
      .from('guild_settings')
      .select('blp_enabled')
      .eq('guild_id', guild_id)
      .single()
    const blpEnabled = guildSettings?.blp_enabled === true

    for (let i = 0; i < items.length; i++) {
      const item = items[i]

      // Structured decision fields (new). All optional — old callers (bulk
      // imports) keep working with just `notes`.
      const rawReason = typeof item.reason === 'string' ? item.reason : null
      const reason: AwardReason | null = rawReason !== null && AWARD_REASON_VALUES.has(rawReason as AwardReason)
        ? (rawReason as AwardReason)
        : null
      const note = typeof item.note === 'string' ? item.note.slice(0, 500) : null
      const decisionContext = sanitizeDecisionContext(item.decision_context)
      // If the client sent structured reason/note, compose the human notes
      // string server-side so legacy read paths ("Recent awards" strip) still
      // get the familiar "Label: note" format. Otherwise honor `notes` as-is.
      const composedNotes = reason !== null || note !== null
        ? composeNotesFromReason(reason, note)
        : null
      const finalNotes = composedNotes ?? (typeof item.notes === 'string' ? item.notes : null)

      // Resolved by resolveGuildLootItemIds above; unreachable in practice
      // since every item's loot_item_id already passed that guild-scope
      // check, but a defensive throw here reaches the outer 500 rather than
      // silently inserting an unscoped row.
      const scope = idResolution.resolved.get(item.loot_item_id)
      if (!scope) {
        throw new Error(`No resolved scope for loot_item_id ${item.loot_item_id} (guild ${guild_id})`)
      }

      const insertData = buildBulkAwardRow({
        guildId: guild_id,
        awardedBy: user.id,
        item: scope,
        raidEventId: item.raid_event_id,
        awardedDate: item.awarded_date,
        characterId: item.character_id,
        characterName: item.character_name,
        notes: finalNotes,
        awardCopy: awardCopies[i],
      })

      awardMeta.push({ reason, note, notes: finalNotes, decisionContext })

      const { data, error } = await serviceSupabase
        .from('loot_history')
        .insert(insertData)
        .select('id')
        .single()

      if (error) {
        if (error.code !== '23505') console.error('Error saving an award for POST /api/loot-history/bulk:', error)
        const failure: (typeof results)[number] = {
          index: i,
          success: false,
          error: error.code === '23505' ? 'duplicate' : "The award wasn't saved. Try again.",
        }
        if (error.code === '23505' && item.raid_event_id && item.character_id) {
          try {
            failure.next_award_copy = nextAwardCopy(
              await highestAwardCopy(serviceSupabase, guild_id, item.loot_item_id, item.character_id, item.raid_event_id)
            )
          } catch {
            // Leave next_award_copy out: the caller then treats it as unknown.
          }
        }
        results.push(failure)
      } else {
        // The event it was saved to, which team routing may have changed.
        results.push({ index: i, success: true, id: data?.id, raid_event_id: item.raid_event_id })
      }
    }

    const successCount = results.filter(r => r.success).length
    const failedCount = results.filter(r => !r.success).length

    // Audit log for successful awards; collect items needing a BLP recompute.
    const blpItemIds = new Set<string>()
    for (const result of results) {
      if (result.success && result.id) {
        const item = items[result.index]
        const meta = awardMeta[result.index]

        // Audit log — Award Decision Receipt: capture the *why* alongside the *what*.
        // reason/note/decision_context are only present for officer UI awards;
        // bulk-import callers persist a plain `notes` string and leave the rest null.
        logAudit({
          supabase: serviceSupabase,
          guildId: guild_id,
          tableName: 'loot_history',
          recordId: result.id,
          action: 'INSERT',
          userId: user.id,
          newData: {
            loot_item_id: item.loot_item_id,
            character_id: item.character_id,
            character_name: item.character_name,
            raid_event_id: item.raid_event_id,
            awarded_date: item.awarded_date,
            notes: meta?.notes ?? null,
            reason: meta?.reason ?? null,
            note: meta?.note ?? null,
            decision_context: meta?.decisionContext ?? null,
          },
        })

        if (blpEnabled && item.loot_item_id && item.raid_event_id) {
          blpItemIds.add(item.loot_item_id)
        }
      }
    }

    // Award slot locks: awaited, not after(), so the lock exists when the
    // officer's response returns. lockAwardedSlots never rejects, so a lock
    // problem can neither fail nor change this response. Reasons are the
    // sanitized ones, so only offspec and roll awards are filtered out there.
    const lockAwards: SlotLockAward[] = []
    for (const result of results) {
      if (result.success && result.id) {
        lockAwards.push({ lootHistoryId: result.id, reason: awardMeta[result.index]?.reason ?? null })
      }
    }
    if (lockAwards.length > 0) {
      await lockAwardedSlots(serviceSupabase, guild_id, lockAwards)
    }

    // BLP: recompute the affected items from history. Order-independent and
    // idempotent, so it works whether attendance was synced before or after the
    // award — the attendance-write paths trigger the same recompute (GH #98 race).
    if (blpItemIds.size > 0) {
      after(() => recomputeBlpForItems(serviceSupabase, guild_id, [...blpItemIds]))
    }

    if (successCount > 0) {
      if (successCount === 1) {
        trackEvent({
          event: 'loot_item_awarded',
          userId: user.id,
          guildId: guild_id,
        })
      }
      evaluateGuildFunnel(serviceSupabase, guild_id)
      trackEvent({
        event: 'loot_awarded_bulk',
        userId: user.id,
        guildId: guild_id,
        properties: { guild_id, success_count: successCount, failed_count: failedCount },
      })
      setUserMilestone(user.id, 'first_loot_awarded_at')

      // Discord announcement (fire-and-forget) — collapse to one embed for
      // bulk imports, one item per embed for single-item bulk requests.
      const announceQueue: LootAward[] = results
        .filter((r) => r.success)
        .map((r) => items[r.index])
        .filter((item) => item.loot_item_id && item.character_name)
        .map((item) => ({
          itemId: item.loot_item_id as string,
          characterName: item.character_name as string,
          raidEventId: (item.raid_event_id as string | null) ?? null,
        }))
      if (announceQueue.length > 0) {
        after(() => notifyLootAward(serviceSupabase, guild_id, announceQueue))
      }
    }

    return NextResponse.json({ results, successCount, failedCount })
  } catch (error) {
    console.error('Error in POST /api/loot-history/bulk:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * DELETE /api/loot-history/bulk
 *
 * Delete loot history entries by raid_event_id or by specific IDs.
 * Uses service role to bypass RLS after verifying officer permissions.
 *
 * Body: { guild_id, raid_event_id? , ids?: string[] }
 */
export async function DELETE(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { guild_id, raid_event_id, ids } = body

    if (!guild_id) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    if (!raid_event_id && (!ids || ids.length === 0)) {
      return NextResponse.json({ error: 'raid_event_id or ids required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission, error: permError } = await verifyPermission(serviceSupabase, user.id, guild_id, 'manage_loot')
    if (!hasPermission) {
      return NextResponse.json({ error: permError || 'Insufficient permissions' }, { status: 403 })
    }

    if (raid_event_id) {
      // Read what we're about to delete for the audit log and the BLP recompute.
      // A failed read stops here: deleting without it would skip the recompute.
      const { data: toDelete, error: readError } = await serviceSupabase
        .from('loot_history')
        .select('id, loot_item_id, character_id, character_name, raid_event_id')
        .eq('raid_event_id', raid_event_id)
        .eq('guild_id', guild_id)

      if (readError) {
        console.error('Error reading raid loot for DELETE /api/loot-history/bulk:', readError)
        return NextResponse.json({ error: "Couldn't clear loot data. Try again." }, { status: 500 })
      }

      const { error } = await serviceSupabase
        .from('loot_history')
        .delete()
        .eq('raid_event_id', raid_event_id)
        .eq('guild_id', guild_id)

      if (error) {
        console.error('Error deleting raid loot for DELETE /api/loot-history/bulk:', error)
        return NextResponse.json({ error: "Couldn't clear loot data. Try again." }, { status: 500 })
      }

      // Audit log each deleted entry
      for (const entry of toDelete || []) {
        logAudit({
          supabase: serviceSupabase,
          guildId: guild_id,
          tableName: 'loot_history',
          recordId: entry.id,
          action: 'DELETE',
          userId: user.id,
          oldData: { ...entry, raid_event_id },
        })
      }

      // Same awaited recompute as the ids branch, once per distinct item of the
      // night (order does not matter: each item is rebuilt from history).
      const nightItems = blpItemsToRecompute(toDelete)
      if (nightItems.length > 0) {
        await recomputeBlpForItems(serviceSupabase, guild_id, nightItems)
      }
    } else if (ids) {
      // Read what we're about to delete for the audit log and the BLP recompute.
      // A failed read stops here: deleting without it would skip the recompute.
      const { data: toDelete, error: readError } = await serviceSupabase
        .from('loot_history')
        .select('id, loot_item_id, character_id, character_name, raid_event_id')
        .in('id', ids)
        .eq('guild_id', guild_id)

      if (readError) {
        console.error('Error reading loot entries for DELETE /api/loot-history/bulk:', readError)
        return NextResponse.json({ error: "The loot entry wasn't removed. Try again." }, { status: 500 })
      }

      const { error } = await serviceSupabase
        .from('loot_history')
        .delete()
        .in('id', ids)
        .eq('guild_id', guild_id)

      if (error) {
        console.error('Error deleting loot entries for DELETE /api/loot-history/bulk:', error)
        return NextResponse.json({ error: "The loot entry wasn't removed. Try again." }, { status: 500 })
      }

      // Audit log each deleted entry
      for (const entry of toDelete || []) {
        logAudit({
          supabase: serviceSupabase,
          guildId: guild_id,
          tableName: 'loot_history',
          recordId: entry.id,
          action: 'DELETE',
          userId: user.id,
          oldData: entry,
        })
      }

      // BLP is derived from history, so rebuild the affected items now that the
      // rows are gone. Awaited (not after()) so the officer's next read is
      // already correct. guild_id is the permission-verified request value.
      // recomputeBlpForItems logs RPC failures and never throws, so this cannot
      // fail a delete that already committed.
      const blpItems = blpItemsToRecompute(toDelete)
      if (blpItems.length > 0) {
        await recomputeBlpForItems(serviceSupabase, guild_id, blpItems)
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in DELETE /api/loot-history/bulk:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * PATCH /api/loot-history/bulk
 *
 * Update a single loot history entry (reassign).
 * Uses service role to bypass RLS after verifying officer permissions.
 *
 * Body: { guild_id, id, updates: { character_id?, character_name?, notes? } }
 *
 * GH #296: updates.character_id, when present and non-null, is checked
 * against the calling guild the same way POST checks it (an active
 * character_guild_memberships row) before the before-read and update; a
 * mismatch returns 400 with invalid_character_ids and does no write.
 *
 * FU-1 of #331, #293: when the update moves a linked award to a different
 * raider, award_copy is set to that raider's next free copy of the item on
 * that night, so a raider who already has the item that night gets it as
 * another copy instead of the update failing on the unique index (left
 * unchanged at the 10-copy cap, where the database then decides).
 */
export async function PATCH(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { guild_id, id, updates } = body

    if (!guild_id || !id || !updates) {
      return NextResponse.json({ error: 'guild_id, id, and updates are required' }, { status: 400 })
    }

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission, error: permError } = await verifyPermission(serviceSupabase, user.id, guild_id, 'manage_loot')
    if (!hasPermission) {
      return NextResponse.json({ error: permError || 'Insufficient permissions' }, { status: 403 })
    }

    const allowedFields = ['character_id', 'character_name', 'notes']
    const sanitized: Record<string, unknown> = {}
    for (const key of allowedFields) {
      if (key in updates) sanitized[key] = updates[key]
    }

    // GH #296: a reassigned character_id must have an active membership in
    // this guild. Null stays allowed (unlinking, as today).
    if ('character_id' in sanitized) {
      sanitized.character_id = normalizeRefId(sanitized.character_id)
      const characterId = sanitized.character_id as string | null
      if (characterId !== null) {
        const invalidCharacterIds = await findInvalidCharacterIds(serviceSupabase, guild_id, [characterId])
        if (invalidCharacterIds.length > 0) {
          return NextResponse.json(
            {
              error: formatInvalidAwardRefsError([], invalidCharacterIds),
              invalid_character_ids: invalidCharacterIds,
            },
            { status: 400 }
          )
        }
      }
    }

    // Read current state for audit log
    const { data: beforeRow, error: beforeError } = await serviceSupabase
      .from('loot_history')
      .select('character_id, character_name, notes, loot_item_id, raid_event_id, award_copy')
      .eq('id', id)
      .eq('guild_id', guild_id)
      .single()
    // PGRST116 is PostgREST's no-row code for .single(): a missing id keeps
    // today's 200. Any other read failure stops before the write, since the
    // BLP recompute below depends on this row.
    if (beforeError && beforeError.code !== 'PGRST116') {
      console.error('Error reading the loot entry for PATCH /api/loot-history/bulk:', beforeError)
      return NextResponse.json({ error: "Couldn't reassign loot. Try again." }, { status: 500 })
    }
    const before = beforeRow
      ? { character_id: beforeRow.character_id, character_name: beforeRow.character_name, notes: beforeRow.notes }
      : beforeRow

    const newCharacterId = sanitized.character_id
    if (
      typeof newCharacterId === 'string' &&
      beforeRow?.raid_event_id &&
      beforeRow.loot_item_id &&
      newCharacterId !== beforeRow.character_id
    ) {
      try {
        const next = nextAwardCopy(
          await highestAwardCopy(serviceSupabase, guild_id, beforeRow.loot_item_id, newCharacterId, beforeRow.raid_event_id)
        )
        if (next !== null) sanitized.award_copy = next
      } catch {
        // Leave award_copy unchanged; the update itself then decides.
      }
    }

    const { error } = await serviceSupabase
      .from('loot_history')
      .update(sanitized)
      .eq('id', id)
      .eq('guild_id', guild_id)

    if (error) {
      console.error('Error updating the loot entry for PATCH /api/loot-history/bulk:', error)
      return NextResponse.json({ error: "Couldn't reassign loot. Try again." }, { status: 500 })
    }

    // Audit log the reassignment
    logAudit({
      supabase: serviceSupabase,
      guildId: guild_id,
      tableName: 'loot_history',
      recordId: id,
      action: 'UPDATE',
      userId: user.id,
      oldData: before,
      newData: sanitized,
    })

    // The raider who lost the award loses its rank lock too. Nothing is
    // locked for the new raider (owner scope D5).
    if ('character_id' in sanitized && beforeRow && sanitized.character_id !== beforeRow.character_id) {
      await releaseSlotLocksForAward(serviceSupabase, id, user.id, 'award_reassigned')
    }

    // BLP is keyed on character_id, so moving a linked award to another raider,
    // or unlinking it to null, changes that raider's history. Unlike the
    // award-copy guard above, unlinking is included on purpose. Name-only and
    // notes-only edits cannot change BLP and do not recompute. Awaited so the
    // next read is correct; recomputeBlpForItems never throws.
    if (
      'character_id' in sanitized &&
      sanitized.character_id !== beforeRow?.character_id &&
      beforeRow?.loot_item_id &&
      beforeRow.raid_event_id
    ) {
      await recomputeBlpForItems(serviceSupabase, guild_id, [beforeRow.loot_item_id])
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in PATCH /api/loot-history/bulk:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

