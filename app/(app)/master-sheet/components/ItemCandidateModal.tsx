'use client'

import { memo, useMemo, useRef, useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { Modal, ModalHeader, ModalTitle, ModalDescription, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Text } from '@/components/ui/typography'
import { LoadingRegion, SkeletonText } from '@/components/ui/skeletons'
import { Spinner } from '@/components/ui/loading-spinner'
import ItemLink from '@/app/components/ItemLink'
import { ScoreSplit, formatScoreValue } from '@/app/components/ScoreSplit'
import { useNotification } from '@/app/contexts/NotificationContext'
import { toScoreResult } from '@/domain/scoring/engine'
import { explainScore, RAIDER_BONUS_GENERIC_DETAIL } from '@/domain/scoring/explain'
import { parseDay, toDateString } from '@/utils/date'
import type {
  ScoringConfig,
  ScoreComponents,
  AwardReason,
  AwardOutcomeType,
  DecisionCandidateSummary,
  DecisionContext,
} from '@/domain/types'
import type { PlayerRanking, LootItem } from './BossSection'
import { PrioritySummary } from './PrioritySummary'
import { noCandidatesText } from './no-candidates'
import { useConfirm } from '@/components/ui/confirm-modal'
import { rankingEntryKey, bestEntryPerCharacter, sharedPlaces, tiedForLead, TIE_MARGIN } from '@/domain/loot/ranking-entries'
import { readAwardResult } from '@/domain/loot/award-copies'
import {
  equippedSlotsForLootItem,
  summarizeEquippedItemLevel,
  daysSinceSync,
  type EquippedCharacterLevels,
} from '@/domain/loot/equipped-item-level'
import { classTextColor } from '@/lib/class-text-color'
import type { AwardRaid } from '@/lib/loot/newest-raid'

interface ItemPriority {
  role_priorities: Record<string, number | null>
  class_priorities: Record<string, number | null>
  character_priorities: Record<string, number | null>
  priority_bonuses: { role: number; class: number; character: number }
  notes?: string | null
}

interface LootAward {
  id: string
  character_name: string
  character_class_color: string | null
  awarded_date: string
  awarded_by_name: string | null
  notes: string | null
}

const AWARD_REASONS: { value: AwardReason; label: string }[] = [
  { value: '', label: 'No reason given' },
  { value: 'score', label: 'Score winner' },
  { value: 'loot_council', label: 'Loot council decision' },
  { value: 'override', label: 'Override (explain below)' },
  { value: 'offspec', label: 'Offspec / no contest' },
  { value: 'roll', label: 'Won roll (tied scores)' },
]

/**
 * Equipped column copy (quick task 261026-wpw). Proposed wording; owner
 * sign-off is pending before the code PR merges. The header title says Base
 * because the level is the Game Data base item level and MoP upgrades are not
 * counted (quick task 261027-lzm).
 */
const EQUIPPED_COPY = {
  header: 'Equipped',
  headerTitle: 'Base item level of what this player has equipped in the slot this item fills, from their last Battle.net gear sync',
  empty: 'Empty',
  emptyTitle: 'Nothing equipped in this slot at the last sync.',
  noItemLevel: 'No ilvl',
  noItemLevelTitle: 'This gear has no item level yet. A Battle.net gear sync fills it in.',
  notSynced: 'Not synced',
  notSyncedTitle: 'No Battle.net gear sync for this character yet.',
}

function syncedAgo(days: number | null): string {
  if (days === null) return ''
  if (days === 0) return ' Synced today.'
  if (days === 1) return ' Synced 1 day ago.'
  return ` Synced ${days} days ago.`
}

/** Award history copy. Proposed wording; owner sign-off is pending. */
const AWARD_HISTORY_COPY = {
  error: "Couldn't load recent awards. This item may already have been awarded.",
  retry: 'Try again',
}

const EQUIPPED_ID_CAP = 200

interface EquippedLevelsState {
  itemId: string
  status: 'loading' | 'ready' | 'error'
  characters: Record<string, EquippedCharacterLevels>
  requestedIds: Set<string>
  /** When the answer arrived; the sync age in the title counts from here. */
  fetchedAt: number
}

/** What the Equipped column says for one raider; null when there is nothing to say. */
function equippedLevelOf(
  item: LootItem,
  characterId: string,
  levels: EquippedLevelsState,
): { text: string; title: string; isLevel: boolean } | null {
  // A row whose character was beyond the requested ids stays empty.
  if (!levels.requestedIds.has(characterId)) return null
  const summary = summarizeEquippedItemLevel(item.item_slot, item.name, levels.characters[characterId] ?? null)
  switch (summary.kind) {
    case 'ok':
      return {
        text: String(summary.itemLevel),
        title:
          summary.perSlot.map(entry => `${entry.slot}: ${entry.level}`).join(', ') +
          syncedAgo(daysSinceSync(summary.syncedAt, new Date(levels.fetchedAt))),
        isLevel: true,
      }
    case 'empty-slot':
      return { text: EQUIPPED_COPY.empty, title: EQUIPPED_COPY.emptyTitle, isLevel: false }
    case 'no-item-level':
      return { text: EQUIPPED_COPY.noItemLevel, title: EQUIPPED_COPY.noItemLevelTitle, isLevel: false }
    case 'not-synced':
      return { text: EQUIPPED_COPY.notSynced, title: EQUIPPED_COPY.notSyncedTitle, isLevel: false }
    default:
      return null
  }
}

/** Default empty reason ('' / 'score') resolves to 'score'; everything else passes through. */
function reasonToOutcome(reason: AwardReason): AwardOutcomeType {
  if (reason === '' || reason === 'score') return 'score'
  return reason
}

/** Build ScoreComponents from a flat PlayerRanking (itemRank derived by subtraction). */
function rankingToComponents(r: PlayerRanking): ScoreComponents {
  return {
    itemRank:
      r.loot_score -
      r.attendance_score -
      r.role_modifier -
      r.role_bonus -
      r.priority_bonus -
      r.bad_luck_bonus -
      r.trial_penalty -
      r.donation_bonus -
      r.raider_bonus,
    attendanceScore: r.attendance_score,
    rankModifier: r.role_modifier,
    roleBonus: r.role_bonus,
    priorityBonus: r.priority_bonus,
    trialPenalty: r.trial_penalty,
    badLuckBonus: r.bad_luck_bonus,
    donationBonus: r.donation_bonus,
    raiderBonus: r.raider_bonus,
  }
}

interface ItemCandidateModalProps {
  open: boolean
  onClose: () => void
  item: LootItem | null
  rankings: PlayerRanking[]
  priority: ItemPriority | null
  receivedCharacterIds: Set<string>
  /** Ranked entries no longer listed because that raider already received the item. */
  receivedCount?: number
  guildSettings: Partial<ScoringConfig> & { decimal_places?: number; minimum_raid_days?: number }
  /** The date the scores were worked out on (YYYY-MM-DD, the guild's). */
  asOfDate?: string
  guildId: string | null
  isOfficer?: boolean
  raidTierId?: string | null
  /** The raid an award is saved to, or null when there is none. */
  awardRaid?: AwardRaid | null
  onAwardComplete?: () => void
}

function formatDate(dateStr: string): string {
  const d = parseDay(dateStr)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Reconstruct ScoreResult from flat PlayerRanking for explainScore() */
function rankingToExplanation(r: PlayerRanking, config: Partial<ScoringConfig> | undefined, decimalPlaces: number, asOfDate?: string) {
  // Pass the character and the score's date so the raider bonus line lists each reason and end date (GH #357).
  // Officers read a raider's score, so the sentences say "their", never "your" (UI-12).
  return explainScore({ total: r.loot_score, components: rankingToComponents(r) }, config, {
    characterId: r.character_id,
    asOfDate,
    voice: 'other',
    decimalPlaces,
  })
}

/** Standing for any row, from the same components the award snapshot records, so the column and the sentence agree. */
function rankingStanding(r: PlayerRanking): number {
  return toScoreResult(r.loot_score, rankingToComponents(r)).standing
}

export const ItemCandidateModal = memo(function ItemCandidateModal({
  open,
  onClose,
  item,
  rankings,
  priority,
  receivedCharacterIds,
  receivedCount = 0,
  guildSettings,
  asOfDate,
  guildId,
  isOfficer,
  raidTierId,
  awardRaid,
  onAwardComplete,
}: ItemCandidateModalProps) {
  const decimalPlaces = guildSettings?.decimal_places ?? 2
  const [recentAwards, setRecentAwards] = useState<LootAward[]>([])
  const [awardsLoading, setAwardsLoading] = useState(false)
  // A failed read must never look like an item nobody has received.
  const [awardsError, setAwardsError] = useState(false)
  const [awardsRetry, setAwardsRetry] = useState(0)
  const [equippedLevels, setEquippedLevels] = useState<EquippedLevelsState | null>(null)

  // Award UI state
  const [chosenCandidate, setAwardingCandidate] = useState<PlayerRanking | null>(null)
  const [awardReason, setAwardReason] = useState<AwardReason>('')
  const [awardNote, setAwardNote] = useState('')
  const [awarding, setAwarding] = useState(false)
  // The button's loading state lands a render late, so a held key or a double
  // click could post twice. The ref closes the gate in the same tick.
  const awardInFlight = useRef(false)
  const awardPanelRef = useRef<HTMLFormElement>(null)
  const awardButtonsRef = useRef(new Map<string, HTMLButtonElement>())
  const lastAwardingKey = useRef<string | null>(null)
  const [undoingAwardId, setUndoingAwardId] = useState<string | null>(null)
  const { confirm, ConfirmDialog } = useConfirm()
  // FU-1 of #331, #293: set when the server reports the candidate already
  // has this item on this raid night; confirming then sends this copy.
  const [extraCopy, setExtraCopy] = useState<{ entryKey: string; awardCopy: number } | null>(null)

  // Choosing or clearing a candidate always drops a pending extra-copy prompt.
  const selectCandidate = useCallback((candidate: PlayerRanking | null) => {
    setAwardingCandidate(candidate)
    setExtraCopy(null)
  }, [])
  // A refresh can land while the prompt is open. The prompt and the recorded
  // snapshot then follow the row on screen, not the one that was clicked.
  const awardingCandidate = useMemo(() => {
    if (!chosenCandidate) return null
    const key = rankingEntryKey(chosenCandidate)
    return rankings.find(r => rankingEntryKey(r) === key) ?? chosenCandidate
  }, [chosenCandidate, rankings])
  const showExtraCopyPrompt =
    !!extraCopy && !!awardingCandidate && extraCopy.entryKey === rankingEntryKey(awardingCandidate)

  // Override requires a non-empty note (trust feature: every override leaves a paper trail).
  const noteRequired = awardReason === 'override'
  const noteMissing = noteRequired && awardNote.trim().length === 0

  const sortedRankings = useMemo(
    () => [...rankings].sort((a, b) => b.loot_score - a.loot_score),
    [rankings]
  )

  // A raider can hold more than one entry for an item (GH #293). Ties, the
  // contest banner, the award snapshot and the candidate count compare
  // raiders by their best entry so nobody ties with or contests themselves.
  const bestRankings = useMemo(() => bestEntryPerCharacter(sortedRankings), [sortedRankings])
  const places = useMemo(() => sharedPlaces(sortedRankings), [sortedRankings])
  // The score the filled Award button points at: the best one that is eligible.
  const topEligibleScore = sortedRankings.find(r => r.is_eligible)?.loot_score

  // Which equipped slots this item is compared against; null means no
  // Equipped column (mounts, recipes, tokens with no slot word, and so on).
  const itemId = item?.id
  const itemSlot = item?.item_slot
  const itemName = item?.name
  const equippedSlotRule = useMemo(
    () => (itemSlot !== undefined && itemName !== undefined ? equippedSlotsForLootItem(itemSlot, itemName) : null),
    [itemSlot, itemName]
  )

  const { showNotification } = useNotification()

  const openItemId = open ? item?.id : undefined
  const openItemIdRef = useRef(openItemId)
  useEffect(() => { openItemIdRef.current = openItemId }, [openItemId])

  /** Reads the award history and ignores the answer if another item is open by then. */
  const loadRecentAwards = useCallback(async (lootItemId: string) => {
    if (!guildId) return
    const isCurrent = () => openItemIdRef.current === lootItemId
    try {
      const res = await fetch(`/api/loot-history?guild_id=${guildId}&loot_item_id=${lootItemId}&limit=5`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (!isCurrent()) return
      setRecentAwards(data?.data || [])
      setAwardsError(false)
    } catch {
      if (isCurrent()) setAwardsError(true)
    } finally {
      if (isCurrent()) setAwardsLoading(false)
    }
  }, [guildId])

  // Read the award history for the item whenever the dialog opens on it.
  useEffect(() => {
    setRecentAwards([])
    setAwardsError(false)
    if (!openItemId || !guildId) return
    setAwardsLoading(true)
    void loadRecentAwards(openItemId)
  }, [openItemId, guildId, awardsRetry, loadRecentAwards])

  // Equipped item levels for the item's slot, officers only. Loading and
  // error render no column, so a failed read never reads as Not synced for
  // every candidate (T-wpw-06).
  useEffect(() => {
    if (!open || !itemId || !guildId || !isOfficer || !equippedSlotRule) return
    const requested = Array.from(new Set(sortedRankings.map(r => r.character_id))).slice(0, EQUIPPED_ID_CAP)
    if (requested.length === 0) return

    let cancelled = false
    const requestedIds = new Set(requested)
    fetch(`/api/guilds/${guildId}/equipped-item-levels?character_ids=${encodeURIComponent(requested.join(','))}`)
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(data => {
        if (cancelled) return
        setEquippedLevels({ itemId, status: 'ready', characters: data?.characters ?? {}, requestedIds, fetchedAt: Date.now() })
      })
      .catch(() => {
        if (!cancelled) setEquippedLevels({ itemId, status: 'error', characters: {}, requestedIds, fetchedAt: Date.now() })
      })

    return () => { cancelled = true }
  }, [open, itemId, guildId, isOfficer, equippedSlotRule, sortedRankings])

  // Reset award state when modal closes
  useEffect(() => {
    if (!open) {
      setAwardingCandidate(null)
      setAwardReason('')
      setAwardNote('')
      setExtraCopy(null)
      setEquippedLevels(null)
    }
  }, [open])


  const handleAward = useCallback(async () => {
    if (!awardingCandidate || !item || !guildId) return
    if (noteMissing || awardInFlight.current) return
    awardInFlight.current = true
    setAwarding(true)

    const note = awardNote.trim() || null
    const entryKey = rankingEntryKey(awardingCandidate)
    const awardCopy = extraCopy && extraCopy.entryKey === entryKey ? extraCopy.awardCopy : undefined

    // Build a structured decision snapshot at award time. The server includes
    // this in audit_logs.new_data so we can answer "why this person won" later
    // without rerunning scoring or pulling stale rankings.
    const topScore = bestRankings[0]?.loot_score ?? awardingCandidate.loot_score
    const second = bestRankings[1]
    const tiedAtTop = !!second && Math.abs(topScore - second.loot_score) < 0.01
    const gapToNext = second ? topScore - second.loot_score : null
    const wasScoreWinner = Math.abs(awardingCandidate.loot_score - topScore) < 0.01

    const topCandidates: DecisionCandidateSummary[] = bestRankings.slice(0, 3).map(r => ({
      character_id: r.character_id,
      player_name: r.player_name,
      loot_score: r.loot_score,
      is_trial: r.is_trial,
      is_eligible: r.is_eligible,
      has_received: receivedCharacterIds.has(r.character_id),
      bad_luck_bonus: r.bad_luck_bonus,
      components: rankingToComponents(r),
    }))

    const decisionContext: DecisionContext = {
      outcome_type: reasonToOutcome(awardReason),
      was_score_winner: wasScoreWinner,
      tied_at_top: tiedAtTop,
      gap_to_next: gapToNext,
      awarded_character_id: awardingCandidate.character_id,
      winner_score: awardingCandidate.loot_score,
      winner_components: rankingToComponents(awardingCandidate),
      top_candidates: topCandidates,
    }

    try {
      const res = await fetch('/api/loot-history/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: guildId,
          items: [{
            loot_item_id: item.id,
            raid_tier_id: raidTierId || null,
            raid_event_id: awardRaid?.id ?? null,
            ...(awardRaid?.guessed ? { raid_event_guessed: true } : {}),
            awarded_date: toDateString(new Date()),
            character_id: awardingCandidate.character_id,
            // Server composes `loot_history.notes` from reason + note when these are present.
            reason: awardReason || null,
            note,
            decision_context: decisionContext,
            ...(awardCopy !== undefined ? { award_copy: awardCopy } : {}),
          }],
        }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `HTTP ${res.status}`)
      }

      // The route answers 200 with a per-item result, so a duplicate or a
      // failed insert must be read from the body, not from res.ok.
      const result = readAwardResult(await res.json().catch(() => ({})))
      // A duplicate of an explicit copy means that copy is already recorded
      // (a resend of the same confirm), so it counts as success below.
      if (result.kind === 'duplicate' && awardCopy === undefined) {
        if (typeof result.nextAwardCopy === 'number') {
          setExtraCopy({ entryKey, awardCopy: result.nextAwardCopy })
          return
        }
        if (result.nextAwardCopy === null) {
          showNotification('error', `${awardingCandidate.player_name} already has 10 copies of ${item.name} from this raid night.`)
          return
        }
        throw new Error('duplicate')
      }
      if (result.kind === 'failed') throw new Error(result.message)

      const awarded = `${item.name} awarded to ${awardingCandidate.player_name}`
      // Only a guess can come back as no raid: see routeRecordsToTeamEvents.
      if (awardRaid?.guessed && result.kind === 'awarded' && result.raidEventId === null) {
        showNotification('success', `${awarded}, with no raid set. They're on several teams, so choose a team on this page before you award.`, 10000)
      } else {
        showNotification('success', awarded)
      }
      // The dialog may be closed or on another item by the time this answers.
      if (openItemIdRef.current === item.id) {
        // The raider's row can leave the table with this award, so focus goes to the dialog.
        awardPanelRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus()
        lastAwardingKey.current = null
        setAwardingCandidate(null)
        setExtraCopy(null)
        setAwardReason('')
        setAwardNote('')
        await loadRecentAwards(item.id)
      }

      onAwardComplete?.()
    } catch (err) {
      showNotification('error', `Failed to award: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      awardInFlight.current = false
      setAwarding(false)
    }
  }, [awardingCandidate, item, guildId, raidTierId, awardRaid, awardReason, awardNote, noteMissing, extraCopy, bestRankings, receivedCharacterIds, showNotification, onAwardComplete, loadRecentAwards])

  // Focus moves into the award prompt when it opens, so Enter confirms from
  // there and never from an unrelated control such as Cancel.
  const awardingKey = awardingCandidate ? rankingEntryKey(awardingCandidate) : null
  useEffect(() => {
    if (awardingKey) {
      // Only when the prompt opens: a failed award must leave focus where the officer was typing.
      if (lastAwardingKey.current !== awardingKey) awardPanelRef.current?.focus()
      lastAwardingKey.current = awardingKey
      return
    }
    // The row's button cannot take focus until the request has finished.
    if (!lastAwardingKey.current || awarding) return
    awardButtonsRef.current.get(lastAwardingKey.current)?.focus()
    lastAwardingKey.current = null
  }, [awardingKey, awarding])

  const handleAwardPanelKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return
    // Holding Enter must not confirm, nor confirm a second copy that the first answer offers.
    if (e.repeat) {
      e.preventDefault()
      return
    }
    // Buttons act on their own Enter; everything else in the prompt confirms.
    if ((e.target as HTMLElement).closest('button, a')) return
    e.preventDefault()
    void handleAward()
  }

  // Escape and a backdrop click close the top layer only: the award prompt
  // first, then the dialog. A request on its way is left to finish.
  const handleDismiss = () => {
    if (!awardingCandidate) onClose()
    else if (!awardInFlight.current) selectCandidate(null)
  }

  const handleUndoAward = useCallback(async (award: LootAward) => {
    if (!guildId) return
    setUndoingAwardId(award.id)
    try {
      const res = await fetch('/api/loot-history/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: guildId, ids: [award.id] }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `HTTP ${res.status}`)
      }
      showNotification('success', `Award to ${award.character_name} removed`)
      if (item) await loadRecentAwards(item.id)
      onAwardComplete?.()
    } catch (err) {
      showNotification('error', `Failed to undo: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setUndoingAwardId(null)
    }
  }, [guildId, item, showNotification, onAwardComplete, loadRecentAwards])

  const raiderNames = useMemo(() => new Map(rankings.map(r => [r.character_id, r.player_name])), [rankings])

  // Generate inline explanations for the top 3 entries, keyed per entry
  const topExplanations = useMemo(() => {
    const map = new Map<string, ReturnType<typeof rankingToExplanation>>()
    for (let i = 0; i < Math.min(3, sortedRankings.length); i++) {
      map.set(rankingEntryKey(sortedRankings[i]), rankingToExplanation(sortedRankings[i], guildSettings, decimalPlaces, asOfDate))
    }
    return map
  }, [sortedRankings, guildSettings, decimalPlaces, asOfDate])

  // Close-score analysis: group tied candidates and identify close contests
  // Eligible raiders are compared by their best entry (bestRankings). A raider who
  // is not eligible stays in the table but does not make a tie or a contest.
  const contestInfo = useMemo(() => {
    const contenders = bestRankings.filter(r => r.is_eligible)
    if (contenders.length < 2) return null
    const leader = contenders[0]
    const topScore = leader.loot_score
    const threshold = Math.max(1, topScore * 0.1)

    // Find all candidates tied for the lead
    const tiedAtTop = tiedForLead(bestRankings)
    const isTied = tiedAtTop.length > 0

    // Find the next candidate after the leader or the tied group
    const nextAfterTied = contenders[isTied ? tiedAtTop.length : 1]
    const gapToNext = nextAfterTied ? topScore - nextAfterTied.loot_score : Infinity

    // Get key differences between the leader and the closest non-tied candidate
    let keyDiffs: { key: string; label: string; diff: number }[] = []
    if (!isTied && nextAfterTied) {
      const explain = (r: PlayerRanking) =>
        topExplanations.get(rankingEntryKey(r)) ?? rankingToExplanation(r, guildSettings, decimalPlaces, asOfDate)
      const firstExp = explain(leader)
      const secondExp = explain(nextAfterTied)
      if (firstExp && secondExp) {
        keyDiffs = firstExp.lines.map(line => {
          const otherLine = secondExp.lines.find(l => l.key === line.key)
          return { key: line.key || '', label: line.label, diff: line.value - (otherLine?.value ?? 0) }
        }).filter(d => Math.abs(d.diff) > 0.001).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
      }
    }

    const isClose = !isTied && gapToNext <= threshold

    if (!isTied && !isClose) return null

    // Places as the table shows them, so "#2" here is the row marked 2 there.
    const placeOf = (r: PlayerRanking) => places[sortedRankings.indexOf(r)]

    return {
      tiedAtTop, nextAfterTied, gapToNext, isTied, isClose, keyDiffs, leader,
      leaderPlace: placeOf(leader),
      nextPlace: nextAfterTied ? placeOf(nextAfterTied) : null,
    }
  }, [bestRankings, sortedRankings, places, topExplanations, guildSettings, decimalPlaces])

  // Determine which score components are non-zero for any candidate to hide empty columns
  const visibleComponents = useMemo(() => {
    const has = {
      rankMod: false,
      roleBonus: false,
      prioBonus: false,
      blp: false,
      trialPen: false,
    }
    for (const r of sortedRankings) {
      if (r.role_modifier !== 0) has.rankMod = true
      if (r.role_bonus !== 0) has.roleBonus = true
      if (r.priority_bonus !== 0) has.prioBonus = true
      if (r.bad_luck_bonus !== 0) has.blp = true
      if (r.trial_penalty !== 0) has.trialPen = true
    }
    return has
  }, [sortedRankings])

  // The column renders only for a comparable slot once this item's read is in.
  const readyEquippedLevels =
    equippedSlotRule && equippedLevels && equippedLevels.status === 'ready' && equippedLevels.itemId === itemId
      ? equippedLevels
      : null

  if (!item) return null

  return (
    <Modal open={open} onClose={handleDismiss} size="full">
      <ModalHeader onClose={onClose}>
        {/* Stacked on a phone: beside the title, "Edit priority" ran under the Close button. */}
        <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
          <div className="min-w-0 max-w-full">
            <ModalTitle>
              <ItemLink name={item.name} wowheadId={item.wowhead_id} className="text-lg" />
            </ModalTitle>
            <ModalDescription>
              {item.boss_name} &middot; {item.item_slot}
              {item.classification && (
                <span className="ml-2 text-12 text-muted-foreground">({item.classification})</span>
              )}
              {priority && (
                <span className="ml-2 text-accent text-12">Has priority rules</span>
              )}
            </ModalDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href="/loot-management" onClick={onClose}>
              Edit priority
            </Link>
          </Button>
        </div>
      </ModalHeader>
      <ModalBody className="p-0">
        {/* Priority summary */}
        {priority && (
          <div className="px-6 py-3 border-b border-border bg-background-subtle space-y-1.5">
            <PrioritySummary priority={priority} raiderNames={raiderNames} />
            {priority.notes && (
              <Text size="sm" color="muted" className="italic">
                {priority.notes}
              </Text>
            )}
          </div>
        )}

        {/* Candidate count */}
        <div className="px-6 py-2 text-12 text-muted-foreground border-b border-border">
          {bestRankings.length} candidate{bestRankings.length !== 1 ? 's' : ''}
          {receivedCharacterIds.size > 0 && (
            <span className="ml-2">
              &middot; {receivedCharacterIds.size} already received
            </span>
          )}
        </div>

        {/* Contest indicator */}
        {contestInfo && (
          <div className="px-6 py-3 border-b border-border bg-warning/5">
            {contestInfo.isTied ? (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-11 font-medium uppercase tracking-wider text-foreground">
                    {contestInfo.tiedAtTop.length}-way tie at <span className="tabular-nums">{contestInfo.tiedAtTop[0].loot_score.toFixed(decimalPlaces)}</span> pts
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-13">
                  {contestInfo.tiedAtTop.map((r, i) => (
                    <span key={rankingEntryKey(r)} className="flex items-center gap-1">
                      {i > 0 && <span className="text-muted-foreground mr-1">&middot;</span>}
                      <span className="font-semibold" style={{ color: classTextColor(r.class_color) }}>{r.player_name}</span>
                    </span>
                  ))}
                </div>
                <Text size="xs" color="muted" className="mt-1.5">
                  Scores are identical. Roll for it, or let loot council decide.
                </Text>
              </>
            ) : contestInfo.isClose && contestInfo.nextAfterTied ? (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-11 font-medium uppercase tracking-wider text-foreground">
                    Close contest, <span className="tabular-nums">{contestInfo.gapToNext.toFixed(decimalPlaces)}</span> pts apart
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-13">
                  <div className="flex items-center gap-2">
                    <span className="text-11 text-muted-foreground">#{contestInfo.leaderPlace}</span>
                    <span className="font-semibold" style={{ color: classTextColor(contestInfo.leader.class_color) }}>
                      {contestInfo.leader.player_name}
                    </span>
                    <span className="font-bold tabular-nums">{contestInfo.leader.loot_score.toFixed(decimalPlaces)}</span>
                  </div>
                  <span className="text-muted-foreground">vs</span>
                  <div className="flex items-center gap-2">
                    <span className="text-11 text-muted-foreground">#{contestInfo.nextPlace}</span>
                    <span className="font-semibold" style={{ color: classTextColor(contestInfo.nextAfterTied.class_color) }}>
                      {contestInfo.nextAfterTied.player_name}
                    </span>
                    <span className="font-bold tabular-nums">{contestInfo.nextAfterTied.loot_score.toFixed(decimalPlaces)}</span>
                  </div>
                </div>
                {contestInfo.keyDiffs.length > 0 && (
                  <Text size="xs" color="muted" className="mt-1.5">
                    Key difference: <span className="text-foreground-secondary font-medium">{contestInfo.keyDiffs[0].label}</span>
                    {' '}({contestInfo.keyDiffs[0].diff > 0 ? '+' : ''}{contestInfo.keyDiffs[0].diff.toFixed(decimalPlaces)} for #{contestInfo.leaderPlace})
                    {contestInfo.keyDiffs.length > 1 && (
                      <span className="ml-1">
                        &middot; also: {contestInfo.keyDiffs.slice(1, 3).map(d => d.label).join(', ')}
                      </span>
                    )}
                  </Text>
                )}
              </>
            ) : null}
          </div>
        )}

        {/* Candidate table */}
        {sortedRankings.length === 0 ? (
          <div className="px-6 py-8 text-center text-muted-foreground text-sm">
            {noCandidatesText(receivedCount)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-13">
              <thead>
                <tr className="bg-background-subtle text-11 font-medium text-muted-foreground uppercase tracking-wider">
                  <th className="pl-4 pr-1 sm:px-4 py-2 text-left w-8">#</th>
                  <th className="px-2 sm:px-4 py-2 text-left">Candidate</th>
                  {readyEquippedLevels && (
                    <th className="hidden sm:table-cell px-4 py-2 text-right" title={EQUIPPED_COPY.headerTitle}>{EQUIPPED_COPY.header}</th>
                  )}
                  <th className="px-2 sm:px-4 py-2 text-right">Score</th>
                  <th className="px-4 py-2 text-right" title="Standing: attendance, bad luck protection and officer bonuses">Standing</th>
                  <th className="px-4 py-2 text-right" title="How much they want this item">Interest</th>
                  <th className="px-4 py-2 text-right" title="Attendance score">Attend</th>
                  {visibleComponents.rankMod && <th className="px-4 py-2 text-right" title="Guild rank modifier">Rank mod</th>}
                  {visibleComponents.roleBonus && <th className="px-4 py-2 text-right" title="Raid role bonus">Role</th>}
                  {visibleComponents.prioBonus && <th className="px-4 py-2 text-right" title="Priority bonus">Prio</th>}
                  {visibleComponents.blp && <th className="px-4 py-2 text-right" title="Bad luck protection">BLP</th>}
                  {visibleComponents.trialPen && <th className="px-4 py-2 text-right" title="Trial penalty">Trial</th>}
                  <th className="px-4 py-2 text-right" title="Raids attended / total in window">Raids</th>
                  {isOfficer && (
                    <th className="sticky right-0 bg-background-subtle px-2 sm:px-4 py-2 text-right w-20">
                      <span className="sr-only">Award</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedRankings.map((r, i) => {
                  const leads = r.is_eligible && topEligibleScore !== undefined && Math.abs(r.loot_score - topEligibleScore) < TIE_MARGIN
                  const hasReceived = receivedCharacterIds.has(r.character_id)
                  const entryKey = rankingEntryKey(r)
                  const explanation = topExplanations.get(entryKey)
                  const isConfirming = !!awardingCandidate && rankingEntryKey(awardingCandidate) === entryKey
                  const equipped = readyEquippedLevels ? equippedLevelOf(item, r.character_id, readyEquippedLevels) : null
                  return (
                    <tr
                      key={entryKey}
                      className={`group transition-colors hover:bg-muted ${
                        !r.is_eligible ? 'opacity-50' : ''
                      } ${hasReceived ? 'bg-success/5' : ''} ${isConfirming ? 'bg-accent/10' : ''}`}
                    >
                      <td className="pl-4 pr-1 sm:px-4 py-2 text-muted-foreground text-12">{places[i]}</td>
                      <td className="px-2 sm:px-4 py-2">
                        {/* On a phone this fills the space left by place, score and the pinned
                            Award button (12.5rem), so the button never covers the score. */}
                        <div className="min-w-[calc(100vw-12.5rem)] sm:min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium" style={{ color: classTextColor(r.class_color) }}>
                              {r.player_name}
                            </span>
                            {r.is_trial && (
                              <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-warning text-warning-foreground">Trial</span>
                            )}
                            {!r.is_eligible && (
                              <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-destructive/20 text-destructive">Ineligible</span>
                            )}
                            {hasReceived && (
                              <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-success text-success-foreground">Has item</span>
                            )}
                          </div>
                          {/* The Equipped column's answer, moved under the name on a phone */}
                          {equipped && (
                            <p className="sm:hidden mt-0.5 text-11 text-muted-foreground tabular-nums" title={equipped.title}>
                              {`${EQUIPPED_COPY.header}: ${equipped.text}`}
                            </p>
                          )}
                          {/* Standing and interest in plain sentences for the top 3 (D-21) */}
                          {explanation && (
                            <div className="mt-1">
                              <ScoreSplit
                                standing={explanation.standing}
                                interest={explanation.interest}
                                total={explanation.total}
                                decimalPlaces={decimalPlaces}
                                variant="rows"
                              />
                              {/* The sentence has the bonus number; this keeps the reason and end date visible (#357). */}
                              {explanation.lines.map(line =>
                                line.key === 'raiderBonus' && line.detail !== RAIDER_BONUS_GENERIC_DETAIL ? (
                                  <p key={line.key} className="text-11 text-muted-foreground mt-0.5">
                                    {`Officer bonus (${line.detail})`}
                                  </p>
                                ) : null
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      {readyEquippedLevels && (
                        <td
                          className={`hidden sm:table-cell px-4 py-2 text-right ${equipped?.isLevel ? 'tabular-nums' : 'text-11 text-muted-foreground'}`}
                          title={equipped?.title}
                        >
                          {equipped?.text}
                        </td>
                      )}
                      <td className="px-2 sm:px-4 py-2 text-right font-semibold tabular-nums">
                        {r.loot_score.toFixed(decimalPlaces)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                        {formatScoreValue(rankingStanding(r), decimalPlaces)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{r.rank}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                        {r.attendance_score.toFixed(decimalPlaces)}
                      </td>
                      {visibleComponents.rankMod && (
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {r.role_modifier !== 0 ? (r.role_modifier > 0 ? '+' : '') + r.role_modifier.toFixed(decimalPlaces) : ''}
                        </td>
                      )}
                      {visibleComponents.roleBonus && (
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {r.role_bonus !== 0 ? '+' + r.role_bonus.toFixed(decimalPlaces) : ''}
                        </td>
                      )}
                      {visibleComponents.prioBonus && (
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {r.priority_bonus !== 0 ? '+' + r.priority_bonus.toFixed(decimalPlaces) : ''}
                        </td>
                      )}
                      {visibleComponents.blp && (
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {r.bad_luck_bonus !== 0 ? '+' + r.bad_luck_bonus.toFixed(decimalPlaces) : ''}
                        </td>
                      )}
                      {visibleComponents.trialPen && (
                        <td className="px-4 py-2 text-right tabular-nums text-destructive">
                          {r.trial_penalty !== 0 ? r.trial_penalty.toFixed(decimalPlaces) : ''}
                        </td>
                      )}
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                        {r.raids_attended}
                      </td>
                      {isOfficer && (
                        // Sticky: on a phone the table is twice the screen, and the button
                        // used to come into view only after the name had scrolled away.
                        <td className="sticky right-0 bg-background-subtle group-hover:bg-muted px-2 sm:px-4 py-2 text-right transition-colors">
                          <Button
                            ref={(el) => {
                              if (el) awardButtonsRef.current.set(entryKey, el)
                              else awardButtonsRef.current.delete(entryKey)
                            }}
                            // Always shown (actions are never hover-only). Filled for the
                            // best eligible raider and anyone tied with them, outlined for
                            // the rest. Every raider can still be awarded.
                            variant={!isConfirming && leads ? 'primary' : 'outline'}
                            size="sm"
                            className="text-11 h-7 px-3"
                            disabled={awarding}
                            onClick={() => selectCandidate(isConfirming ? null : r)}
                          >
                            {isConfirming ? 'Cancel' : 'Award'}
                          </Button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Award confirmation panel */}
        {awardingCandidate && (
          <form
            ref={awardPanelRef}
            tabIndex={-1}
            aria-label={`Award ${item.name} to ${awardingCandidate.player_name}`}
            onSubmit={(e) => { e.preventDefault(); void handleAward() }}
            onKeyDown={handleAwardPanelKeyDown}
            className="px-6 py-4 border-t border-accent/30 bg-accent/5 focus-visible:outline-none"
          >
            <div className="flex items-center gap-3 mb-2">
              <Text size="sm" className="font-medium">
                Award <ItemLink name={item.name} wowheadId={item.wowhead_id} className="text-sm" /> to{' '}
                <span style={{ color: classTextColor(awardingCandidate.class_color) }}>{awardingCandidate.player_name}</span>
              </Text>
            </div>
            {/* BLP status */}
            {guildSettings?.blp_enabled && (
              <Text size="xs" color="muted" className="mb-2">
                {awardingCandidate.bad_luck_bonus > 0
                  ? `${awardingCandidate.player_name}'s BLP (+${awardingCandidate.bad_luck_bonus.toFixed(decimalPlaces)}) will reset.`
                  : `${awardingCandidate.player_name} has no BLP on this item.`
                }
                {' '}Other candidates&apos; BLP will increase.
              </Text>
            )}
            {showExtraCopyPrompt && (
              <Text size="xs" className="mb-2 font-medium text-foreground">
                {`${awardingCandidate.player_name} already received ${item.name} on this raid night. Award another copy?`}
              </Text>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-52">
                <Text size="xs" color="muted" className="mb-1">Reason</Text>
                <Select
                  variant="rounded"
                  size="sm"
                  value={awardReason}
                  aria-label="Reason"
                  onChange={(e) => setAwardReason(e.target.value as AwardReason)}
                >
                  {AWARD_REASONS.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </Select>
              </div>
              {(awardReason === 'override' || awardReason === 'loot_council') && (
                <div className="flex-1 min-w-[200px]">
                  <Text size="xs" color="muted" className="mb-1">
                    Note {noteRequired && <span className="text-destructive">(required)</span>}
                  </Text>
                  <Input
                    size="sm"
                    variant="rounded"
                    placeholder={noteRequired ? 'Explain the override...' : 'Explain the decision...'}
                    value={awardNote}
                    onChange={(e) => setAwardNote(e.target.value)}
                  />
                </div>
              )}
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={awarding}
                disabled={noteMissing}
              >
                {showExtraCopyPrompt ? 'Award another copy' : 'Confirm award'}
              </Button>
              {/* The row's own Cancel can be far up the list, and a phone has no Escape key. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={awarding}
                onClick={handleDismiss}
              >
                Cancel
              </Button>
              <Text size="xs" color="muted" className="hidden sm:block">Enter to confirm, Esc to cancel</Text>
            </div>
          </form>
        )}

        {/* Recent awards (audit receipt) */}
        <div className="px-6 py-4 border-t border-border bg-background-subtle">
          <Text size="sm" color="secondary" className="font-medium uppercase tracking-wider mb-2">Recent awards</Text>
          {awardsLoading ? (
            <LoadingRegion label="Loading recent awards" className="space-y-1">
              {/* Award lines as they will read: date, arrow, raider, who awarded it */}
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2 text-12">
                  <SkeletonText className="w-16" />
                  <SkeletonText className="w-24" />
                  <SkeletonText className="w-20" />
                </div>
              ))}
            </LoadingRegion>
          ) : awardsError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <Text size="sm" color="muted">{AWARD_HISTORY_COPY.error}</Text>
              <Button variant="outline" size="sm" onClick={() => setAwardsRetry(n => n + 1)}>
                {AWARD_HISTORY_COPY.retry}
              </Button>
            </div>
          ) : recentAwards.length === 0 ? (
            <Text size="sm" color="muted">This item hasn&apos;t been awarded yet.</Text>
          ) : (
            <div className="space-y-1">
              {recentAwards.map((award) => (
                <div key={award.id} className="group flex items-center gap-2 text-12">
                  <span className="text-muted-foreground tabular-nums">{formatDate(award.awarded_date)}</span>
                  <span className="text-muted-foreground">&rarr;</span>
                  <span className="font-medium" style={{ color: classTextColor(award.character_class_color) }}>
                    {award.character_name}
                  </span>
                  {award.awarded_by_name && (
                    <span className="text-muted-foreground">by {award.awarded_by_name}</span>
                  )}
                  {award.notes && (
                    <span className="text-muted-foreground/70 italic">&middot; {award.notes}</span>
                  )}
                  {isOfficer && (
                    <button
                      type="button"
                      aria-label={`Undo award to ${award.character_name}`}
                      onClick={() => confirm({
                        // Proposed copy; owner sign-off is pending.
                        title: 'Undo this award?',
                        description: `This removes ${item.name} from ${award.character_name}'s loot history. You can award it again.`,
                        confirmLabel: 'Undo award',
                        variant: 'danger',
                        onConfirm: () => handleUndoAward(award),
                      })}
                      disabled={undoingAwardId === award.id}
                      aria-busy={undoingAwardId === award.id || undefined}
                      className="relative ml-auto text-11 text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50 aria-busy:disabled:opacity-100"
                    >
                      {/* While it removes, a spinner takes the word's place and the row keeps its width. */}
                      <span className={undoingAwardId === award.id ? 'opacity-0' : undefined}>Undo</span>
                      {undoingAwardId === award.id && (
                        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                          <Spinner size="xs" />
                        </span>
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </ModalBody>
      {ConfirmDialog}
    </Modal>
  )
})
