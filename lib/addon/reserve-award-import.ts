/**
 * Reserve awards in an addon export string (POST /api/addon/import-string,
 * addon 2.1).
 *
 * An award that carries reserveRunId was handed out from a soft reserve run
 * in game. It is written to reserve_awards, the table the run page reads,
 * and never to loot_history. Each award must pass, in order:
 *
 *   1. The guild has reserve access (guildHasPaidAccess 'reserve_runs', the
 *      Premium or grandfathering rule the reserve awards route applies).
 *   2. The run exists and belongs to the export's guild.
 *   3. The importing officer manages the run: its creator while an active
 *      member of the guild, or a holder of Manage reserves (the same rule
 *      as POST /api/reserve-runs/[id]/awards, minus the leader link, which
 *      an import never carries).
 *   4. The run is open, locked or completed. An open run is locked first,
 *      the same update and audit entry as the run page's Lock button: the
 *      reserve awards route only awards on a locked or completed run, and an
 *      award means sign-ups are over.
 *   5. The item resolves from wowheadId (exact id, then its faction alias)
 *      to a kind 'item' row in the run's raid tier, the rule the database
 *      trigger enforce_reserve_award_refs checks.
 *
 * A failure counts as an error for that award and the import carries on.
 * submissionId is kept only when it is a submission of the same run;
 * otherwise the award is written without one. A row with the same run,
 * item, character_name and awarded_at already in reserve_awards means the
 * string was imported before: the award counts as processed and
 * already_recorded and nothing is written.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { guildHasPaidAccess } from '@/utils/feature-gate'
import { creatorMayManage } from '@/utils/reserve-access'
import { verifyPermission } from '@/utils/server-roles'
import { logReserveAudit } from '@/utils/reserve-audit'
import { trackEvent } from '@/utils/analytics/server'
import { wowheadIdCandidates } from '@/domain/loot/faction-item-aliases'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryClient = SupabaseClient<any, any, any>

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const AWARDABLE_STATUSES = new Set(['open', 'locked', 'completed'])

export interface ImportedReserveAward {
  wowheadId: number
  characterName: string
  awardedAt: string
  reserveRunId: string
  submissionId?: string
}

export interface ReserveAwardResults {
  processed: number
  errors: number
  already_recorded: number
}

interface RunRow {
  id: string
  guild_id: string | null
  status: string
  raid_tier_id: string
  created_by: string
}

/** True for an award the addon made from a reserve run (it carries reserveRunId). */
export function isReserveAward(award: { reserveRunId?: unknown }): boolean {
  return award.reserveRunId !== undefined && award.reserveRunId !== null
}

export async function importReserveAwards(
  supabase: QueryClient,
  guildId: string,
  user: { id: string; email?: string | null },
  awards: readonly ImportedReserveAward[],
): Promise<ReserveAwardResults> {
  const results: ReserveAwardResults = { processed: 0, errors: 0, already_recorded: 0 }
  if (awards.length === 0) return results

  const failAll = (reason: string, err?: unknown) => {
    console.error(`Reserve awards in an addon import were not recorded: ${reason}`, err ?? '')
    results.errors += awards.length
    return results
  }

  let hasAccess: boolean
  try {
    hasAccess = await guildHasPaidAccess(supabase, guildId, 'reserve_runs')
  } catch (err) {
    return failAll('the reserve access check failed', err)
  }
  if (!hasAccess) return failAll('the guild has no reserve access')

  const runIds = [...new Set(awards.map(a => a.reserveRunId).filter((id): id is string => typeof id === 'string' && UUID_PATTERN.test(id)))]
  const runs = new Map<string, RunRow>()
  if (runIds.length > 0) {
    const { data, error } = await supabase
      .from('reserve_runs')
      .select('id, guild_id, status, raid_tier_id, created_by')
      .in('id', runIds)
    if (error) return failAll('the reserve run read failed', error)
    for (const run of (data ?? []) as RunRow[]) runs.set(run.id, run)
  }

  const managerByRun = new Map<string, Promise<'creator' | 'officer' | null>>()
  const manager = (run: RunRow) => {
    let decision = managerByRun.get(run.id)
    if (!decision) {
      decision = (async () => {
        if (await creatorMayManage(supabase, run, user.id)) return 'creator' as const
        const verification = await verifyPermission(supabase, user.id, guildId, 'manage_reserves')
        return verification.hasPermission ? ('officer' as const) : null
      })()
      managerByRun.set(run.id, decision)
    }
    return decision
  }

  const lockedRuns = new Set<string>()
  const itemCache = new Map<string, string | null>()

  for (const award of awards) {
    try {
      const run = typeof award.reserveRunId === 'string' ? runs.get(award.reserveRunId) : undefined
      if (!run || run.guild_id !== guildId) {
        throw new Error(`reserve run ${String(award.reserveRunId)} is not a run of guild ${guildId}`)
      }
      const actor = await manager(run)
      if (!actor) throw new Error(`user ${user.id} does not manage reserve run ${run.id}`)
      if (!AWARDABLE_STATUSES.has(run.status)) throw new Error(`reserve run ${run.id} has status ${run.status}`)

      const awardedMs = typeof award.awardedAt === 'string' ? Date.parse(award.awardedAt) : NaN
      if (Number.isNaN(awardedMs)) throw new Error(`award has no valid awardedAt: ${String(award.awardedAt)}`)
      const awardedAt = new Date(awardedMs).toISOString()
      const characterName = typeof award.characterName === 'string' ? award.characterName.trim() : ''
      if (!characterName) throw new Error('award has no characterName')
      if (typeof award.wowheadId !== 'number' || !Number.isFinite(award.wowheadId)) {
        throw new Error(`award has no valid wowheadId: ${String(award.wowheadId)}`)
      }

      const lootItemId = await resolveRunItem(supabase, run, award.wowheadId, itemCache)
      if (!lootItemId) throw new Error(`wowhead_id ${award.wowheadId} is not in the raid tier of reserve run ${run.id}`)

      if (run.status === 'open' && !lockedRuns.has(run.id)) {
        await lockRun(supabase, run, user, actor)
        lockedRuns.add(run.id)
      }

      const { data: existing, error: existingError } = await supabase
        .from('reserve_awards')
        .select('id')
        .eq('reserve_run_id', run.id)
        .eq('loot_item_id', lootItemId)
        .eq('character_name', characterName)
        .eq('awarded_at', awardedAt)
        .limit(1)
      if (existingError) throw new Error(`reserve_awards read failed: ${existingError.message}`)
      if ((existing ?? []).length > 0) {
        results.processed++
        results.already_recorded++
        continue
      }

      const submissionId = await submissionOfRun(supabase, run.id, award.submissionId)

      const { data: inserted, error: insertError } = await supabase
        .from('reserve_awards')
        .insert({
          reserve_run_id: run.id,
          loot_item_id: lootItemId,
          character_name: characterName,
          submission_id: submissionId,
          awarded_by: user.id,
          notes: null,
          awarded_at: awardedAt,
        })
        .select('id')
        .single()
      if (insertError || !inserted) throw new Error(`reserve_awards insert failed: ${insertError?.message ?? 'no row'}`)

      trackEvent({ event: 'reserve_item_awarded', userId: user.id, properties: { run_id: run.id, loot_item_id: lootItemId } })
      await logReserveAudit({
        supabase,
        reserveRunId: run.id,
        actorUserId: user.id,
        actorLabel: user.email ?? null,
        action: 'award_created',
        details: { loot_item_id: lootItemId, character_name: characterName, award_id: inserted.id, actor, source: 'addon_import' },
      })
      results.processed++
    } catch (err) {
      console.error('Failed to process a reserve award:', err)
      results.errors++
    }
  }

  return results
}

/** The run tier's kind 'item' row for wowheadId, exact id first, then its faction alias. */
async function resolveRunItem(
  supabase: QueryClient,
  run: RunRow,
  wowheadId: number,
  cache: Map<string, string | null>,
): Promise<string | null> {
  const key = `${run.raid_tier_id}:${wowheadId}`
  if (cache.has(key)) return cache.get(key) ?? null
  const candidates = wowheadIdCandidates(wowheadId)
  const { data, error } = await supabase
    .from('loot_items')
    .select('id, wowhead_id')
    .eq('raid_tier_id', run.raid_tier_id)
    .eq('kind', 'item')
    .in('wowhead_id', candidates)
    .order('id', { ascending: true })
  if (error) throw new Error(`loot_items read failed: ${error.message}`)
  const rows = (data ?? []) as Array<{ id: string; wowhead_id: number }>
  let found: string | null = null
  for (const candidate of candidates) {
    const match = rows.find(r => r.wowhead_id === candidate)
    if (match) { found = match.id; break }
  }
  cache.set(key, found)
  return found
}

/** The submission id when it is a submission of this run, else null. */
async function submissionOfRun(supabase: QueryClient, runId: string, submissionId: unknown): Promise<string | null> {
  if (typeof submissionId !== 'string' || !UUID_PATTERN.test(submissionId)) return null
  const { data, error } = await supabase
    .from('reserve_submissions')
    .select('id')
    .eq('id', submissionId)
    .eq('reserve_run_id', runId)
    .maybeSingle()
  if (error) throw new Error(`reserve_submissions read failed: ${error.message}`)
  return data ? submissionId : null
}

/**
 * Locks an open run as PATCH /api/reserve-runs/[id] { action: 'lock' }
 * does: status locked, locked_at now, the reserve_run_locked event and a
 * run_locked audit entry. The
 * update only matches a run that is still open, so a run locked meanwhile
 * is left as it is and gets no second entry.
 */
async function lockRun(
  supabase: QueryClient,
  run: RunRow,
  user: { id: string; email?: string | null },
  actor: 'creator' | 'officer',
): Promise<void> {
  const { data, error } = await supabase
    .from('reserve_runs')
    .update({ status: 'locked', locked_at: new Date().toISOString() })
    .eq('id', run.id)
    .eq('status', 'open')
    .select('id')
  if (error) throw new Error(`reserve run lock failed: ${error.message}`)
  run.status = 'locked'
  if ((data ?? []).length === 0) return
  trackEvent({ event: 'reserve_run_locked', userId: user.id, properties: { run_id: run.id } })
  await logReserveAudit({
    supabase,
    reserveRunId: run.id,
    actorUserId: user.id,
    actorLabel: user.email ?? null,
    action: 'run_locked',
    details: { actor, source: 'addon_import' },
  })
}
