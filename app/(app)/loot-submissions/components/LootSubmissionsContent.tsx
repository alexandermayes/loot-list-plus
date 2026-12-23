'use client'

import { createClient } from '@/utils/supabase/client'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { SubmissionsListSkeleton, LootSubmissionsBodySkeleton, LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeletons'
import { StatusBadge, type SubmissionStatus } from '@/components/ui/status-badge'
import { ClassificationBadge } from '@/components/ui/classification-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { ScrollIcon, AlertCircleIcon, Delete01Icon, Cancel01Icon, Search01Icon, LockIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useConfirm } from '@/components/ui/confirm-modal'
import { Spinner } from '@/components/ui/loading-spinner'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Heading } from '@/components/ui/typography'
import ItemLink from '@/app/components/ItemLink'
import { useRaidTeam } from '@/app/hooks/useRaidTeam'
import { TeamSelector } from '@/app/components/TeamSelector'
import { refreshWowheadTooltips } from '@/lib/wowhead'
import { trackClientEvent } from '@/utils/analytics/client'
import { notifySubmissionChanged } from '@/app/hooks/usePendingSubmissionCount'
import { resolvePhaseGroups, getPhaseGroupLabel, getPhaseGroupShortLabel, getCanonicalPhase, type PhaseGroup } from '@/domain/expansion/phase-groups'
import { getRaidIcon, getRaidShorthand } from '@/utils/raidIcons'
import { Card } from '@/components/ui/card'
import { getGuildGame } from '@/domain/expansion/game'
import { detailRowKey, withoutDetailRow, restoreDetailRow, groupDetailRowsByRank, positionKey } from '@/domain/loot/list-row-updates'
import { lockedRankTitle, LOCKED_RANK_LABEL, type ListSlotLock } from '@/domain/loot/slot-locks'
import { pickWonRows, type ListAward } from '@/domain/loot/won-rows'
import { WonMark } from '@/app/components/WonMark'
import { diffListItems, type DiffEntry } from '@/domain/loot/list-diff'
import { bulkDeleteIds, bulkDeleteNotice } from '@/domain/loot/bulk-delete'
import { createPendingReviewNotification, type ReviewNotificationPayload } from './review-notification'
import { buildReviewRows, type ReviewDetailRow, type ReviewNeedLine } from './review-need-lines'
import { classTextColor } from '@/lib/class-text-color'

// API-only copy, owner review pending (04-19 sign-off predates it). Only a
// list saved outside the editor and picker has a row off slots 1 and 2, and
// the submit route refuses those since CR-01, so officers see this label only
// on a list promoted before that check.
const OTHER_ROW_LABEL = 'Other row'

// Proposed copy; owner sign-off is pending.
const REVIEW_COPY = {
  listsError: "Couldn't load Loot Lists. Check your connection and try again.",
  detailsError: "Couldn't load this list, so it can't be reviewed yet. Check your connection and try again.",
  noteBadge: 'Has a note',
  noteBadgeError: "Notes didn't load",
  noteFrom: (name: string) => `Note from ${name}`,
  noteError: "Couldn't load notes from raiders, so this list may have one you can't see. Check your connection and try again.",
  noMatchTitle: 'No lists match',
  noMatchDescription: 'Lists are hidden by the status, phase, team or search you picked.',
  clearFilters: 'Show all lists',
}

const NOTE_SUGGESTIONS = [
  { text: 'You cannot make changes after the deadline without officer approval.' },
  { text: 'Both columns need to be filled out before we can approve.', itemListsOnly: true },
  { text: 'Your list is looking sparse. Try to rank at least 20 items.', itemListsOnly: true },
  { text: 'Some items on your list aren\'t available in this raid tier.', itemListsOnly: true },
  { text: 'Some items are listed too many times. Most items can only appear once.', itemListsOnly: true },
  { text: 'Looks good, approved!' },
]

interface Submission {
  id: string
  status: string
  submitted_at: string | null
  review_notes: string | null
  character_id: string
  tier_name?: string
  tier_id?: string
  resubmission_count: number
  user: {
    id: string
    user_metadata: {
      full_name?: string
      provider_id?: string
      avatar_url?: string
    }
  }
  member: {
    character_name: string
    role: string
    class: {
      name: string
      color_hex: string
    }
  }
  /** Null when the count could not be read. */
  item_count: number | null
  /** The raider's note to officers: null when they sent none, undefined when notes could not be read. */
  raider_note: string | null | undefined
}

interface SnapshotItem {
  rank: number
  slot: number
  loot_item_id: string
  item_name: string
}

interface Phase {
  phase: number
  expansion_id: string
  expansion_name: string
}

interface RaidTierInfo {
  name: string
  phase: number | null
}

// The review read also carries kind, need_key and the tier so a Discovery
// list's fan-out rows can be shown once per need (D-28).
type SubmissionDetailItem = ReviewDetailRow

interface RawSubmissionCharacter {
  name: string | null
  class: { name: string; color_hex: string } | Array<{ name: string; color_hex: string }>
}

interface RawSubmission {
  id: string
  status: string
  submitted_at: string | null
  review_notes: string | null
  character_id: string
  expansion_id: string
  phase: number
  resubmission_count: number
  character: RawSubmissionCharacter | RawSubmissionCharacter[]
}

interface LootSubmissionsContentProps {
  // Server-rendered heading from page.tsx — LCP target until the client
  // takes over with the same markup.
  serverHeading?: React.ReactNode
}

const SUBMISSION_COLUMNS = `
  id,
  status,
  submitted_at,
  review_notes,
  character_id,
  expansion_id,
  phase,
  resubmission_count,
  character:characters (
    name,
    class:wow_classes (
      name,
      color_hex
    )
  )
`

/** Live item counts by list id, read server-side to avoid RLS overhead; null when the read failed. */
async function fetchItemCounts(ids: string[]): Promise<Record<string, number> | null> {
  if (ids.length === 0) return {}
  try {
    // POST, so a long list does not hit the URL length limit
    const res = await fetch('/api/loot-submissions/item-counts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}

/** Raiders' notes by list id, or one list's. Only this route can read them; null when the read failed. */
async function fetchRaiderNotes(guildId: string, submissionId?: string): Promise<Record<string, string> | null> {
  const params = new URLSearchParams({ guild_id: guildId, ...(submissionId ? { submission_id: submissionId } : {}) })
  try {
    const res = await fetch(`/api/loot-submissions/notes?${params}`)
    return res.ok ? ((await res.json()).notes ?? {}) : null
  } catch {
    return null
  }
}

async function toSubmissions(rows: RawSubmission[], groups: PhaseGroup[], guildId: string): Promise<Submission[]> {
  const [counts, notes] = await Promise.all([fetchItemCounts(rows.map(row => row.id)), fetchRaiderNotes(guildId)])
  return rows.map((sub) => {
    const character = Array.isArray(sub.character) ? sub.character[0] : sub.character
    const charClass = Array.isArray(character?.class) ? character.class[0] : character?.class
    const group = groups.find(g => g.phases.includes(sub.phase))
    return {
      id: sub.id,
      status: sub.status,
      submitted_at: sub.submitted_at,
      review_notes: sub.review_notes,
      character_id: sub.character_id,
      resubmission_count: sub.resubmission_count ?? 0,
      tier_name: group ? getPhaseGroupLabel(group) : `Phase ${sub.phase}`,
      tier_id: sub.expansion_id,
      member: {
        character_name: character?.name || 'Unknown Character',
        role: 'Member',
        class: {
          name: charClass?.name || 'Unknown',
          color_hex: charClass?.color_hex || '#ffffff',
        },
      },
      item_count: counts ? counts[sub.id] || 0 : null,
      raider_note: notes ? notes[sub.id] ?? null : undefined,
      user: { id: '', user_metadata: {} },
    }
  })
}

/**
 * The review modal's ranked rows before they arrive: the rank and two item
 * columns from sm up, the rank cards on a phone. Same paddings as the real
 * rows, so the list does not jump when it fills in.
 */
function ReviewDetailsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <LoadingRegion label="Loading this loot list">
      <div className="hidden sm:block">
        <table className="w-full">
          <thead>
            <tr className="bg-background-subtle border-b border-border">
              <th className="px-3 py-2 text-left text-xs w-12"><SkeletonText className="w-8" /></th>
              <th className="px-3 py-2 text-left text-xs"><SkeletonText className="w-14" /></th>
              <th className="px-3 py-2 text-left text-xs"><SkeletonText className="w-14" /></th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i} className="border-b border-border">
                <td className="px-3 py-2 text-sm"><SkeletonText className="w-5" /></td>
                {[0, 1].map((col) => (
                  <td key={col} className="px-3 py-2">
                    <div className="flex h-[19.5px] items-center gap-1">
                      <Skeleton className="h-[18px] w-[18px] shrink-0 rounded-sm" />
                      <Skeleton className={`h-3 ${col === 0 ? 'w-40' : 'w-32'}`} />
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sm:hidden space-y-2 p-2">
        {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <div className="px-3 py-2 flex items-center gap-2">
              <Skeleton className="w-8 h-6 rounded" />
              <SkeletonText className="text-13 w-16" />
            </div>
            {[0, 1].map((slot) => (
              <div key={slot} className="px-3 py-2 border-t border-border/50">
                <SkeletonText className="text-11 w-12 mb-1" />
                <SkeletonText className="text-sm w-44" />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </LoadingRegion>
  )
}

export default function LootSubmissionsContent({ serverHeading }: LootSubmissionsContentProps = {}) {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [phases, setPhases] = useState<Phase[]>([])
  const [activePhase, setActivePhase] = useState<Phase | 'all' | null>(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [contentLoading, setContentLoading] = useState(false)
  const [reviewing, setReviewing] = useState<string | null>(null)
  // Which decision the running review is, so only Approve or only Reject turns.
  const [reviewingStatus, setReviewingStatus] = useState<'approved' | 'rejected' | null>(null)
  const [reviewNotes, setReviewNotes] = useState('')
  const [undoAction, setUndoAction] = useState<{ submissionId: string; characterName: string; newStatus: string } | null>(null)
  const [undoTimer, setUndoTimer] = useState<ReturnType<typeof setTimeout> | null>(null)
  const [undoing, setUndoing] = useState(false)
  // One controller per mount: holds the review DM until the undo window
  // ends (GH #353 D-08).
  const [pendingNotification] = useState(() => createPendingReviewNotification())
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')
  const [guildId, setGuildId] = useState<string | null>(null)
    const [viewingSubmission, setViewingSubmission] = useState<string | null>(null)
  const [submissionDetails, setSubmissionDetails] = useState<SubmissionDetailItem[]>([])
  // Award slot locks of the viewed list, keyed "{rank}-{slot}"
  const [submissionLocks, setSubmissionLocks] = useState<Record<string, ListSlotLock>>({})
  // This guild's awards to the viewed raider, to mark the rows they already won
  const [submissionAwards, setSubmissionAwards] = useState<ListAward[]>([])
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [detailsFailed, setDetailsFailed] = useState(false)
  // Read again with the open list's items, so the two always belong together.
  // Null when there is none, undefined when it could not be read.
  const [openNote, setOpenNote] = useState<string | null | undefined>(null)
  const [listsFailed, setListsFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [initialAttempt, setInitialAttempt] = useState(0)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'single' | 'pending' | 'all', id?: string, ids?: string[] } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [resolvedGroups, setResolvedGroups] = useState<PhaseGroup[]>([])
  const [raidTierInfos, setRaidTierInfos] = useState<RaidTierInfo[]>([])
  const [submissionDiff, setSubmissionDiff] = useState<DiffEntry[]>([])
  const [loadingDiff, setLoadingDiff] = useState(false)
  const [removingItemId, setRemovingItemId] = useState<string | null>(null)
  const [restoringItemId, setRestoringItemId] = useState<string | null>(null)
  const [revertingChanges, setRevertingChanges] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // PERFORMANCE: Track current request to prevent race conditions when rapidly clicking submissions
  const currentDetailRequestRef = useRef<string | null>(null)

  const supabase = createClient()
  const router = useRouter()
  const { activeGuild, loading: guildLoading, hasPermission } = useGuildContext()
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()
  const { activeTeamId, teams, hasTeams, setTeam, loading: teamsLoading, loadFailed: teamsFailed, retry: retryTeams } = useRaidTeam()
  // Kept with its team, so one team's members never filter another team's lists.
  const [teamMembers, setTeamMembers] = useState<{ teamId: string; ids: Set<string> } | null>(null)
  const [teamMembersFailed, setTeamMembersFailed] = useState(false)
  const teamCharacterIds = activeTeamId && teamMembers?.teamId === activeTeamId ? teamMembers.ids : null
  // Until the guild's teams and the picked team's members are known the lists
  // below cannot be scoped, and neither can the bulk deletes.
  const teamFailed = teamsFailed || teamMembersFailed
  const teamPending = teamsLoading || (Boolean(activeTeamId) && !teamCharacterIds)

  useEffect(() => {
    document.title = 'LootList+ • Loot Submissions'
    trackClientEvent('admin_pending_submissions_viewed')
  }, [])

  // A held review DM must still go out if the officer closes the tab or
  // navigates away inside the undo window: pagehide fires for both, and
  // keepalive lets the request outlive the page (GH #353 D-08).
  useEffect(() => {
    const releaseOnHide = () => pendingNotification.release({ keepalive: true })
    window.addEventListener('pagehide', releaseOnHide)
    return () => {
      window.removeEventListener('pagehide', releaseOnHide)
      releaseOnHide()
    }
  }, [pendingNotification])

  // Refresh Wowhead tooltips when submission details modal opens
  // Uses centralized debounced refresh to prevent excessive API calls
  useEffect(() => {
    if (submissionDetails.length > 0) {
      refreshWowheadTooltips()
    }
  }, [submissionDetails])

  // Fetch team member character IDs when a team is selected
  useEffect(() => {
    setTeamMembersFailed(false)
    if (!activeTeamId) return
    let stale = false
    const supabaseClient = createClient()
    supabaseClient
      .from('raid_team_members')
      .select('character_id')
      .eq('raid_team_id', activeTeamId)
      .then(({ data }: { data: { character_id: string }[] | null }) => {
        if (stale) return
        if (data) setTeamMembers({ teamId: activeTeamId, ids: new Set(data.map(m => m.character_id)) })
        else setTeamMembersFailed(true)
      })
    return () => { stale = true }
  }, [activeTeamId, reloadKey])

  // Track whether we've done the initial parallel load so the "re-fetch on
  // phase change" effect below doesn't double-fire for the first render.
  const initialLoadRef = useRef(false)
  // The newest list read wins; an older one that answers late is dropped.
  const listRequestRef = useRef(0)
  const resolvedGroupsRef = useRef<PhaseGroup[]>([])

  useEffect(() => {
    const loadData = async () => {
      // Wait for guild context to finish loading
      if (guildLoading) {
        return
      }

      if (!hasPermission('manage_submissions')) {
        router.push('/overview')
        return
      }

      if (!activeGuild) {
        setInitialLoading(false)
        return
      }

      try {
        setGuildId(activeGuild.id)

        // Get expansion info, raid tiers, and phase groups
        const expansionId = activeGuild.active_expansion_id
        if (expansionId) {
          // Kick off expansion+tiers AND the initial submissions fetch
          // in parallel so the submissions list doesn't wait for the
          // metadata queries to finish before its own round-trip starts.
          setContentLoading(true)
          const [
            { data: expansion },
            { data: tiersData },
            { data: submissionsData, error: submissionsError },
          ] = await Promise.all([
            supabase
              .from('expansions')
              .select('id, name, phase_groups')
              .eq('id', expansionId)
              .single(),
            supabase
              .from('raid_tiers')
              .select('name, phase')
              .eq('expansion_id', expansionId),
            supabase
              .from('loot_submissions')
              .select(SUBMISSION_COLUMNS)
              .eq('guild_id', activeGuild.id)
              .neq('status', 'draft')
              .eq('expansion_id', expansionId)
              .order('submitted_at', { ascending: false }),
          ])

          if (expansion) {
            const tiers = (tiersData || []) as RaidTierInfo[]
            setRaidTierInfos(tiers)

            const availablePhases = [...new Set(tiers.map(t => t.phase).filter((p): p is number => p != null))].sort((a, b) => a - b)
            const phaseGroupsConfig = (expansion.phase_groups as number[][] | null) || null
            const groups = resolvePhaseGroups(phaseGroupsConfig, availablePhases)
            setResolvedGroups(groups)
            resolvedGroupsRef.current = groups

            // Create phase options from resolved groups (canonical phases)
            const phaseOptions: Phase[] = groups.map(g => ({
              phase: g.canonicalPhase,
              expansion_id: expansion.id,
              expansion_name: expansion.name
            }))
            setPhases(phaseOptions)
            setActivePhase('all')

            // Finish the submissions pipeline (item counts + formatting)
            // now that we have phase groups available for tier labels.
            setListsFailed(Boolean(submissionsError))
            if (!submissionsError && submissionsData) {
              setSubmissions(await toSubmissions(submissionsData as RawSubmission[], groups, activeGuild.id))
            }
            setContentLoading(false)
            initialLoadRef.current = true
          } else {
            setListsFailed(true)
            setContentLoading(false)
          }
        }
      } catch (error) {
        console.error('Error loading submissions data:', error)
        setListsFailed(true)
        setContentLoading(false)
      } finally {
        setInitialLoading(false)
      }
    }

    if (!guildLoading) {
      loadData().catch(console.error)
    }
  }, [guildLoading, activeGuild, initialAttempt])

  const loadSubmissions = useCallback(async (guildId: string, phase: Phase | 'all', expansionId?: string) => {
    const request = ++listRequestRef.current
    setContentLoading(true)

    // Build query for submissions with character info
    // Exclude drafts - they haven't been submitted for review yet
    let query = supabase
      .from('loot_submissions')
      .select(SUBMISSION_COLUMNS)
      .eq('guild_id', guildId)
      .neq('status', 'draft')

    // Filter by expansion
    if (expansionId) {
      query = query.eq('expansion_id', expansionId)
    }

    // Filter by phase group if not 'all'
    if (phase !== 'all') {
      const group = resolvedGroupsRef.current.find(g => g.canonicalPhase === phase.phase)
      if (group && group.phases.length > 1) {
        query = query.in('phase', group.phases)
      } else {
        query = query.eq('phase', phase.phase)
      }
    }

    query = query.order('submitted_at', { ascending: false })

    const { data: submissionsData, error } = await query

    if (error) console.error('Error loading submissions:', error)
    const loaded = error ? null : await toSubmissions((submissionsData ?? []) as RawSubmission[], resolvedGroupsRef.current, guildId)
    if (request !== listRequestRef.current) return

    // A failed read keeps the lists already on screen out of view: they may be
    // another phase's, and their status may have changed.
    if (loaded) setSubmissions(loaded)
    setListsFailed(!loaded)
    setContentLoading(false)
  }, [supabase])

  useEffect(() => {
    // Skip the first run — loadData's parallel batch already fetched the
    // initial submissions list for activePhase='all'. Only refetch when
    // the user actually changes the phase or guild.
    if (!initialLoadRef.current) return
    if (guildId && activePhase !== null && activeGuild?.active_expansion_id) {
      loadSubmissions(guildId, activePhase, activeGuild.active_expansion_id)
    }
  }, [activePhase, guildId, activeGuild?.active_expansion_id, loadSubmissions, reloadKey])

  const retryLists = () => {
    if (teamsFailed) retryTeams()
    if (initialLoadRef.current) {
      setReloadKey(n => n + 1)
    } else {
      setInitialLoading(true)
      setInitialAttempt(n => n + 1)
    }
  }

  // Notes typed but not sent, by list, so closing the dialog or a failed save
  // does not throw them away.
  const noteDraftsRef = useRef<Record<string, string>>({})
  const viewingRef = useRef<string | null>(null)
  useEffect(() => { viewingRef.current = viewingSubmission }, [viewingSubmission])

  const editReviewNotes = (notes: string) => {
    setReviewNotes(notes)
    if (viewingSubmission) noteDraftsRef.current[viewingSubmission] = notes
  }

  const closeSubmission = () => {
    setViewingSubmission(null)
    setReviewNotes('')
  }

  /** Called once the server has the decision: drops the note and closes that list's dialog. */
  const finishReview = (submissionId: string) => {
    delete noteDraftsRef.current[submissionId]
    if (viewingRef.current === submissionId) closeSubmission()
  }

  const handleReview = async (submissionId: string, status: 'approved' | 'rejected') => {
    const trimmedNotes = reviewNotes.trim()
    if (status === 'rejected' && !trimmedNotes) {
      showNotification('error', 'Add a rejection reason so the raider knows what to fix.')
      return
    }
    setReviewing(submissionId)
    setReviewingStatus(status)

    try {
      const response = await fetch('/api/loot-submissions/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: submissionId,
          status,
          review_notes: trimmedNotes || null
        })
      })

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || 'Couldn\'t update submission')
      }

      // Hold the Discord DM until the undo window ends instead of sending
      // it immediately (GH #353 D-08): a misclick followed by Undo should
      // never reach the raider.
      const submission = submissions.find(s => s.id === submissionId)
      const phaseNumber = typeof activePhase === 'object' ? activePhase?.phase : null
      const notificationPayload: ReviewNotificationPayload = {
        submission_id: submissionId,
        status,
        review_notes: trimmedNotes || undefined,
        guild_name: activeGuild?.name,
        character_name: submission?.member?.character_name,
        phase: phaseNumber ?? null,
      }
      pendingNotification.hold(notificationPayload)

      trackClientEvent('submission_reviewed', {
        guild_id: guildId,
        submission_id: submissionId,
        new_status: status,
      })
      trackClientEvent(status === 'approved' ? 'pending_submission_approved' : 'pending_submission_rejected', {
        guild_id: guildId,
        submission_id: submissionId,
      })

      // Show undo toast instead of regular notification
      const characterName = submission?.member?.character_name || 'Unknown'
      if (undoTimer) clearTimeout(undoTimer)
      setUndoAction({ submissionId, characterName, newStatus: status })
      const timer = setTimeout(() => {
        pendingNotification.release()
        setUndoAction(null)
      }, 8000)
      setUndoTimer(timer)

      finishReview(submissionId)
      setReviewing(null)

      // Update sidebar badge count immediately
      notifySubmissionChanged()

      if (guildId && activePhase !== null && activeGuild?.active_expansion_id) {
        await loadSubmissions(guildId, activePhase, activeGuild.active_expansion_id)
      }
    } catch (error: unknown) {
      showNotification('error', (error instanceof Error ? error.message : '') || 'Couldn\'t update submission. Try again.')
      setReviewing(null)
    }
  }

  const handleUndoReview = async () => {
    if (!undoAction || undoing) return
    const { submissionId, characterName } = undoAction
    if (undoTimer) clearTimeout(undoTimer)
    setUndoing(true)
    try {
      const res = await fetch('/api/loot-submissions/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: submissionId,
          status: 'pending',
        }),
      })
      if (!res.ok) {
        let serverText: string | undefined
        try {
          const data = await res.json()
          serverText = data?.error
        } catch {
          // Body wasn't JSON; fall through with no server text.
        }
        throw new Error(serverText || '')
      }
      // The undo succeeded, so the held DM for the original review (which
      // no longer stands) is dropped, not sent.
      pendingNotification.discard(submissionId)
      showNotification('success', `Reverted ${characterName}'s submission`)
      setUndoAction(prev => (prev?.submissionId === submissionId ? null : prev))
      notifySubmissionChanged()
      if (guildId && activePhase !== null && activeGuild?.active_expansion_id) {
        await loadSubmissions(guildId, activePhase, activeGuild.active_expansion_id)
      }
    } catch (error: unknown) {
      // The review still stands, so the raider needs to hear about it now.
      pendingNotification.release({ submissionId })
      setUndoAction(prev => (prev?.submissionId === submissionId ? null : prev))
      showNotification('error', (error instanceof Error && error.message) || "Couldn't undo the review. The list keeps its new status.")
    } finally {
      setUndoing(false)
    }
  }

  const handleRevertChanges = async (submissionId: string) => {
    const trimmedNotes = reviewNotes.trim()
    if (!trimmedNotes) {
      showNotification('error', 'Add a reason so the raider knows why their change was rejected.')
      return
    }
    setRevertingChanges(true)
    try {
      const response = await fetch('/api/loot-submissions/revert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: submissionId, review_notes: trimmedNotes })
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Couldn\'t revert changes')
      }

      if (data.fallback === 'rejected') {
        showNotification('success', 'Submission rejected.')
      } else {
        showNotification('success', 'Changes rejected. List reverted to previously approved state.')
      }

      finishReview(submissionId)

      // Tell the raider their change was rejected (the revert leaves them at
      // 'approved', so without this they'd never know). Fire and forget.
      const reverted = submissions.find(s => s.id === submissionId)
      const phaseNumber = typeof activePhase === 'object' ? activePhase?.phase : null
      fetch('/api/discord/send-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: submissionId,
          status: data.fallback === 'rejected' ? 'rejected' : 'changes_reverted',
          review_notes: trimmedNotes,
          guild_name: activeGuild?.name,
          character_name: reverted?.member?.character_name,
          phase: phaseNumber,
        })
      }).catch(err => console.error('Failed to send Discord notification:', err))

      notifySubmissionChanged()

      if (guildId && activePhase !== null && activeGuild?.active_expansion_id) {
        await loadSubmissions(guildId, activePhase, activeGuild.active_expansion_id)
      }
    } catch (error: unknown) {
      showNotification('error', (error instanceof Error ? error.message : '') || 'Couldn\'t revert changes. Try again.')
    } finally {
      setRevertingChanges(false)
    }
  }

  // One entry per copy (GH #293): see domain/loot/list-diff.ts.
  const computeDiff = (currentItems: SubmissionDetailItem[], snapshotItems: SnapshotItem[]): DiffEntry[] => {
    const current = currentItems
      .filter(item => item.loot_item?.id)
      .map(item => ({ loot_item_id: item.loot_item.id, rank: item.rank, name: item.loot_item?.name || 'Unknown' }))
    const snapshot = snapshotItems.map(item => ({ loot_item_id: item.loot_item_id, rank: item.rank, name: item.item_name }))
    return diffListItems(current, snapshot)
  }

  const viewSubmissionDetails = async (submissionId: string) => {
    // Track this request to prevent race conditions
    currentDetailRequestRef.current = submissionId

    setViewingSubmission(submissionId)
    setReviewNotes(noteDraftsRef.current[submissionId] ?? '')
    setDetailsFailed(false)
    setSubmissionDetails([]) // Clear previous data immediately
    setSubmissionLocks({})
    setSubmissionAwards([])
    setSubmissionDiff([])
    setOpenNote(null)
    setLoadingDetails(true)
    setLoadingDiff(true)

    const viewedCharacterId = submissions.find(s => s.id === submissionId)?.character_id

    // Fetch current items and latest snapshot in parallel
    const [
      { data: itemsData, error: itemsError },
      { data: snapshotData, error: snapshotError },
      { data: locksData, error: locksError },
      { data: awardsData, error: awardsError },
      notes,
    ] = await Promise.all([
      supabase
        .from('loot_submission_items')
        .select(`
          rank,
          slot,
          removed_at,
          loot_item:loot_items(id, name, boss_name, item_slot, wowhead_id, classification, kind, need_key, raid_tier_id, raid_tier:raid_tiers(name, sort_order))
        `)
        .eq('submission_id', submissionId)
        .order('rank', { ascending: false }),
      supabase
        .from('loot_submission_snapshots')
        .select('items')
        .eq('submission_id', submissionId)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle(),
      // Read through the browser session: the SELECT policy limits this to
      // active members of the list's guild.
      supabase
        .from('loot_list_slot_locks')
        .select('rank, slot, loot_item_id, locked_at')
        .eq('submission_id', submissionId)
        .is('released_at', null),
      // Members of the guild may read its loot history. Same match as the
      // Master Sheet: this guild's awards to this raider, by item identity.
      guildId && viewedCharacterId
        ? supabase
            .from('loot_history')
            .select('awarded_date, loot_item:loot_items(id, wowhead_id, kind)')
            .eq('guild_id', guildId)
            .eq('character_id', viewedCharacterId)
        : { data: null, error: null },
      guildId ? fetchRaiderNotes(guildId, submissionId) : null,
    ])

    // Only update state if this is still the current request (prevents race conditions)
    if (currentDetailRequestRef.current === submissionId) {
      if (locksError) {
        console.error('Error fetching slot locks for the review page')
      } else if (locksData) {
        const byKey: Record<string, ListSlotLock> = {}
        for (const lock of locksData as ListSlotLock[]) {
          byKey[positionKey(Number(lock.rank), Number(lock.slot))] = lock
        }
        setSubmissionLocks(byKey)
      }
      if (awardsError) {
        console.error('Error fetching awards for the review page')
      } else if (awardsData) {
        setSubmissionAwards((awardsData as unknown as Array<{ awarded_date: string; loot_item: ListAward['item'] }>)
          .map(award => ({ item: award.loot_item, awardedDate: award.awarded_date })))
      }
      if (itemsData) {
        setSubmissionDetails(itemsData as SubmissionDetailItem[])

        // Compute diff if we have a snapshot
        if (snapshotData?.items) {
          const diff = computeDiff(itemsData as SubmissionDetailItem[], snapshotData.items as SnapshotItem[])
          setSubmissionDiff(diff)
        }
      }
      const note = notes ? notes[submissionId] ?? null : undefined
      setOpenNote(note)
      // The card follows, since a list can also be approved from there.
      if (note !== undefined) {
        setSubmissions(lists => lists.map(list => (list.id === submissionId ? { ...list, raider_note: note } : list)))
      }
      // Without the items, or the approved copy to compare them with, an
      // officer would be judging a list they cannot see.
      setDetailsFailed(Boolean(itemsError || snapshotError))
      setLoadingDetails(false)
      setLoadingDiff(false)
    }
  }

  /** Reads the whole list again: a newer note must not end up beside older items. */
  const retryNotes = (submissionId: string) => {
    void viewSubmissionDetails(submissionId)
    // The cards say their notes are missing too.
    if (submissions.some(list => list.raider_note === undefined)) retryLists()
  }

  const handleDeleteSubmissions = async () => {
    if (!guildId || !deleteTarget || activePhase === null) return

    setDeleting(true)
    try {
      // Build request body based on deletion type
      const requestBody: { guild_id: string; submission_id?: string; target?: string; submission_ids?: string[] } = {
        guild_id: guildId
      }

      if (deleteTarget.type === 'single' && deleteTarget.id) {
        requestBody.submission_id = deleteTarget.id
      } else {
        requestBody.target = deleteTarget.type === 'pending' ? 'pending' : 'all'
        requestBody.submission_ids = deleteTarget.ids || []
      }

      const response = await fetch('/api/loot-submissions/delete', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Couldn\'t delete submissions. Try again.')
      }

      const result = await response.json()
      if (deleteTarget.type === 'single') {
        showNotification('success', 'Submission deleted')
      } else {
        const notice = bulkDeleteNotice(result.count, result.requested)
        showNotification(notice.type, notice.message)
      }

      setShowDeleteConfirm(false)
      setDeleteTarget(null)
    } catch (error: unknown) {
      console.error('Error deleting submissions:', error)
      showNotification('error', (error instanceof Error ? error.message : '') || 'Couldn\'t delete submissions. Try again.')
    } finally {
      setDeleting(false)
      notifySubmissionChanged()
      if (guildId && activePhase !== null && activeGuild?.active_expansion_id) {
        await loadSubmissions(guildId, activePhase, activeGuild.active_expansion_id)
      }
    }
  }

  // GH #293: a list can hold two copies of one item, so remove and restore
  // act on the one copy at the row's rank and slot.
  const handleRemoveItem = (
    submissionId: string,
    lootItemId: string,
    itemName: string,
    position: { rank: number; slot: number },
    locked?: boolean,
  ) => {
    if (!guildId) return

    confirm({
      title: `Remove ${itemName}?`,
      description: 'This removes the item from the approved list without changing the list\'s approval status.'
        + (locked ? ' This item was awarded from this rank, so removing it also releases the rank lock.' : ''),
      confirmLabel: 'Remove item',
      variant: 'warning',
      onConfirm: async () => {
        setRemovingItemId(detailRowKey(lootItemId, position.rank, position.slot))
        try {
          const response = await fetch('/api/loot-submissions/remove-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              guild_id: guildId,
              submission_id: submissionId,
              loot_item_id: lootItemId,
              rank: position.rank,
              slot: position.slot,
            }),
          })

          const data = await response.json()
          if (!response.ok) {
            showNotification('error', data.error || 'Couldn\'t remove item. Try again.')
            return
          }

          showNotification('success', `${itemName} removed from list.`)
          setSubmissionDetails(prev => withoutDetailRow(prev, { lootItemId, ...position }))
          setSubmissionLocks(prev => {
            const next = { ...prev }
            delete next[positionKey(position.rank, position.slot)]
            return next
          })
        } catch {
          showNotification('error', 'Couldn\'t remove item. Check your connection.')
        } finally {
          setRemovingItemId(null)
        }
      },
    })
  }

  const handleRestoreItem = async (
    submissionId: string,
    lootItemId: string,
    itemName: string,
    position: { rank: number; slot: number },
  ) => {
    if (!guildId) return

    setRestoringItemId(detailRowKey(lootItemId, position.rank, position.slot))
    try {
      const response = await fetch('/api/loot-submissions/remove-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: guildId,
          submission_id: submissionId,
          loot_item_id: lootItemId,
          restore: true,
          rank: position.rank,
          slot: position.slot,
        }),
      })

      const data = await response.json()
      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t restore item. Try again.')
        return
      }

      showNotification('success', `${itemName} restored.`)
      // Update local state to reflect restoration
      setSubmissionDetails(prev => restoreDetailRow(prev, { lootItemId, ...position }))
    } catch {
      showNotification('error', 'Couldn\'t restore item. Check your connection.')
    } finally {
      setRestoringItemId(null)
    }
  }

  const filteredSubmissions = submissions.filter(sub => {
    if (filter !== 'all' && sub.status !== filter) return false
    if (teamCharacterIds && !teamCharacterIds.has(sub.character_id)) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      return sub.member?.character_name?.toLowerCase().includes(q)
    }
    return true
  })

  // The rows on screen are not the ones the filters ask for yet.
  const listsUnsettled = contentLoading || listsFailed || teamPending || teamFailed

  // One cell per rank and slot (GH #354): a removed row and a live row can
  // share a position since the partial unique index only guards live rows,
  // and the live one is shown.
  // Item rows stay on that table; need rows become one line per need through
  // toNeedLines() inside buildReviewRows (D-28), so a Discovery list's 15
  // fan-out rows read as five needs and none of them is dropped.
  const reviewRows = useMemo(() => buildReviewRows(submissionDetails), [submissionDetails])
  const reviewDisplayRows = useMemo(() => {
    const itemGroups = groupDetailRowsByRank(reviewRows.itemRows).map((group) => ({
      type: 'items' as const,
      key: `items-${group.rank}`,
      rank: group.rank,
      group,
    }))
    const needGroups = reviewRows.needLines.map((line) => ({
      type: 'need' as const,
      key: `need-${line.rank}-${line.needKey}-${line.removed ? 'removed' : 'live'}`,
      rank: line.rank,
      line,
    }))
    // CR-01: a row the table cannot place still gets a line of its own, so an
    // officer never approves a row they did not see.
    const otherGroups = reviewRows.otherRows.map((row) => ({
      type: 'other' as const,
      key: `other-${detailRowKey(row.loot_item.id, row.rank, row.slot)}-${row.removed_at ?? 'live'}`,
      rank: Number(row.rank),
      row,
    }))
    // Rank descending; at one rank the item cells sort ahead of need lines,
    // and other rows come last.
    return [...itemGroups, ...needGroups, ...otherGroups].sort((a, b) => b.rank - a.rank)
  }, [reviewRows])

  // How many lists the open bulk delete covers; null for a single list.
  const bulkDeleteCount = deleteTarget && deleteTarget.type !== 'single' ? deleteTarget.ids?.length ?? 0 : null

  return (
    <div className="font-poppins">
      {/* Header - Always visible */}
      <div className="p-4 sm:p-6 lg:p-8 pb-1.5 flex items-start justify-between gap-4">
        {serverHeading ?? (
          <div>
            <Heading level={1} emblem="sealed-scrolls">Loot Submissions</Heading>
            <p className="text-muted-foreground mt-1 text-base">Review and manage character loot submissions</p>
          </div>
        )}
        {hasTeams && (
          <TeamSelector
            teams={teams}
            activeTeamId={activeTeamId}
            onTeamChange={setTeam}
            className="w-44 shrink-0"
          />
        )}
      </div>

      {/* Phase Selector - Sticky. Reserve consistent height to prevent CLS. */}
      {initialLoading ? (
        <div className="sticky top-14 sm:top-0 z-20 px-4 sm:px-6 lg:px-8 py-1.5 bg-background min-h-[46px]">
          {/* Same bones as LootSubmissionsPhaseBarSkeleton: size="sm" phase buttons are h-9 */}
          <div className="flex items-center gap-2 overflow-hidden pb-1">
            <Skeleton className="h-9 w-[100px] shrink-0 rounded-pill-sm" />
            <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
            <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
            <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
          </div>
        </div>
      ) : phases.length > 0 && (
        <div className="sticky top-14 sm:top-0 z-20 px-4 sm:px-6 lg:px-8 py-1.5 bg-background min-h-[46px]">
          <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide pb-1">
            <div className="flex gap-2 flex-shrink-0">
              {/* All Phases Button */}
              <Button
                variant={activePhase === 'all' ? 'selected' : 'outline'}
                aria-pressed={activePhase === 'all'}
                size="sm"
                onClick={() => setActivePhase('all')}
                className="rounded-[40px] whitespace-nowrap"
              >
                All phases
              </Button>
              {phases.map((phase) => {
                const group = resolvedGroups.find(g => g.canonicalPhase === phase.phase)
                const phasesInGroup = group ? group.phases : [phase.phase]
                const tiersInGroup = raidTierInfos.filter(t => t.phase !== null && phasesInGroup.includes(t.phase))
                const raidNames = tiersInGroup.map(t => getRaidShorthand(t.name)).join(', ')

                return (
                  <Button
                    key={phase.phase}
                    variant={activePhase !== 'all' && activePhase?.phase === phase.phase ? 'selected' : 'outline'}
                    aria-pressed={activePhase !== 'all' && activePhase?.phase === phase.phase}
                    size="sm"
                    onClick={() => setActivePhase(phase)}
                    className="rounded-[40px] whitespace-nowrap"
                    title={raidNames}
                  >
                    <span className="flex items-center gap-1.5">
                      {tiersInGroup.slice(0, 2).map((tier) => (
                        <img
                          key={tier.name}
                          src={getRaidIcon(tier.name, getGuildGame(activeGuild))}
                          alt=""
                          width={16}
                          height={16}
                          className="w-4 h-4 rounded border border-border/50"
                        />
                      ))}
                      {group ? getPhaseGroupShortLabel(group) : `P${phase.phase}`}
                    </span>
                  </Button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="px-4 sm:px-6 lg:px-8 pt-1.5 pb-6 space-y-6">
      {initialLoading ? (
        <LootSubmissionsBodySkeleton label="Loading submissions" count={5} />
      ) : (
        <>
      {/* Submissions */}
      <div className="space-y-4">
          {/* Filters and Delete Actions */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                <Button
                  key={status}
                  variant={filter === status ? 'selected' : 'outline'}
                  aria-pressed={filter === status}
                  size="sm"
                  onClick={() => setFilter(status)}
                  className="rounded-[40px] whitespace-nowrap flex-shrink-0"
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </Button>
              ))}
              </div>
              <div className="relative w-full sm:w-52">
                <HugeiconsIcon icon={Search01Icon} size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search raiders..."
                  variant="pill"
                  className={`pl-9 w-full ${searchQuery ? 'pr-8' : ''}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <Button
                variant="destructive-outline"
                size="sm"
                disabled={listsUnsettled || bulkDeleteIds(filteredSubmissions, 'pending').length === 0}
                onClick={() => {
                  setDeleteTarget({ type: 'pending', ids: bulkDeleteIds(filteredSubmissions, 'pending') })
                  setShowDeleteConfirm(true)
                }}
              >
                Delete pending
              </Button>
              <Button
                variant="destructive-outline"
                size="sm"
                disabled={listsUnsettled || bulkDeleteIds(filteredSubmissions, 'all').length === 0}
                onClick={() => {
                  setDeleteTarget({ type: 'all', ids: bulkDeleteIds(filteredSubmissions, 'all') })
                  setShowDeleteConfirm(true)
                }}
              >
                Delete all
              </Button>
            </div>
          </div>

          {/* Submissions List */}
          <div className="space-y-3">
            {listsFailed || teamFailed ? (
              <ErrorState message={REVIEW_COPY.listsError} onRetry={retryLists} variant="card" />
            ) : contentLoading || teamPending ? (
              <LoadingRegion label="Loading submissions">
                <SubmissionsListSkeleton count={4} />
              </LoadingRegion>
            ) : filteredSubmissions.length === 0 && (submissions.length > 0 || activePhase !== 'all') ? (
              <EmptyState
                icon={ScrollIcon}
                title={REVIEW_COPY.noMatchTitle}
                description={REVIEW_COPY.noMatchDescription}
                action={{
                  label: REVIEW_COPY.clearFilters,
                  onClick: () => {
                    setFilter('all')
                    setSearchQuery('')
                    setActivePhase('all')
                    if (activeTeamId) setTeam(null)
                  },
                }}
                variant="card"
              />
            ) : filteredSubmissions.length === 0 ? (
              <EmptyState
                art="asleep"
                title="No submissions yet"
                description="Loot Lists will show up here once your raiders submit them."
                variant="card"
              />
            ) : (
              filteredSubmissions.map((submission) => (
                <Card
                  key={submission.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-muted transition-colors cursor-pointer"
                  onClick={() => viewSubmissionDetails(submission.id)}
                >
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <h3
                      className="text-16 font-semibold"
                      style={{ color: classTextColor(submission.member?.class?.color_hex) }}
                    >
                      {submission.member?.character_name || 'Unknown'}
                    </h3>
                    {submission.tier_name && (
                      <span className="text-muted-foreground text-13">
                        {submission.tier_name}
                      </span>
                    )}
                    <StatusBadge status={submission.status as SubmissionStatus} />
                    {submission.resubmission_count > 0 && submission.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-11 font-semibold bg-warning/15 text-warning border border-warning/30">
                        <HugeiconsIcon icon={AlertCircleIcon} size={11} />
                        Resubmitted {submission.resubmission_count}x
                      </span>
                    )}
                    {/* A list can be approved from its card, so the card says when a note is waiting or unread. */}
                    {submission.status === 'pending' && submission.raider_note !== null && (
                      <Badge variant="outline">
                        {submission.raider_note === undefined ? REVIEW_COPY.noteBadgeError : REVIEW_COPY.noteBadge}
                      </Badge>
                    )}
                    <span className="text-muted-foreground text-13">
                      {submission.item_count !== null && `${submission.item_count} ${submission.item_count === 1 ? 'item' : 'items'} • `}Submitted {submission.submitted_at ? new Date(submission.submitted_at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' }) : 'N/A'}
                    </span>
                  </div>
                  <div className="flex gap-2 flex-shrink-0 flex-wrap sm:flex-nowrap">
                    {submission.status === 'pending' && (
                      <>
                        <Button
                          variant="success"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleReview(submission.id, 'approved')
                          }}
                          disabled={reviewing === submission.id}
                          loading={reviewing === submission.id}
                        >
                          {submission.resubmission_count > 0 ? 'Approve changes' : 'Approve'}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            // Rejecting requires a reason (GH #123), so open the
                            // review modal where the officer enters it rather
                            // than rejecting inline with no explanation.
                            viewSubmissionDetails(submission.id)
                          }}
                          disabled={reviewing === submission.id || revertingChanges}
                        >
                          {submission.resubmission_count > 0 ? 'Reject changes' : 'Reject'}
                        </Button>
                      </>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        viewSubmissionDetails(submission.id)
                      }}
                    >
                      View
                    </Button>
                    <Button
                      variant="destructive-outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteTarget({ type: 'single', id: submission.id })
                        setShowDeleteConfirm(true)
                      }}
                      title="Delete this submission"
                    >
                      <HugeiconsIcon icon={Delete01Icon} size={16} />
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>

      {/* Submission Details Modal: fills the screen below 640px */}
      {!!viewingSubmission && (() => {
        const viewedSubmission = submissions.find(s => s.id === viewingSubmission)
        const canRemove = viewedSubmission?.status === 'approved'
        const isPending = viewedSubmission?.status === 'pending'
        // A Discovery list has five needs, so the two-column and length notes do not apply.
        const isNeedList = reviewRows.needLines.length > 0 && reviewRows.itemRows.length === 0
        const reviewBusy = reviewing === viewingSubmission || revertingChanges || loadingDetails || detailsFailed

        const getRankGradient = (r: number) => {
          if (r >= 48) return 'from-red-900 to-red-700'
          if (r >= 45) return 'from-orange-900 to-orange-700'
          if (r >= 42) return 'from-yellow-900 to-yellow-700'
          if (r >= 39) return 'from-amber-900 to-amber-700'
          if (r >= 25) return 'from-green-900 to-green-700'
          return 'from-blue-900 to-blue-700'
        }
        const getRankBg = (r: number) => {
          if (r >= 48) return 'bg-red-800'
          if (r >= 45) return 'bg-orange-800'
          if (r >= 42) return 'bg-yellow-800'
          if (r >= 39) return 'bg-amber-800'
          if (r >= 25) return 'bg-green-800'
          return 'bg-blue-800'
        }

        // A row is locked while it still holds the item the lock was made for.
        const lockFor = (item: SubmissionDetailItem) => {
          if (item.removed_at) return undefined
          const lock = submissionLocks[positionKey(item.rank, item.slot)]
          return lock && lock.loot_item_id === item.loot_item?.id ? lock : undefined
        }

        const wonRows = pickWonRows(
          submissionDetails
            .filter(item => !item.removed_at)
            .map(item => ({ rank: Number(item.rank), slot: Number(item.slot), item: item.loot_item })),
          submissionAwards,
        )
        const wonDateOf = (item: SubmissionDetailItem) =>
          item.removed_at ? undefined : wonRows[positionKey(Number(item.rank), Number(item.slot))]

        const renderItemCell = (item: SubmissionDetailItem | undefined) => {
          if (!item) return <span className="text-muted-foreground text-sm">-</span>
          const isRemoved = !!item.removed_at
          const lock = lockFor(item)
          const wonDate = wonDateOf(item)
          return (
            <div className={`flex items-center gap-2 group ${isRemoved ? 'opacity-50' : ''}`}>
              <ItemLink
                name={item.loot_item?.name || 'Unknown'}
                wowheadId={item.loot_item?.wowhead_id}
                className={`font-medium text-sm ${isRemoved ? 'line-through' : ''}`}
              />
              {item.loot_item?.classification && (
                <ClassificationBadge classification={item.loot_item.classification as 'Reserved' | 'Limited' | 'Unlimited'} />
              )}
              {wonDate && <WonMark awardedDate={wonDate} />}
              {lock && (
                <span
                  role="img"
                  aria-label={LOCKED_RANK_LABEL}
                  title={lockedRankTitle(lock.locked_at)}
                  className="text-muted-foreground shrink-0"
                >
                  <HugeiconsIcon icon={LockIcon} size={12} />
                </span>
              )}
              {isRemoved && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRestoreItem(viewingSubmission!, item.loot_item.id, item.loot_item.name, { rank: item.rank, slot: item.slot })
                  }}
                  disabled={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot)}
                  aria-busy={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) || undefined}
                  className="relative text-11 font-medium px-1.5 py-0.5 rounded bg-success/20 text-success flex-shrink-0 hover:bg-foreground/10 hover:text-foreground transition-colors"
                  title="Restore item"
                >
                  <span className={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) ? 'opacity-0' : undefined}>Undo</span>
                  {restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) && (
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center"><Spinner size="xs" /></span>
                  )}
                </button>
              )}
              {canRemove && !isRemoved && item.loot_item?.id && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRemoveItem(viewingSubmission!, item.loot_item.id, item.loot_item.name, { rank: item.rank, slot: item.slot }, !!lock)
                  }}
                  disabled={removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot)}
                  aria-busy={removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) || undefined}
                  className="opacity-0 aria-busy:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 ml-auto p-1 text-muted-foreground hover:text-destructive transition-opacity shrink-0"
                  title="Remove from list"
                  aria-label={`Remove ${item.loot_item.name} from list`}
                >
                  {removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) ? <Spinner size="sm" /> : <HugeiconsIcon icon={Cancel01Icon} size={14} />}
                </button>
              )}
            </div>
          )
        }

        // A need line stands for one row per tier. It is read-only here: a
        // removal acts on one (rank, slot) row, and removing a single tier's
        // row would leave the fan-out uneven.
        const renderNeedCell = (line: ReviewNeedLine<SubmissionDetailItem>) => {
          const lock = line.removed ? undefined : line.rows.map(lockFor).find((candidate) => candidate !== undefined)
          return (
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 ${line.removed ? 'opacity-50' : ''}`}>
              <ItemLink
                name={line.name}
                wowheadId={null}
                className={`font-medium text-sm ${line.removed ? 'line-through' : ''}`}
              />
              {line.suffix && <span className="text-xs text-muted-foreground">{line.suffix}</span>}
              {lock && (
                <span
                  role="img"
                  aria-label={LOCKED_RANK_LABEL}
                  title={lockedRankTitle(lock.locked_at)}
                  className="text-muted-foreground shrink-0"
                >
                  <HugeiconsIcon icon={LockIcon} size={12} />
                </span>
              )}
            </div>
          )
        }

        const renderMobileItem = (item: SubmissionDetailItem | undefined, slotLabel: string) => {
          if (!item) return null
          const isRemoved = !!item.removed_at
          const lock = lockFor(item)
          const wonDate = wonDateOf(item)
          return (
            <div className="px-3 py-2 border-t border-border/50">
              <p className="text-11 text-muted-foreground font-medium mb-1">{slotLabel}</p>
              <div className={`flex items-center gap-2 group ${isRemoved ? 'opacity-50' : ''}`}>
                <ItemLink
                  name={item.loot_item?.name || 'Unknown'}
                  wowheadId={item.loot_item?.wowhead_id}
                  className={`font-medium text-sm ${isRemoved ? 'line-through' : ''}`}
                />
                {item.loot_item?.classification && (
                  <ClassificationBadge classification={item.loot_item.classification as 'Reserved' | 'Limited' | 'Unlimited'} />
                )}
                {wonDate && <WonMark awardedDate={wonDate} />}
                {lock && (
                  <span
                    role="img"
                    aria-label={LOCKED_RANK_LABEL}
                    title={lockedRankTitle(lock.locked_at)}
                    className="text-muted-foreground shrink-0"
                  >
                    <HugeiconsIcon icon={LockIcon} size={12} />
                  </span>
                )}
                {isRemoved && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleRestoreItem(viewingSubmission!, item.loot_item.id, item.loot_item.name, { rank: item.rank, slot: item.slot })
                    }}
                    disabled={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot)}
                    aria-busy={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) || undefined}
                    className="relative text-11 font-medium px-1.5 py-0.5 rounded bg-success/20 text-success flex-shrink-0 hover:bg-foreground/10 hover:text-foreground transition-colors"
                    title="Restore item"
                  >
                    <span className={restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) ? 'opacity-0' : undefined}>Undo</span>
                    {restoringItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) && (
                      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center"><Spinner size="xs" /></span>
                    )}
                  </button>
                )}
                {canRemove && !isRemoved && item.loot_item?.id && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleRemoveItem(viewingSubmission!, item.loot_item.id, item.loot_item.name, { rank: item.rank, slot: item.slot }, !!lock)
                    }}
                    disabled={removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot)}
                    aria-busy={removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) || undefined}
                    className="ml-auto p-1 text-muted-foreground hover:text-destructive shrink-0"
                    title="Remove from list"
                  >
                    {removingItemId === detailRowKey(item.loot_item.id, item.rank, item.slot) ? <Spinner size="sm" /> : <HugeiconsIcon icon={Cancel01Icon} size={14} />}
                  </button>
                )}
              </div>
            </div>
          )
        }

        const headerContent = (
          <div className="flex flex-col gap-1">
            <ModalTitle>
              <span className="sr-only">Loot List review for</span>{' '}
              <span style={{ color: classTextColor(viewedSubmission?.member?.class?.color_hex) }}>
                {viewedSubmission?.member?.character_name || 'Unknown Character'}
              </span>{' '}
              {viewedSubmission?.member?.class?.name && (
                <span className="text-muted-foreground font-normal text-base ml-1">
                  {viewedSubmission.member.class.name}
                </span>
              )}
            </ModalTitle>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {viewedSubmission?.tier_name && <span>{viewedSubmission.tier_name}</span>}
              {viewedSubmission?.tier_name && viewedSubmission?.submitted_at && <span>•</span>}
              {viewedSubmission?.submitted_at && (
                <span>Submitted {new Date(viewedSubmission.submitted_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              )}
              {viewedSubmission?.status && (
                <>
                  <span>•</span>
                  <StatusBadge status={viewedSubmission.status as SubmissionStatus} />
                </>
              )}
            </div>
          </div>
        )

        const bodyContent = (
          <>
            {loadingDetails ? (
              <ReviewDetailsSkeleton />
            ) : detailsFailed ? (
              <ErrorState message={REVIEW_COPY.detailsError} onRetry={() => viewSubmissionDetails(viewingSubmission!)} size="compact" />
            ) : submissionDetails.length === 0 ? (
              <EmptyState
                icon={ScrollIcon}
                title="No ranked items"
                description="This submission has no ranked items."
                size="compact"
              />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden sm:block overflow-y-auto max-h-[60vh]">
                  <table className="w-full">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-background-subtle border-b border-border">
                        <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground w-12 bg-background-subtle">Rank</th>
                        {isNeedList ? (
                          <th colSpan={2} className="px-3 py-2 text-left text-xs font-medium text-muted-foreground bg-background-subtle">Need</th>
                        ) : (
                          <>
                            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground bg-background-subtle">Item #1</th>
                            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground bg-background-subtle">Item #2</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {reviewDisplayRows.map((entry) => (
                        <tr key={entry.key} className="border-b border-border">
                          <td className={`px-3 py-2 font-semibold text-sm text-foreground bg-gradient-to-r ${getRankGradient(entry.rank)}`}>
                            {entry.rank}
                          </td>
                          {entry.type === 'items' ? (
                            <>
                              <td className="px-3 py-2">{renderItemCell(entry.group.slot1)}</td>
                              <td className="px-3 py-2">{renderItemCell(entry.group.slot2)}</td>
                            </>
                          ) : entry.type === 'need' ? (
                            <td colSpan={2} className="px-3 py-2">{renderNeedCell(entry.line)}</td>
                          ) : (
                            <td colSpan={2} className="px-3 py-2">
                              <p className="text-11 text-muted-foreground font-medium mb-1">{OTHER_ROW_LABEL}</p>
                              {renderItemCell(entry.row)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card list */}
                <div className="sm:hidden space-y-2 p-2">
                  {reviewDisplayRows.map((entry) => (
                    <Card key={entry.key} className="overflow-hidden">
                      <div className="px-3 py-2 flex items-center gap-2">
                        <span className={`inline-flex items-center justify-center w-8 h-6 rounded text-12 font-bold text-white ${getRankBg(entry.rank)}`}>
                          {entry.rank}
                        </span>
                        <span className="text-13 text-muted-foreground">Rank {entry.rank}</span>
                      </div>
                      {entry.type === 'items' ? (
                        <>
                          {renderMobileItem(entry.group.slot1, 'Item #1')}
                          {renderMobileItem(entry.group.slot2, 'Item #2')}
                        </>
                      ) : entry.type === 'other' ? (
                        renderMobileItem(entry.row, OTHER_ROW_LABEL)
                      ) : (
                        <div className="px-3 py-2 border-t border-border/50">
                          <p className="text-11 text-muted-foreground font-medium mb-1">Need</p>
                          {renderNeedCell(entry.line)}
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
              </>
            )}
          </>
        )

        const raiderNote = !viewedSubmission || loadingDetails ? null : openNote === undefined ? (
          <div className="border-b border-border">
            <ErrorState message={REVIEW_COPY.noteError} onRetry={() => retryNotes(viewedSubmission.id)} size="compact" />
          </div>
        ) : openNote ? (
          <section aria-labelledby="raider-note-heading" className="border-b border-border px-4 py-3">
            <h3 id="raider-note-heading" className="text-13 font-semibold text-foreground mb-1">
              {REVIEW_COPY.noteFrom(viewedSubmission.member.character_name)}
            </h3>
            <p className="whitespace-pre-wrap break-words text-13 text-foreground">{openNote}</p>
          </section>
        ) : null

        const diffContent = (() => {
          if (!viewedSubmission || viewedSubmission.resubmission_count === 0) return null
          return (
            <div className="border-t border-border px-4 py-3">
              <h4 className="text-13 font-semibold text-foreground mb-2">
                Changes from previous submission
              </h4>
              {loadingDiff ? (
                <LoadingRegion label="Loading changes" className="space-y-1">
                  {['w-56', 'w-48', 'w-52'].map((width) => (
                    <SkeletonText key={width} className={`text-13 ${width}`} />
                  ))}
                </LoadingRegion>
              ) : submissionDiff.length === 0 ? (
                <p className="text-13 text-muted-foreground">No changes detected</p>
              ) : (
                <div className="space-y-1">
                  {submissionDiff.map((entry, i) => (
                    <div key={i} className="text-13 flex items-center gap-1.5">
                      {entry.type === 'added' && (
                        <>
                          <span className="text-success font-medium">+</span>
                          <span className="text-foreground">{entry.item_name}</span>
                          <span className="text-muted-foreground">(rank {entry.rank})</span>
                        </>
                      )}
                      {entry.type === 'removed' && (
                        <>
                          <span className="text-destructive font-medium">-</span>
                          <span className="text-foreground">{entry.item_name}</span>
                          <span className="text-muted-foreground">(was rank {entry.old_rank})</span>
                        </>
                      )}
                      {entry.type === 'moved' && (
                        <>
                          <span className="text-accent font-medium">~</span>
                          <span className="text-foreground">{entry.item_name}</span>
                          <span className="text-muted-foreground">rank {entry.old_rank} → {entry.new_rank}</span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })()

        const reviewFooter = isPending ? (
          <div className="space-y-4">
            <div className="w-full">
              <Label htmlFor="review-notes" className="text-sm font-medium mb-2 block">
                Review notes <span className="text-muted-foreground font-normal">(required to reject)</span>
              </Label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {NOTE_SUGGESTIONS.filter(s => !(isNeedList && s.itemListsOnly)).map(({ text: suggestion }) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="px-2.5 py-1 text-11 rounded-full border border-border bg-background-subtle text-foreground-secondary hover:bg-muted hover:text-foreground transition-colors text-left"
                    onClick={() => editReviewNotes(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <Textarea
                id="review-notes"
                value={reviewNotes}
                onChange={(e) => editReviewNotes(e.target.value)}
                placeholder="Add notes for the raider about this submission..."
                className="w-full min-h-[80px]"
              />
            </div>
            <div className="flex justify-end gap-3">
              <Button
                variant="destructive"
                onClick={() => viewedSubmission?.resubmission_count > 0
                  ? handleRevertChanges(viewingSubmission!)
                  : handleReview(viewingSubmission!, 'rejected')}
                disabled={reviewBusy || !reviewNotes.trim()}
                loading={revertingChanges || (reviewing === viewingSubmission && reviewingStatus === 'rejected')}
                title={!reviewNotes.trim() ? 'Add a reason before rejecting' : undefined}
              >
                {viewedSubmission?.resubmission_count > 0 ? 'Reject changes' : 'Reject'}
              </Button>
              <Button
                variant="success"
                onClick={() => handleReview(viewingSubmission!, 'approved')}
                disabled={reviewBusy}
                loading={reviewing === viewingSubmission && reviewingStatus === 'approved'}
              >
                {viewedSubmission?.resubmission_count > 0 ? 'Approve changes' : 'Approve'}
              </Button>
            </div>
          </div>
        ) : null

        return (
          <Modal open={true} onClose={closeSubmission} size="xl" zIndex={60} placement="page">
            <ModalHeader onClose={closeSubmission}>
              {headerContent}
            </ModalHeader>
            <ModalBody className="p-0">
              {raiderNote}
              {bodyContent}
              {diffContent}
            </ModalBody>
            {reviewFooter && (
              <ModalFooter className="flex-col items-stretch gap-4">
                {reviewFooter}
              </ModalFooter>
            )}
          </Modal>
        )
      })()}

      {/* Delete Confirmation Modal */}
      <Modal
        open={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false)
          setDeleteTarget(null)
        }}
        size="sm"
        zIndex={60}
      >
        <ModalHeader>
          <ModalTitle>
            {deleteTarget?.type === 'single' ? 'Delete submission?' :
             deleteTarget?.type === 'pending' ? 'Delete pending lists?' :
             'Delete all lists?'}
          </ModalTitle>
        </ModalHeader>
        <ModalBody>
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-12 h-12 bg-destructive/20 rounded-full flex items-center justify-center">
              <HugeiconsIcon icon={AlertCircleIcon} size={24} className="text-destructive" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-muted-foreground mb-4">
                {deleteTarget?.type === 'single'
                  ? 'This will permanently delete this loot submission. The user will need to recreate their list.'
                  : deleteTarget?.type === 'pending'
                  ? `This will permanently delete the ${deleteTarget.ids?.length ?? 0} pending ${deleteTarget.ids?.length === 1 ? 'list' : 'lists'} shown. Raiders will need to recreate their lists.`
                  : `This will permanently delete the ${deleteTarget?.ids?.length ?? 0} ${deleteTarget?.ids?.length === 1 ? 'list' : 'lists'} shown, including approved and rejected lists. This action cannot be undone.`}
              </p>
              <Alert variant="destructive">
                <AlertDescription className="font-medium">
                  This is a permanent action.
                </AlertDescription>
              </Alert>
            </div>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button
            variant="outline"
            onClick={() => {
              setShowDeleteConfirm(false)
              setDeleteTarget(null)
            }}
            disabled={deleting}
          >
            {bulkDeleteCount === null ? 'Keep submission' : `Keep ${bulkDeleteCount === 1 ? 'list' : 'lists'}`}
          </Button>
          <Button
            variant="destructive"
            onClick={handleDeleteSubmissions}
            disabled={deleting}
            loading={deleting}
          >
            {bulkDeleteCount === null ? 'Delete submission' : `Delete ${bulkDeleteCount} ${bulkDeleteCount === 1 ? 'list' : 'lists'}`}
          </Button>
        </ModalFooter>
      </Modal>
        </>
      )}
      {ConfirmDialog}

      {/* Undo toast */}
      {undoAction && (
        <Card role="status" className="fixed bottom-6 right-6 z-50 shadow-lg px-4 py-3 flex items-center gap-3 animate-in slide-in-from-bottom-4 duration-200">
          <span className="text-13 text-foreground">
            {undoAction.newStatus === 'approved' ? 'Approved' : 'Rejected'} {undoAction.characterName}&apos;s submission
          </span>
          <button
            onClick={handleUndoReview}
            disabled={undoing}
            aria-busy={undoing || undefined}
            className="relative text-13 font-medium text-accent hover:text-accent/80 transition-colors disabled:opacity-50 aria-busy:disabled:opacity-100 disabled:pointer-events-none"
          >
            <span className={undoing ? 'opacity-0' : undefined}>Undo</span>
            {undoing && (
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center"><Spinner size="sm" /></span>
            )}
          </button>
          <button
            onClick={() => {
              if (undoTimer) clearTimeout(undoTimer)
              pendingNotification.release()
              setUndoAction(null)
            }}
            aria-label="Dismiss"
            className="text-muted-foreground hover:text-foreground transition-colors ml-1"
          >
            <span className="text-16">&times;</span>
          </button>
        </Card>
      )}
      </div>
    </div>
  )
}
