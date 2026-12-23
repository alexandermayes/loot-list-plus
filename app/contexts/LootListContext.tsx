'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { mutate as swrMutate } from 'swr'
import { createClient } from '@/utils/supabase/client'
import { useGuildContext } from './GuildContext'
import { useNotification } from './NotificationContext'
import { trackClientEvent } from '@/utils/analytics/client'
import { notifySubmissionChanged } from '@/app/hooks/usePendingSubmissionCount'
import {
  useRaidTiers,
  usePhaseLootItems,
  usePhaseSubmission,
  usePhaseSubmissionStatuses,
  useCharacterGear,
  invalidatePhaseSubmissionStatuses,
  invalidateCharacterGear,
  type LootItem,
  type PhaseLootItem,
  type LootSubmission,
  type RaidTier,
  type EquippedItem
} from '@/app/hooks/use-api'
import { refreshWowheadTooltips } from '@/lib/wowhead'
import { buildSlotCoverageMap, computeUpgradeTier } from '@/domain/loot/slot-normalization'
import { removeRankingAt, positionKey } from '@/domain/loot/list-row-updates'
import type { ListSlotLock } from '@/domain/loot/slot-locks'
import { pickWonRows } from '@/domain/loot/won-rows'
// preloadItemIcons is lazy-loaded (190KB module) - only imported when items are ready
import {
  type BracketLimits,
  DEFAULT_MAX_ALLOCATION_POINTS,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MAX_CATEGORY,
} from '@/domain/loot/bracket-validation'
import { placeBisItems, type BisPlacementResult } from '@/domain/loot/bis-import-placement'
import { resolvePhaseGroups, type PhaseGroup } from '@/domain/expansion/phase-groups'

// Define raid tier progression order (Classic + TBC + WotLK)
const RAID_TIER_ORDER: Record<string, number> = {
  // Classic
  'Molten Core': 1, 'MC': 1,
  "Onyxia's Lair": 2, 'Onyxia': 2,
  'Blackwing Lair': 3, 'BWL': 3,
  "Zul'Gurub": 4, 'ZG': 4,
  "Ruins of Ahn'Qiraj": 5, 'AQ20': 5,
  "Temple of Ahn'Qiraj": 6, 'AQ40': 6,
  'Naxxramas': 7, 'Naxx': 7,
  // TBC
  'Karazhan': 10, 'Kara': 10,
  "Gruul's Lair": 11, 'Gruul': 11,
  "Magtheridon's Lair": 12, 'Magtheridon': 12, 'Mag': 12,
  'Serpentshrine Cavern': 20, 'SSC': 20,
  'Tempest Keep: The Eye': 21, 'Tempest Keep': 21, 'The Eye': 21, 'TK': 21,
  'Hyjal Summit': 30, 'Mount Hyjal': 30, 'Hyjal': 30,
  'Black Temple': 31, 'BT': 31,
  "Zul'Aman": 32, 'ZA': 32,
  'Sunwell Plateau': 33, 'Sunwell': 33, 'SWP': 33,
  // WotLK
  'Vault of Archavon': 40, 'VoA': 40,
  'Obsidian Sanctum': 41, 'OS': 41,
  'Eye of Eternity': 42, 'EoE': 42,
  'Naxxramas (10)': 43, 'Naxxramas (25)': 44,
  'Ulduar': 50,
  'Trial of the Crusader': 60, 'ToC': 60,
  'Trial of the Grand Crusader': 61, 'ToGC': 61,
  "Onyxia's Lair (10)": 62, "Onyxia's Lair (25)": 63,
  'Icecrown Citadel': 70, 'ICC': 70,
  'Ruby Sanctum': 80, 'RS': 80
}

function getRaidTierOrder(tierName: string): number {
  return RAID_TIER_ORDER[tierName] || 999
}

/** The one list an edit or a save belongs to: a character, guild, expansion and phase. */
interface ListScope {
  characterId: string
  guildId: string
  expansionId: string
  phase: number
}

const listKey = (scope: ListScope) =>
  `/api/loot-submissions?character_id=${scope.characterId}&expansion_id=${scope.expansionId}&phase=${scope.phase}&guild_id=${scope.guildId}`

/** Quiet period after the last edit before it saves itself. */
const AUTOSAVE_DELAY_MS = 1000
/** Shortest gap between two automatic saves. */
const AUTOSAVE_MIN_GAP_MS = 2000
/** Waits between attempts when a save fails on the way, e.g. a dropped connection. */
const AUTOSAVE_RETRY_MS = [1500, 4000]

/**
 * Postgres codes for a save the database will never accept as it stands: an
 * award lock holds the rank (23514), or the raider may not write it (42501).
 */
const REFUSED_SAVE_CODES = new Set(['23514', '42501'])

/** Shown when a save is refused because the list never loaded. Proposed copy; owner sign-off is pending. */
export const LIST_LOAD_ERROR = "Couldn't load your Loot List. Check your connection and try again."

/** Compares two lists by value, whatever order their keys are in. */
function rankingsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a)
  return keysA.length === Object.keys(b).length && keysA.every(key => a[key] === b[key])
}

/**
 * Where the raider's latest edit is. Null when nothing has been edited since
 * the list opened, and after a submit, which has its own status.
 */
export type DraftSave =
  | { state: 'saving' }
  | { state: 'saved'; at: Date }
  | { state: 'failed' }

interface BisImportResult {
  success: boolean
  importedCount: number
  /** Matched BiS items left unranked because officers prio'd them to other classes (#484). */
  skippedForPrioCount?: number
  error?: string
  code?: string
}

/**
 * Options for saveSubmission. The editor passes none and saves its own state.
 * The need picker (Discovery lists) holds its five picks locally and hands the
 * finished rankings in, so one tap writes the whole list. Kept as an object so
 * later callers can add keys without another signature change.
 */
export interface SaveSubmissionOptions {
  /** The list to save instead of the editor state; becomes the new state on success. */
  rankings?: Record<string, string>
  /**
   * The raider's note to officers, sent only with a submit. It belongs to that
   * one submission: leaving it out removes the note sent last time.
   */
  note?: string
  /** Replaces the success notification text. */
  successMessage?: string
  /**
   * Shows no notification on success or failure. The need picker renders the
   * outcome itself (status line, refusal sentences, retry), so a toast would
   * say it twice.
   */
  quiet?: boolean
  /** Shows no notification on success only: the caller says it worked, failures still toast. */
  quietSuccess?: boolean
}

/**
 * What saveSubmission resolves to. A refusal from the submit route carries its
 * `code` and parsed JSON body as `details`, so a caller can tell a budget or
 * eligibility refusal (422) from any other failure without parsing the message.
 * The editor ignores the value and keeps reading its notifications.
 */
export type SaveSubmissionResult =
  | { ok: true }
  | { ok: false; code?: string; message: string; details?: unknown }

// Carries the submit route's refusal out of the try block to the catch, which
// turns it into a SaveSubmissionResult.
class SubmitRefusal extends Error {
  constructor(message: string, readonly code?: string, readonly details?: unknown) {
    super(message)
  }
}

// Separate interface for data (changes frequently, triggers re-renders)
interface LootListDataContextType {
  // Data
  lootItems: PhaseLootItem[]
  /**
   * Discovery tier id to picker slot for an all-Discovery phase group, else
   * null (D-12). Non-null is what switches /loot-list from the 50-rank editor
   * to the need picker; it comes from the same response that supplied the need
   * rows, so the page never shows the picker without them.
   */
  needTierSlots: Record<string, number> | null
  submission: LootSubmission | null
  rankings: Record<string, string>
  raidTiers: RaidTier[]
  phaseTiers: RaidTier[] // Tiers within the current phase group (for grouping items by raid)
  phases: number[] // Available phases for the expansion (raw, for backward compat)
  resolvedGroups: PhaseGroup[] // Phase groups (merged or individual)
  phaseSubmissionStatuses: Record<number, { status: string; submitted_at: string | null }>
  selectedPhase: number | null // Canonical phase of the selected group
  phaseDeadline: string | null
  enforceSlotRestrictions: boolean
  bracketLimits: BracketLimits
  equippedItems: EquippedItem[]
  equippedWowheadIds: Set<number>

  // Loading states
  isLoading: boolean
  isContentLoading: boolean
  isSaving: boolean
  isImportingBis: boolean
  isGearLoading: boolean
  // True once tiers have loaded and the active expansion has zero raid tiers
  // (a new expansion such as WoW Forever, or every current tier disabled).
  hasNoRaidTiers: boolean
  /**
   * The raider's list could not be read and none came back. The need picker
   * shows its load error instead of a default list, because saving that
   * default would overwrite a list that exists but did not load.
   */
  loadFailed: boolean

  // Computed
  hasChanges: boolean
  draftSave: DraftSave | null
  initialRankings: Record<string, string>
  originalStatus: string | null
  removedItems: Array<{ loot_item_id: string; rank: number; slot: number }>
  /** Award slot locks of the open list, keyed "{rank}-{slot}" (quick task 261028-0gx). */
  lockedPositions: Record<string, ListSlotLock>
  /** Rows of the open list this guild already awarded, "{rank}-{slot}" to the award date. */
  wonPositions: Record<string, string>
}

// Separate interface for actions (stable functions, rarely trigger re-renders)
interface LootListActionsContextType {
  setSelectedPhase: (phase: number) => void
  handleItemSelect: (rank: number, slot: number, itemId: string) => void
  moveRanking: (sourceKey: string, targetKey: string) => void
  clearAllRankings: () => void
  saveSubmission: (submit: boolean, options?: SaveSubmissionOptions) => Promise<SaveSubmissionResult>
  /**
   * Drops a reviewed list back to draft through the audited route. Resolves the
   * message to show when it could not be reopened, or null when it is a draft.
   * saveSubmission already calls it before a save; this is for callers that
   * need the outcome on its own.
   */
  reopenForEdit: (submissionId: string) => Promise<string | null>
  /** Saves the waiting edits now, after an automatic save failed. */
  retryDraftSave: () => void
  refreshData: () => void
  importBisItems: () => Promise<BisImportResult>
  /** Where these loot items would land, best first. Changes nothing. */
  previewBisList: (orderedItemIds: readonly string[]) => BisPlacementResult
  /** Replaces the list with a preview's rankings. False, and nothing changes, when the open list has not loaded. */
  applyBisList: (rankings: Record<string, string>) => boolean
  refreshGear: () => void
  /** Removes the one copy at `position` (GH #293: a list can hold two copies of an item). */
  removeApprovedItem: (lootItemId: string, itemName: string, position: { rank: number; slot: number }) => Promise<boolean>
  /** Restores the one removed copy at `position`. */
  restoreRemovedItem: (lootItemId: string, position: { rank: number; slot: number }) => Promise<boolean>
}

// Combined type for backward compatibility
interface LootListContextType extends LootListDataContextType, LootListActionsContextType {}

// Create separate contexts for data and actions
// This prevents components that only use actions from re-rendering when data changes
const LootListDataContext = createContext<LootListDataContextType | null>(null)
const LootListActionsContext = createContext<LootListActionsContextType | null>(null)

export function LootListProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const { showNotification } = useNotification()
  const {
    activeGuild,
    activeCharacter,
    loading: guildLoading,
    currentExpansion,
    viewingExpansionId
  } = useGuildContext()

  // Local state
  const [selectedPhase, setSelectedPhaseState] = useState<number | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const phaseParam = params.get('phase')
      return phaseParam ? parseInt(phaseParam) : null
    }
    return null
  })
  const [rankings, setRankings] = useState<Record<string, string>>({})
  const [initialRankings, setInitialRankings] = useState<Record<string, string>>({})
  const [originalStatus, setOriginalStatus] = useState<string | null>(null)
  const [enforceSlotRestrictions, setEnforceSlotRestrictions] = useState(true)
  const [bracketLimits, setBracketLimits] = useState<BracketLimits>({
    maxAllocationPoints: DEFAULT_MAX_ALLOCATION_POINTS,
    maxTokens: DEFAULT_MAX_TOKENS,
    maxCategory: DEFAULT_MAX_CATEGORY,
  })
  const [isSaving, setIsSaving] = useState(false)
  const [draftSave, setDraftSave] = useState<DraftSave | null>(null)
  const [isImportingBis, setIsImportingBis] = useState(false)
  // Key of the list now in `rankings`. Until it matches the open list, the
  // previous phase is still on screen and must not be edited or saved.
  const [loadedList, setLoadedList] = useState<string | null>(null)
  const [expansionPhaseDeadlines, setExpansionPhaseDeadlines] = useState<Record<string, string | null>>({})

  // Refs for stable callbacks and preventing save loops
  // Using refs instead of state for autosave tracking to prevent re-renders that close dropdowns
  const rankingsRef = useRef(rankings)
  const initialRankingsRef = useRef(initialRankings)
  // Saves run one after another, so an older one can never land on a newer one.
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const savesPendingRef = useRef(0)
  /** The list the newest automatic save is writing, so it is not queued twice. */
  const savingRef = useRef<Record<string, string> | null>(null)
  const lastSavedRankingsRef = useRef<Record<string, string> | null>(null) // Last saved rankings object (for value comparison)
  const submissionDataRef = useRef<NonNullable<ReturnType<typeof usePhaseSubmission>['data']> | null>(null)
  /** The newest copy of each list this page has read or written, so a save that runs after the raider left still knows it. */
  const knownListsRef = useRef(new Map<string, NonNullable<ReturnType<typeof usePhaseSubmission>['data']>>())
  /** Edits left behind in a list that had not saved them yet, put back when the raider returns. */
  const leftEditsRef = useRef(new Map<string, Record<string, string>>())
  const lastSavedRef = useRef<Date | null>(null)
  const autoSaveRef = useRef<() => Promise<void>>(async () => {})
  const localChangesRef = useRef(false) // Track if user made local changes - prevents sync effect from overwriting

  /** True when the list on screen is neither saved nor on its way. */
  const hasUnsavedEdits = () =>
    localChangesRef.current && !rankingsEqual(savingRef.current ?? initialRankingsRef.current, rankingsRef.current)

  // Keep refs in sync
  useEffect(() => {
    rankingsRef.current = rankings
  }, [rankings])

  useEffect(() => {
    initialRankingsRef.current = initialRankings
  }, [initialRankings])

  // Get expansion ID
  const targetExpansionId = viewingExpansionId || currentExpansion?.expansion_id

  const characterId = activeCharacter?.id
  const guildId = activeGuild?.id
  const scope = useMemo<ListScope | null>(
    () => characterId && guildId && targetExpansionId && selectedPhase !== null
      ? { characterId, guildId, expansionId: targetExpansionId, phase: selectedPhase }
      : null,
    [characterId, guildId, targetExpansionId, selectedPhase],
  )
  const openList = scope ? listKey(scope) : null
  const openListRef = useRef(openList)
  const loadedListRef = useRef(loadedList)
  useEffect(() => { openListRef.current = openList }, [openList])
  useEffect(() => { loadedListRef.current = loadedList }, [loadedList])
  const canEditRef = useRef(() => openListRef.current !== null && openListRef.current === loadedListRef.current)
  /** True while this list is the one on screen. Opening it is not enough: until it loads, the refs hold the last one. */
  const isOnScreen = useCallback((key: string) => openListRef.current === key && loadedListRef.current === key, [])

  // --- Bootstrap fast path ---
  //
  // On first mount we fetch a single `/api/loot-list/bootstrap` endpoint
  // that returns tiers + items + submission + rankings in one round-trip,
  // collapsing the previous 3-step waterfall (tiers → phase → items →
  // submission). Until this fetch resolves, we gate the individual SWR
  // hooks below with null keys so they don't duplicate the work. Once
  // bootstrap finishes, we mutate the SWR cache with the returned data
  // and flip `bootstrapReady`, which activates the hooks with real keys
  // — they immediately hit cache and return the same data that the
  // bootstrap request just fetched.
  const [bootstrapReady, setBootstrapReady] = useState(false)
  const bootstrapInFlightRef = useRef(false)
  const bootstrapFiredForRef = useRef<string | null>(null)

  useEffect(() => {
    if (guildLoading) return
    if (!targetExpansionId || !activeGuild?.id || !activeCharacter?.id) return

    // Re-fire bootstrap when the guild/character/expansion combo
    // changes — otherwise a guild switch would leave us showing stale
    // cached data for the previous guild.
    const scopeKey = `${targetExpansionId}:${activeGuild.id}:${activeCharacter.id}`
    if (bootstrapFiredForRef.current === scopeKey) return
    if (bootstrapInFlightRef.current) return

    bootstrapInFlightRef.current = true
    bootstrapFiredForRef.current = scopeKey

    const phaseHint = (() => {
      if (typeof window === 'undefined') return ''
      const p = new URLSearchParams(window.location.search).get('phase')
      return p ? `&phase=${encodeURIComponent(p)}` : ''
    })()

    const url = `/api/loot-list/bootstrap?expansion_id=${targetExpansionId}&guild_id=${activeGuild.id}&character_id=${activeCharacter.id}${phaseHint}`

    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Bootstrap failed: ${res.status}`)
        return res.json()
      })
      .then((data: {
        tiers: RaidTier[]
        current_phase: number
        phase_groups: number[][] | null
        selected_phase: number | null
        selected_phases: number[]
        items: PhaseLootItem[]
        need_tier_slots?: Record<string, number> | null
        submission: LootSubmission | null
        rankings: Record<string, string>
        removedItems: Array<{ loot_item_id: string; rank: number; slot: number }>
        locks?: ListSlotLock[]
      }) => {
        // Seed the SWR cache for each of the three hooks with the shapes
        // they expect. `revalidate: false` prevents SWR from immediately
        // re-fetching the same data we just received.
        const tiersKey = `/api/raid-tiers?expansion_id=${targetExpansionId}&guild_id=${activeGuild.id}`
        swrMutate(
          tiersKey,
          {
            tiers: data.tiers,
            current_phase: data.current_phase,
            phase_groups: data.phase_groups,
          },
          { revalidate: false }
        )

        if (data.selected_phase !== null && data.selected_phases.length > 0) {
          const sortedPhases = [...data.selected_phases].sort((a, b) => a - b)
          const phaseParam = sortedPhases.length === 1
            ? `phase=${sortedPhases[0]}`
            : `phases=${sortedPhases.join(',')}`
          const itemsKey = `/api/loot-items?expansion_id=${targetExpansionId}&${phaseParam}&character_id=${activeCharacter.id}&guild_id=${activeGuild.id}`
          // The slot map rides with the items so the first render already knows
          // whether this group gets the picker (D-12).
          swrMutate(
            itemsKey,
            { items: data.items, need_tier_slots: data.need_tier_slots ?? null },
            { revalidate: false }
          )

          const submissionKey = `/api/loot-submissions?character_id=${activeCharacter.id}&expansion_id=${targetExpansionId}&phase=${data.selected_phase}&guild_id=${activeGuild.id}`
          swrMutate(
            submissionKey,
            {
              submission: data.submission,
              rankings: data.rankings,
              removedItems: data.removedItems,
              locks: data.locks ?? [],
            },
            { revalidate: false }
          )

          // Adopt the server-resolved phase if the client hasn't already
          // picked one (e.g. first render, no URL hint).
          setSelectedPhaseState((prev) => (prev === null ? data.selected_phase : prev))
        }

        setBootstrapReady(true)
      })
      .catch((err) => {
        // If bootstrap fails, fall back to the individual SWR hooks by
        // flipping the gate. This keeps the page working at the cost of
        // the waterfall we were trying to avoid.
        console.error('Loot list bootstrap failed, falling back to individual hooks:', err)
        setBootstrapReady(true)
      })
      .finally(() => {
        bootstrapInFlightRef.current = false
      })
  }, [guildLoading, targetExpansionId, activeGuild?.id, activeCharacter?.id])

  // SWR hooks for data fetching. The args are gated on `bootstrapReady`
  // so they return null keys on first render — this prevents duplicate
  // fetches alongside the bootstrap request.
  const { data: tiersData, isLoading: tiersLoading } = useRaidTiers(
    bootstrapReady ? (targetExpansionId || null) : null,
    bootstrapReady ? (activeGuild?.id || null) : null
  )

  // Sort tiers by raid progression order
  const sortedTiers = useMemo(() => {
    if (!tiersData?.tiers) return []
    return [...tiersData.tiers].sort((a, b) => getRaidTierOrder(a.name) - getRaidTierOrder(b.name))
  }, [tiersData?.tiers])

  // Get unique phases from tiers (sorted)
  const phases = useMemo(() => {
    const phaseSet = new Set<number>()
    sortedTiers.forEach(t => {
      if (t.phase !== undefined && t.phase !== null) {
        phaseSet.add(t.phase)
      }
    })
    return Array.from(phaseSet).sort((a, b) => a - b)
  }, [sortedTiers])

  // Resolve phase groups (merged or individual)
  const resolvedGroups = useMemo(() => {
    return resolvePhaseGroups(tiersData?.phase_groups || null, phases)
  }, [tiersData?.phase_groups, phases])

  // Get all phases in the selected group (for multi-phase item loading)
  const selectedPhases = useMemo(() => {
    if (selectedPhase === null) return null
    const group = resolvedGroups.find(g => g.canonicalPhase === selectedPhase)
    return group ? group.phases : [selectedPhase]
  }, [selectedPhase, resolvedGroups])

  // Get tiers within the selected phase group (for grouping items by raid)
  const phaseTiers = useMemo(() => {
    if (!selectedPhases) return []
    const phaseSet = new Set(selectedPhases)
    return sortedTiers.filter(t => t.phase !== undefined && t.phase !== null && phaseSet.has(t.phase))
  }, [sortedTiers, selectedPhases])

  // Fetch phase submission statuses
  const { data: statusesData } = usePhaseSubmissionStatuses(
    activeCharacter?.id || null,
    activeGuild?.id || null,
    targetExpansionId || null
  )

  // Fetch loot items for the selected phase group (may span multiple phases)
  const { data: itemsData, isLoading: itemsLoading } = usePhaseLootItems(
    bootstrapReady ? (targetExpansionId || null) : null,
    bootstrapReady ? selectedPhases : null,
    bootstrapReady ? (activeCharacter?.id || null) : null,
    bootstrapReady ? (activeGuild?.id || null) : null
  )

  // Fetch submission for the selected phase
  const { data: submissionData, error: submissionError, isLoading: submissionLoading, mutate: mutateSubmission } = usePhaseSubmission(
    bootstrapReady ? (activeCharacter?.id || null) : null,
    bootstrapReady ? (targetExpansionId || null) : null,
    bootstrapReady ? selectedPhase : null,
    bootstrapReady ? (activeGuild?.id || null) : null
  )

  // Fetch equipped items for the character (from WowSims import)
  const { data: gearData, isLoading: gearLoading, mutate: mutateGear } = useCharacterGear(
    activeCharacter?.id || null
  )

  // Create a Set of wowhead IDs for quick lookup (includes both WowSims imports and loot history awards)
  const equippedWowheadIds = useMemo(() => {
    const ids = new Set<number>()
    // Add items from WowSims import
    if (gearData?.items) {
      for (const item of gearData.items) {
        ids.add(item.wowhead_id)
      }
    }
    // Add items from loot history (raid tracking awards)
    if (gearData?.awarded_items) {
      for (const item of gearData.awarded_items) {
        ids.add(item.wowhead_id)
      }
    }
    return ids
  }, [gearData?.items, gearData?.awarded_items])

  // Rows this guild already awarded, by the Master Sheet's own rule. The gear
  // read holds the raider's awards from every guild, and another guild's award
  // never takes a raider out of the running here.
  const wonPositions = useMemo(() => {
    const awards = (gearData?.awarded_items ?? []).filter(award => award.guild_id === activeGuild?.id)
    if (awards.length === 0) return {}
    const itemById = new Map((itemsData?.items ?? []).map(item => [item.id, item]))
    const rows = Object.entries(rankings).map(([key, itemId]) => {
      const [rank, slot] = key.split('-').map(Number)
      return { rank, slot, item: itemById.get(itemId) }
    })
    return pickWonRows(rows, awards.map(award => ({ item: award, awardedDate: award.awarded_date })))
  }, [gearData?.awarded_items, activeGuild?.id, itemsData?.items, rankings])

  // Keep submissionDataRef in sync (must be after submissionData is declared)
  useEffect(() => {
    submissionDataRef.current = submissionData || null
    if (openList && submissionData) knownListsRef.current.set(openList, submissionData)
  }, [submissionData, openList])

  // Award slot locks by position. save_submission_items refuses a save that
  // breaks one, so the guards below keep the editor from building a list the
  // save would bounce. The ref keeps the action callbacks stable.
  const lockedPositions = useMemo(() => {
    const byKey: Record<string, ListSlotLock> = {}
    for (const lock of submissionData?.locks ?? []) {
      byKey[positionKey(Number(lock.rank), Number(lock.slot))] = lock
    }
    return byKey
  }, [submissionData?.locks])
  const lockedPositionsRef = useRef(lockedPositions)
  useEffect(() => {
    lockedPositionsRef.current = lockedPositions
  }, [lockedPositions])

  // Set initial phase from URL or first available (uses canonical phases from groups)
  useEffect(() => {
    if (guildLoading || resolvedGroups.length === 0) return

    const canonicalPhases = resolvedGroups.map(g => g.canonicalPhase)
    const phaseFromUrl = searchParams.get('phase')
    const parsedPhase = phaseFromUrl ? parseInt(phaseFromUrl) : null

    if (parsedPhase !== null && canonicalPhases.includes(parsedPhase)) {
      if (selectedPhase !== parsedPhase) {
        setSelectedPhaseState(parsedPhase)
      }
    } else if (selectedPhase === null || !canonicalPhases.includes(selectedPhase)) {
      // Default to first available group's canonical phase
      const defaultPhase = canonicalPhases[0]
      setSelectedPhaseState(defaultPhase)
      const params = new URLSearchParams(searchParams.toString())
      params.set('phase', defaultPhase.toString())
      router.replace(`?${params.toString()}`, { scroll: false })
    }
  }, [guildLoading, resolvedGroups, searchParams, selectedPhase, router])

  // Load guild settings and phase deadlines in parallel
  // These were previously separate useEffects causing sequential fetches
  useEffect(() => {
    if (!activeGuild?.id) return

    const loadSettingsAndDeadlines = async () => {
      const settingsPromise = supabase
        .from('guild_settings')
        .select('enforce_slot_restrictions, max_allocation_points_per_bracket, max_tokens_per_bracket, max_category_per_bracket')
        .eq('guild_id', activeGuild.id)
        .single()

      const deadlinesPromise = targetExpansionId
        ? supabase
            .from('expansions')
            .select('phase_deadlines')
            .eq('id', targetExpansionId)
            .single()
        : Promise.resolve({ data: null })

      const [settingsResult, deadlinesResult] = await Promise.all([settingsPromise, deadlinesPromise])

      setEnforceSlotRestrictions(settingsResult.data?.enforce_slot_restrictions ?? true)
      setBracketLimits({
        maxAllocationPoints: settingsResult.data?.max_allocation_points_per_bracket ?? DEFAULT_MAX_ALLOCATION_POINTS,
        maxTokens: settingsResult.data?.max_tokens_per_bracket ?? DEFAULT_MAX_TOKENS,
        maxCategory: settingsResult.data?.max_category_per_bracket ?? DEFAULT_MAX_CATEGORY,
      })

      if (deadlinesResult.data?.phase_deadlines) {
        setExpansionPhaseDeadlines(deadlinesResult.data.phase_deadlines as Record<string, string | null>)
      } else {
        setExpansionPhaseDeadlines({})
      }
    }
    loadSettingsAndDeadlines()
  }, [activeGuild?.id, targetExpansionId, supabase])

  // Leaving a list (another phase, character or guild, or leaving the page)
  // saves what is still waiting, then forgets it so the next list loads clean.
  // Declared before the sync effect: cleanups run first, while the refs still
  // hold the list being left.
  useEffect(() => {
    const leftEdits = leftEditsRef.current
    return () => {
      if (openList && canEditRef.current() && localChangesRef.current
        && !rankingsEqual(initialRankingsRef.current, rankingsRef.current)) {
        leftEdits.set(openList, rankingsRef.current)
      }
      void autoSaveRef.current()
      savingRef.current = null
      localChangesRef.current = false
      lastSavedRankingsRef.current = null
      lastSavedRef.current = null
      setDraftSave(null)
    }
  }, [openList])

  // Sync rankings from submission data
  // Only overwrite local rankings on initial load or tier switch, not after our own saves
  useEffect(() => {
    // Nothing has come back for the open list yet, or its read failed.
    if (!submissionData || !openList) return

    const serverRankings = submissionData.rankings || {}
    setOriginalStatus(submissionData.submission?.status || null)

    // Back on a list whose last edits are still on their way, or never made
    // it: show those edits, not the copy from before them.
    const leftEdits = leftEditsRef.current.get(openList)
    leftEditsRef.current.delete(openList)
    if (leftEdits && !rankingsEqual(leftEdits, serverRankings)) {
      localChangesRef.current = true
      setRankings(leftEdits)
      setInitialRankings(serverRankings)
      setLoadedList(openList)
      return
    }

    // Local changes take priority, and a server copy that only confirms our
    // own save has nothing to add.
    const keepLocal = hasUnsavedEdits()
      // The server copy is older than the save on its way.
      || (savesPendingRef.current > 0 && loadedListRef.current === openList)
      || (lastSavedRankingsRef.current !== null && rankingsEqual(lastSavedRankingsRef.current, serverRankings))
    if (!keepLocal) {
      setRankings(serverRankings)
      setInitialRankings(serverRankings)
      lastSavedRankingsRef.current = null
    }
    setLoadedList(openList)
  }, [submissionData, openList])

  // Preload icons and refresh Wowhead tooltips when items load
  useEffect(() => {
    if (!itemsLoading && itemsData?.items?.length) {
      // Lazy-load the icon module, then preload item icons
      const wowheadIds = itemsData.items.map(item => item.wowhead_id)
      import('@/data/item-icons').then(({ preloadItemIcons }) => {
        preloadItemIcons(wowheadIds)
      })
      refreshWowheadTooltips(true)
    }
  }, [itemsLoading, itemsData?.items])

  // Helper to change phase and update URL
  const setSelectedPhase = useCallback((phase: number) => {
    setSelectedPhaseState(phase)
    const params = new URLSearchParams(searchParams.toString())
    params.set('phase', phase.toString())
    window.history.replaceState(null, '', `?${params.toString()}`)
  }, [searchParams])

  // Handle item selection
  const handleItemSelect = useCallback((rank: number, slot: number, itemId: string) => {
    const key = `${rank}-${slot}`
    if (!canEditRef.current() || lockedPositionsRef.current[key]) return

    // Mark that user made local changes - prevents sync effect from overwriting
    localChangesRef.current = true

    if (itemId === '') {
      setRankings(prev => {
        const newRankings = { ...prev }
        delete newRankings[key]
        return newRankings
      })
    } else {
      setRankings(prev => ({ ...prev, [key]: itemId }))
    }
  }, [])

  // Move or swap a ranked item between slots. Drop on empty = move; drop on filled = swap.
  const moveRanking = useCallback((sourceKey: string, targetKey: string) => {
    if (sourceKey === targetKey || !canEditRef.current()) return
    if (lockedPositionsRef.current[sourceKey] || lockedPositionsRef.current[targetKey]) return
    localChangesRef.current = true
    setRankings(prev => {
      const src = prev[sourceKey]
      if (!src) return prev
      const tgt = prev[targetKey]
      const next = { ...prev }
      if (tgt) {
        next[sourceKey] = tgt
        next[targetKey] = src
      } else {
        delete next[sourceKey]
        next[targetKey] = src
      }
      return next
    })
  }, [])

  // Clear all rankings
  const clearAllRankings = useCallback(() => {
    if (!canEditRef.current()) return
    localChangesRef.current = true
    setRankings(prev => {
      // A locked rank keeps its awarded item; everything else is cleared.
      const kept: Record<string, string> = {}
      for (const [key, lock] of Object.entries(lockedPositionsRef.current)) {
        if (prev[key] === lock.loot_item_id) kept[key] = prev[key]
      }
      return kept
    })
  }, [])

  // Import BIS items into rankings using smart bracket-aware placement
  const importBisItems = useCallback(async (): Promise<BisImportResult> => {
    if (!activeCharacter || selectedPhase === null || !targetExpansionId || !activeGuild?.id) {
      return { success: false, importedCount: 0, error: 'No character or phase selected' }
    }
    const importingInto = openListRef.current
    if (!canEditRef.current()) {
      return { success: false, importedCount: 0, error: LIST_LOAD_ERROR }
    }

    setIsImportingBis(true)

    try {
      // Fetch BIS items for all tiers in the phase
      const response = await fetch(
        `/api/bis-items?expansion_id=${targetExpansionId}&phase=${selectedPhase}&character_id=${activeCharacter.id}&guild_id=${activeGuild.id}`
      )
      const data = await response.json()

      if (!response.ok) {
        return {
          success: false,
          importedCount: 0,
          error: data.error || 'Couldn\'t fetch BIS items. Try again.',
          code: data.code
        }
      }

      if (!data.items || data.items.length === 0) {
        return {
          success: false,
          importedCount: 0,
          error: 'No BIS items found for your spec in this raid',
          code: 'NO_ITEMS'
        }
      }

      // The raider opened another list while this was loading.
      if (openListRef.current !== importingInto) {
        return { success: false, importedCount: 0, error: 'Couldn\'t import BIS items. Try again.' }
      }

      // Build slot coverage from equipped gear for upgrade-tier sorting
      const slotCoverage = buildSlotCoverageMap(gearData?.items || [])

      // Sort BIS items by upgrade tier (biggest upgrades first)
      interface BisImportItem {
        loot_item_id: string
        slot: string
        priority: string
      }
      const sortedBisItems = ([...data.items] as BisImportItem[]).sort((a, b) => {
        const tierA = computeUpgradeTier(a.slot, a.priority, slotCoverage)
        const tierB = computeUpgradeTier(b.slot, b.priority, slotCoverage)
        if (tierA !== tierB) return tierA - tierB
        if (a.priority !== b.priority) return a.priority === 'bis' ? -1 : 1
        return (a.slot as string).localeCompare(b.slot as string)
      })

      const { rankings: newRankings, importedCount, skippedForPrioCount } = placeBisItems({
        orderedBisItemIds: sortedBisItems.map(b => b.loot_item_id),
        lootItems: itemsData?.items || [],
        lockedPositions: lockedPositionsRef.current,
        currentRankings: rankingsRef.current,
        equippedWowheadIds,
        enforceSlotRestrictions,
        bracketLimits,
      })

      // Mark that user made local changes
      localChangesRef.current = true

      // Set the new rankings
      setRankings(newRankings)

      return { success: true, importedCount, skippedForPrioCount }
    } catch (error) {
      console.error('Error importing BIS items:', error)
      return {
        success: false,
        importedCount: 0,
        error: error instanceof Error ? error.message : 'Couldn\'t import BIS items. Try again.'
      }
    } finally {
      setIsImportingBis(false)
    }
  }, [activeCharacter, selectedPhase, targetExpansionId, activeGuild?.id, itemsData?.items, equippedWowheadIds, enforceSlotRestrictions, bracketLimits, gearData?.items])

  // A pasted BiS list takes the same path as Import BIS: the raider's own order
  // in, bracket rules and locked ranks respected.
  const previewBisList = useCallback((orderedItemIds: readonly string[]) => placeBisItems({
    orderedBisItemIds: orderedItemIds,
    lootItems: itemsData?.items || [],
    lockedPositions: lockedPositionsRef.current,
    currentRankings: rankingsRef.current,
    equippedWowheadIds,
    enforceSlotRestrictions,
    bracketLimits,
  }), [itemsData?.items, equippedWowheadIds, enforceSlotRestrictions, bracketLimits])

  const applyBisList = useCallback((newRankings: Record<string, string>) => {
    // As for every other edit: the open list must be the one that loaded.
    if (!canEditRef.current()) return false
    localChangesRef.current = true
    setRankings(newRankings)
    return true
  }, [])

  // Check for changes
  const hasChanges = useMemo(() => {
    const currentKeys = Object.keys(rankings).sort()
    const initialKeys = Object.keys(initialRankings).sort()
    if (currentKeys.length !== initialKeys.length) return true
    return currentKeys.some(key => rankings[key] !== initialRankings[key])
  }, [rankings, initialRankings])

  // Editing a reviewed list drops it back to draft through the audited
  // server route, never from the browser: the direct upsert this replaced was
  // the one status change audit_logs could not see
  // (.planning/debug/research-report-one-row-drift.md). Resolves the message
  // to show when the list could not be reopened, or null when it is a draft
  // now. The fallback string is DRAFT copy, held for owner sign-off.
  const reopenForEdit = useCallback(async (submissionId: string): Promise<string | null> => {
    const fallback = 'Couldn\'t reopen this list for editing. Refresh and try again.'
    try {
      const response = await fetch('/api/loot-submissions/reopen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: submissionId }),
      })
      if (response.ok) return null
      const data = await response.json().catch(() => ({}))
      return data.error || fallback
    } catch {
      return fallback
    }
  }, [])

  /** Puts a save behind any already running. */
  const queueSave = useCallback(<T,>(save: () => Promise<T>): Promise<T> => {
    savesPendingRef.current += 1
    const run = saveQueueRef.current.then(save)
    saveQueueRef.current = run.then(() => undefined, () => undefined).then(() => {
      savesPendingRef.current -= 1
    })
    return run
  }, [])

  // Records a save that landed: the cache and the status banner then hold what
  // the server has, and coming back to this list later shows that copy.
  const recordSaved = useCallback((
    target: ListScope,
    saved: NonNullable<typeof submissionData>,
    toSave: Record<string, string>,
  ) => {
    const key = listKey(target)
    knownListsRef.current.set(key, saved)
    const leftEdits = leftEditsRef.current.get(key)
    if (leftEdits && rankingsEqual(leftEdits, toSave)) leftEditsRef.current.delete(key)

    if (isOnScreen(key)) {
      submissionDataRef.current = saved
      initialRankingsRef.current = { ...toSave }
      setInitialRankings({ ...toSave })
      setOriginalStatus(saved.submission?.status ?? null)
      // Store what we saved so the sync effect doesn't overwrite local state
      lastSavedRankingsRef.current = { ...toSave }
      const savedAt = new Date()
      lastSavedRef.current = savedAt
      setDraftSave(saved.submission?.status === 'pending' ? null : { state: 'saved', at: savedAt })
      // An edit made while this was saving is still waiting for its own save.
      localChangesRef.current = !rankingsEqual(rankingsRef.current, toSave)
    }
    void swrMutate(key, saved, { revalidate: false })
  }, [isOnScreen])

  // Writes the list as it is now. Resolves the message to show when the save
  // was refused; throws when it failed on the way and is worth another try.
  const writeDraft = useCallback(async (
    target: ListScope,
    toSave: Record<string, string>,
    known: NonNullable<typeof submissionData>,
  ): Promise<string | null> => {
    // Editing an approved or pending list drops it back to a draft (the raider
    // will need to resubmit); the drop itself is made by the reopen route
    // below, which also clears the stale review fields and writes the audit row.
    const priorStatus = known.submission?.status || 'draft'
    const revertedFromReview = ['approved', 'pending'].includes(priorStatus)
    const targetStatus = revertedFromReview ? 'draft' : priorStatus

    // Verify membership
    const { data: membership, error: membershipError } = await supabase
      .from('character_guild_memberships')
      .select('id, is_active')
      .eq('character_id', target.characterId)
      .eq('guild_id', target.guildId)
      .maybeSingle()

    if (membershipError) throw new Error(membershipError.message)
    if (!membership?.is_active) return 'Your character needs to rejoin this guild.'

    let submissionId = known.submission?.id

    // A reviewed list is reopened server-side before anything is written, so
    // the demotion is audited and a decision that landed meanwhile stays.
    if (revertedFromReview && submissionId) {
      const reopenError = await reopenForEdit(submissionId)
      if (reopenError) return reopenError
    }

    // Use upsert to handle race conditions and unique constraint
    const { data: upsertedSub, error: subError } = await supabase
      .from('loot_submissions')
      .upsert({
        ...(submissionId ? { id: submissionId } : {}),
        character_id: target.characterId,
        guild_id: target.guildId,
        expansion_id: target.expansionId,
        phase: target.phase,
        status: targetStatus,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'character_id,guild_id,expansion_id,phase'
      })
      .select()
      .single()

    if (subError) {
      console.error('[doAutoSave] Failed to upsert submission:', subError)
      if (REFUSED_SAVE_CODES.has(subError.code)) return subError.message
      throw new Error(subError.message)
    }
    submissionId = upsertedSub.id

    // Atomic save: DELETE + INSERT in a single transaction via RPC
    const itemsJson = Object.entries(toSave).map(([key, loot_item_id]) => {
      const [rankStr, slotStr] = key.split('-')
      return { loot_item_id, rank: parseInt(rankStr), slot: parseInt(slotStr) }
    })

    const { error: saveError } = await supabase.rpc('save_submission_items', {
      p_submission_id: submissionId,
      p_items: itemsJson,
    })

    if (saveError) {
      console.error('[doAutoSave] Failed to save items:', saveError)
      if (REFUSED_SAVE_CODES.has(saveError.code)) return saveError.message
      throw new Error(saveError.message)
    }

    recordSaved(target, {
      ...known,
      submission: { ...known.submission, ...upsertedSub, status: targetStatus } as LootSubmission,
      rankings: { ...toSave },
    }, toSave)
    if (targetStatus !== known.submission?.status) {
      void invalidatePhaseSubmissionStatuses(target.characterId, target.guildId, target.expansionId)
    }
    return null
  }, [supabase, reopenForEdit, recordSaved])

  // Saves the waiting edits of the open list. Safe to call at any time: it does
  // nothing when there is nothing to save or the list never loaded.
  const doAutoSave = useCallback((): Promise<void> => {
    const known = submissionDataRef.current
    if (!scope || !known || !canEditRef.current() || !hasUnsavedEdits()) return Promise.resolve()

    const target = scope
    const key = listKey(target)
    let toSave = rankingsRef.current
    savingRef.current = toSave
    setDraftSave({ state: 'saving' })

    return queueSave(async () => {
      let failed = false
      for (let attempt = 0; ; attempt++) {
        // On screen: take the edits made while this waited. Left: keep the
        // list as it was when the raider left it.
        if (isOnScreen(key)) {
          toSave = rankingsRef.current
          savingRef.current = toSave
          if (rankingsEqual(initialRankingsRef.current, toSave)) break
        }
        // The save this waited behind may have written the same list already,
        // or submitted it. Writing it again would pull it back to a draft.
        const knownNow = knownListsRef.current.get(key) ?? known
        if (rankingsEqual(knownNow.rankings || {}, toSave)) break
        // A save that waited behind a failed one is on its way again.
        if (isOnScreen(key)) setDraftSave({ state: 'saving' })
        try {
          const refusal = await writeDraft(target, toSave, knownNow)
          if (refusal) {
            failed = true
            showNotification('error', refusal)
          }
          break
        } catch (error) {
          console.error('Auto-save failed:', error)
          if (attempt >= AUTOSAVE_RETRY_MS.length) {
            failed = true
            showNotification('error', error instanceof Error ? error.message : 'Auto-save failed')
            break
          }
          await new Promise(resolve => setTimeout(resolve, AUTOSAVE_RETRY_MS[attempt]))
        }
      }
      if (savingRef.current === toSave) savingRef.current = null
      // recordSaved has already said "saved". Still "saving" here means the save
      // failed, or that the edit was undone before there was anything to write.
      if (isOnScreen(key)) {
        const lastSaved = lastSavedRef.current
        setDraftSave(current => {
          if (failed) return { state: 'failed' }
          if (current?.state !== 'saving') return current
          return lastSaved ? { state: 'saved', at: lastSaved } : null
        })
      }
    })
  }, [scope, queueSave, writeDraft, showNotification, isOnScreen])

  const retryDraftSave = useCallback(() => { void autoSaveRef.current() }, [])

  // Keep autoSave ref up to date
  useEffect(() => {
    autoSaveRef.current = doAutoSave
  }, [doAutoSave])

  // Auto-save when rankings change (debounced). initialRankings is a dependency
  // so an edit made during a save gets its own turn once that save lands.
  useEffect(() => {
    if (!openList || loadedList !== openList || !hasUnsavedEdits()) return

    const sinceLastSave = lastSavedRef.current ? Date.now() - lastSavedRef.current.getTime() : Infinity
    const timer = setTimeout(() => {
      void autoSaveRef.current()
    }, Math.max(AUTOSAVE_DELAY_MS, AUTOSAVE_MIN_GAP_MS - sinceLastSave))

    return () => clearTimeout(timer)
  }, [rankings, initialRankings, openList, loadedList])

  // Closing the tab or reloading would drop an edit that has not saved yet, so
  // the browser asks first. Hiding the page (switching apps on a phone) and
  // getting the connection back both save straight away.
  useEffect(() => {
    const saveNow = () => { void autoSaveRef.current() }
    const onHide = () => { if (document.visibilityState === 'hidden') saveNow() }
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedEdits() && savesPendingRef.current === 0) return
      saveNow()
      event.preventDefault()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', saveNow)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('online', saveNow)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [])

  // Save submission (manual save/submit)
  const saveSubmission = useCallback(async (submit: boolean, options?: SaveSubmissionOptions): Promise<SaveSubmissionResult> => {
    if (!scope || !activeCharacter || selectedPhase === null || !targetExpansionId || !activeGuild?.id) {
      return { ok: false, message: 'No character or phase selected' }
    }
    // Saving over a list that did not load would replace it with an empty one.
    if (!submissionDataRef.current || !canEditRef.current()) {
      if (!options?.quiet) showNotification('error', LIST_LOAD_ERROR)
      return { ok: false, message: LIST_LOAD_ERROR }
    }

    // The picker passes the finished list; the editor saves its state.
    const toSave = options?.rankings ?? rankings
    const knownAtClick = submissionDataRef.current

    setIsSaving(true)

    return queueSave(async (): Promise<SaveSubmissionResult> => {
    // Read after any running auto-save, which may have created or reopened the list.
    const submissionData = knownListsRef.current.get(listKey(scope)) ?? knownAtClick
    // Set once the list is stored as a draft, so a refused submit still shows what was saved.
    let recordAs: ((status: 'draft' | 'pending') => void) | null = null

    try {
      // Verify membership, the same check auto-save runs. Throwing (not
      // returning) lets the catch below show the message and still clears the
      // saving state after it.
      const { data: membership, error: membershipError } = await supabase
        .from('character_guild_memberships')
        .select('id, is_active')
        .eq('character_id', activeCharacter.id)
        .eq('guild_id', activeGuild.id)
        .maybeSingle()

      if (membershipError || !membership?.is_active) {
        throw new Error('Your character needs to rejoin this guild.')
      }

      let submissionId = submissionData?.submission?.id

      // Saving over a reviewed list reopens it through the audited route first;
      // throwing lets the catch below show the message.
      const priorStatus = submissionData?.submission?.status || 'draft'
      if (['approved', 'pending'].includes(priorStatus) && submissionId) {
        const reopenError = await reopenForEdit(submissionId)
        if (reopenError) throw new Error(reopenError)
      }

      // Always save items as draft first (validation happens server-side on submit)
      const { data: upsertedSub, error: subError } = await supabase
        .from('loot_submissions')
        .upsert({
          ...(submissionId ? { id: submissionId } : {}),
          character_id: activeCharacter.id,
          guild_id: activeGuild.id,
          expansion_id: targetExpansionId,
          phase: selectedPhase,
          status: 'draft',
          submitted_at: submissionData?.submission?.submitted_at || null,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'character_id,guild_id,expansion_id,phase'
        })
        .select()
        .single()

      if (subError) {
        console.error('[saveSubmission] Failed to upsert submission:', subError)
        throw subError
      }
      submissionId = upsertedSub.id

      // Atomic save: DELETE + INSERT in a single transaction via RPC
      const itemsJson = Object.entries(toSave).map(([key, loot_item_id]) => {
        const [rankStr, slotStr] = key.split('-')
        return { loot_item_id, rank: parseInt(rankStr), slot: parseInt(slotStr) }
      })

      const { error: saveError } = await supabase.rpc('save_submission_items', {
        p_submission_id: submissionId,
        p_items: itemsJson,
      })

      if (saveError) {
        console.error('[saveSubmission] Failed to save items:', saveError)
        throw new Error(saveError.message)
      }

      recordAs = status => {
        // Explicit rankings also become the editor state, so a later read of
        // rankings sees what was saved.
        if (options?.rankings && isOnScreen(listKey(scope))) {
          rankingsRef.current = { ...toSave }
          setRankings({ ...toSave })
        }
        recordSaved(scope, {
          ...submissionData,
          submission: {
            ...submissionData.submission,
            ...upsertedSub,
            status,
            // Submitting clears the officer's note on the server too.
            ...(status === 'pending' ? { review_notes: null, change_rejected_at: null } : {}),
          } as LootSubmission,
          rankings: { ...toSave },
        }, toSave)

        // Invalidate phase statuses (for the tab badges)
        invalidatePhaseSubmissionStatuses(activeCharacter.id, activeGuild.id, targetExpansionId)
      }

      // If submitting, call the server-side validation + promotion API
      if (submit) {
        const response = await fetch('/api/loot-submissions/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submission_id: submissionId,
            submission_note: options?.note?.trim() || undefined,
          })
        })

        if (!response.ok) {
          // A body that is not JSON (a proxy error page) gives no code.
          const data = await response.json().catch(() => null)
          if (data?.violations) {
            const violationMsg = data.violations.map((v: { bracket: string; detail: string }) => `${v.bracket}: ${v.detail}`).join('. ')
            throw new SubmitRefusal(`Bracket rules violated. ${violationMsg}`, data.code, data)
          }
          throw new SubmitRefusal(data?.error || 'Couldn\'t submit list', data?.code, data ?? undefined)
        }
      }

      if (!options?.quiet && !options?.quietSuccess) {
        showNotification(
          'success',
          options?.successMessage ??
            (submit ? 'Loot List submitted. Officers will review it.' : 'Draft saved. Pick up where you left off anytime.')
        )
      }
      trackClientEvent(submit ? 'loot_list_submitted' : 'loot_list_saved', {
        character_id: activeCharacter.id,
        phase: selectedPhase,
        item_count: Object.keys(toSave).length
      })

      // Notify officers when submitting (fire and forget)
      if (submit && activeGuild) {
        fetch('/api/discord/notify-officers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild_id: activeGuild.id,
            character_id: activeCharacter.id,
            character_name: activeCharacter.name,
            phase: selectedPhase,
            guild_name: activeGuild.name
          })
        }).catch(err => console.error('Failed to notify officers:', err))
      }

      recordAs(submit ? 'pending' : 'draft')

      // Update sidebar badge count immediately (for officers viewing the nav)
      if (submit) {
        notifySubmissionChanged()
      }
      setIsSaving(false)
      return { ok: true }
    } catch (error) {
      recordAs?.('draft')
      const message = error instanceof Error ? error.message : 'Couldn\'t save. Try again.'
      if (!options?.quiet) showNotification('error', message)
      setIsSaving(false)
      return error instanceof SubmitRefusal
        ? { ok: false, message, code: error.code, details: error.details }
        : { ok: false, message }
    }
    })
  }, [scope, activeCharacter, selectedPhase, targetExpansionId, activeGuild, rankings, supabase, showNotification, queueSave, reopenForEdit, recordSaved, isOnScreen])

  // Refresh data - clears local changes to allow fresh data to load
  const refreshData = useCallback(() => {
    localChangesRef.current = false
    lastSavedRankingsRef.current = null
    mutateSubmission()
  }, [mutateSubmission])

  // Remove a single item from an approved submission without changing its status
  const removeApprovedItem = useCallback(async (
    lootItemId: string,
    _itemName: string,
    position: { rank: number; slot: number },
  ): Promise<boolean> => {
    const submissionId = submissionDataRef.current?.submission?.id
    if (!submissionId || !activeGuild?.id) {
      console.error('[removeApprovedItem] Missing submissionId or guildId', { submissionId, guildId: activeGuild?.id })
      return false
    }

    try {
      const response = await fetch('/api/loot-submissions/remove-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          submission_id: submissionId,
          loot_item_id: lootItemId,
          rank: position.rank,
          slot: position.slot,
        }),
      })

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        console.error('[removeApprovedItem] API error:', response.status, data)
        return false
      }

      // Remove the one copy from local rankings state
      setRankings(prev => removeRankingAt(prev, lootItemId, position))

      // Refresh from server to get clean state
      localChangesRef.current = false
      lastSavedRankingsRef.current = null
      mutateSubmission()
      return true
    } catch {
      return false
    }
  }, [activeGuild?.id, mutateSubmission])

  // Restore a previously removed item on an approved submission
  const restoreRemovedItem = useCallback(async (
    lootItemId: string,
    position: { rank: number; slot: number },
  ): Promise<boolean> => {
    const submissionId = submissionDataRef.current?.submission?.id
    if (!submissionId || !activeGuild?.id) {
      console.error('[restoreRemovedItem] Missing submissionId or guildId', { submissionId, guildId: activeGuild?.id })
      return false
    }

    try {
      const response = await fetch('/api/loot-submissions/remove-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          submission_id: submissionId,
          loot_item_id: lootItemId,
          restore: true,
          rank: position.rank,
          slot: position.slot,
        }),
      })

      if (!response.ok) {
        const text = await response.text()
        console.error('[restoreRemovedItem] API error:', response.status, text)
        return false
      }

      localChangesRef.current = false
      lastSavedRankingsRef.current = null
      mutateSubmission()
      return true
    } catch (err) {
      console.error('[restoreRemovedItem] Network error:', err)
      return false
    }
  }, [activeGuild?.id, mutateSubmission])

  // Refresh character gear data
  const refreshGear = useCallback(() => {
    if (activeCharacter?.id) {
      invalidateCharacterGear(activeCharacter.id)
      mutateGear()
    }
  }, [activeCharacter?.id, mutateGear])

  // Get phase deadline - prefer expansion's phase_deadlines, fall back to tier deadline
  const phaseDeadline = useMemo(() => {
    if (selectedPhase === null) return null
    // First check expansion's phase_deadlines
    const phaseKey = selectedPhase.toString()
    if (expansionPhaseDeadlines[phaseKey]) {
      return expansionPhaseDeadlines[phaseKey]
    }
    // Fall back to deadline from the first tier in the phase
    const tier = phaseTiers[0]
    return tier?.submission_deadline || null
  }, [selectedPhase, expansionPhaseDeadlines, phaseTiers])

  // Loading states
  // We count bootstrap as "loading" until it resolves so the skeleton
  // stays up during the single bootstrap round-trip. Once bootstrap
  // finishes and seeds the SWR cache, the individual hooks return
  // immediately and neither tiersLoading nor itemsLoading flips true.
  const isLoading = guildLoading || !bootstrapReady || tiersLoading
  const isContentLoading = !bootstrapReady || itemsLoading || submissionLoading
  // A failed revalidation keeps the data it had, so only a read with nothing to show counts.
  const loadFailed = Boolean(submissionError) && !submissionData

  // A failed tiers fetch leaves tiersData undefined, so errors do not
  // masquerade as "no raids" -- this only flips true once tiers have
  // actually loaded and come back empty.
  const hasNoRaidTiers = !isLoading && tiersData !== undefined && tiersData.tiers.length === 0

  // Filter loot items to only include those from active tiers
  // This is a client-side safety filter in case the API cache is stale
  const filteredLootItems = useMemo(() => {
    const items = itemsData?.items || []
    if (items.length === 0) return items

    // Get IDs of active tiers in the current phase
    const activeTierIds = new Set(
      phaseTiers
        .filter(t => t.is_guild_active !== false)
        .map(t => t.id)
    )

    // If no active tiers info, return all items (fallback)
    if (activeTierIds.size === 0 && phaseTiers.length > 0) {
      return items
    }

    // Filter items to only those from active tiers
    return items.filter(item => activeTierIds.has(item.raid_tier_id))
  }, [itemsData?.items, phaseTiers])

  // Memoize data value to prevent unnecessary re-renders
  // This object changes when data state changes
  const needTierSlots = itemsData?.need_tier_slots ?? null

  const dataValue = useMemo<LootListDataContextType>(() => ({
    lootItems: filteredLootItems,
    needTierSlots,
    submission: submissionData?.submission || null,
    rankings,
    raidTiers: sortedTiers,
    phaseTiers,
    phases,
    resolvedGroups,
    phaseSubmissionStatuses: statusesData?.phaseStatuses || {},
    selectedPhase,
    phaseDeadline,
    enforceSlotRestrictions,
    bracketLimits,
    equippedItems: gearData?.items || [],
    equippedWowheadIds,
    isLoading,
    isContentLoading,
    isSaving,
    isImportingBis,
    isGearLoading: gearLoading,
    hasNoRaidTiers,
    loadFailed,
    hasChanges,
    draftSave,
    initialRankings,
    originalStatus,
    removedItems: submissionData?.removedItems || [],
    lockedPositions,
    wonPositions
  }), [
    filteredLootItems,
    needTierSlots,
    submissionData?.submission,
    rankings,
    sortedTiers,
    phaseTiers,
    phases,
    statusesData?.phaseStatuses,
    selectedPhase,
    phaseDeadline,
    enforceSlotRestrictions,
    bracketLimits,
    gearData?.items,
    equippedWowheadIds,
    isLoading,
    isContentLoading,
    isSaving,
    isImportingBis,
    gearLoading,
    hasNoRaidTiers,
    loadFailed,
    hasChanges,
    draftSave,
    initialRankings,
    originalStatus,
    submissionData?.removedItems,
    lockedPositions,
    wonPositions
  ])

  // Memoize actions value - these are stable functions that rarely change
  // Components using only actions won't re-render when data changes
  const actionsValue = useMemo<LootListActionsContextType>(() => ({
    setSelectedPhase,
    handleItemSelect,
    moveRanking,
    clearAllRankings,
    saveSubmission,
    reopenForEdit,
    retryDraftSave,
    refreshData,
    importBisItems,
    previewBisList,
    applyBisList,
    refreshGear,
    removeApprovedItem,
    restoreRemovedItem
  }), [
    setSelectedPhase,
    handleItemSelect,
    moveRanking,
    clearAllRankings,
    saveSubmission,
    reopenForEdit,
    retryDraftSave,
    refreshData,
    importBisItems,
    previewBisList,
    applyBisList,
    refreshGear,
    removeApprovedItem,
    restoreRemovedItem
  ])

  return (
    <LootListDataContext.Provider value={dataValue}>
      <LootListActionsContext.Provider value={actionsValue}>
        {children}
      </LootListActionsContext.Provider>
    </LootListDataContext.Provider>
  )
}

// Hook for components that only need data (most common use case)
export function useLootListData() {
  const context = useContext(LootListDataContext)
  if (!context) {
    throw new Error('useLootListData must be used within a LootListProvider')
  }
  return context
}

// Hook for components that only need actions (prevents re-renders from data changes)
export function useLootListActions() {
  const context = useContext(LootListActionsContext)
  if (!context) {
    throw new Error('useLootListActions must be used within a LootListProvider')
  }
  return context
}

// Combined hook for backward compatibility
// Components using this will re-render on any context change
export function useLootList(): LootListContextType {
  const data = useLootListData()
  const actions = useLootListActions()
  return { ...data, ...actions }
}

// Re-export types for external use
export type { LootItem, PhaseLootItem }
