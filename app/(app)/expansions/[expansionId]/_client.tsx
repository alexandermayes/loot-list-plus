'use client'

import { createClient } from '@/utils/supabase/client'
import { useState, useEffect, useRef, use } from 'react'
import { useRouter } from 'next/navigation'
import { useSWRConfig } from 'swr'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import Image from 'next/image'
import { Heading } from '@/components/ui/typography'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { getExpansionVisuals, getExpansionDisplayName } from '@/utils/expansionVisuals'
import { getRaidIcon, getRaidShorthand } from '@/utils/raidIcons'
import { resolvePhaseGroups, isMergedGroup, type PhaseGroup } from '@/domain/expansion/phase-groups'
import { getGuildGame, FOREVER_EXPANSION_NAME, type GameVersion } from '@/domain/expansion/game'
import { isListMode, tiersSwitchingToItems, type ListMode } from '@/domain/loot/list-mode'
import { phasesSharingList, resolveRankingsHold, toInstant, type RankingsHold } from '@/domain/loot/rankings-hold'
import { formatMoment } from '@/utils/date'
import { Button } from '@/components/ui/button'
import { DateTimePicker } from '@/components/ui/date-time-picker'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useConfirm } from '@/components/ui/confirm-modal'
import { ExpansionPageSkeleton } from '@/components/ui/skeletons'
import { Spinner } from '@/components/ui/loading-spinner'
import { trackClientEvent } from '@/utils/analytics/client'
import { Card } from '@/components/ui/card'

interface RaidTier {
  id: string
  name: string
  phase: number | null
  is_guild_active: boolean
  master_sheet_visible: boolean
  list_mode: ListMode
}

interface Expansion {
  expansion_id: string
  expansion_name: string
  raid_start_date: string | null
  is_current: boolean
}

// Only passed for tiers of the Forever expansion (D-15); every other expansion
// renders the row exactly as before.
interface ListModeSurface {
  canManage: boolean
  /** The route's refusal for this tier, shown verbatim under the row */
  reason: string | undefined
  onChange: (nextMode: ListMode) => void
  onDismissReason: () => void
}

interface CompactRaidToggleProps {
  tier: RaidTier
  game: GameVersion
  updating: string | null
  listMode?: ListModeSurface
  onToggleActive: (tierId: string, currentValue: boolean) => void
  onToggleRankings: (tierId: string, currentValue: boolean) => void
}

// Copy signed off 2026-11-11 (04-19).
const LIST_MODE_FALLBACK_REASON = "Couldn't change the list mode. Try again."

const formatList = (names: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names)

const LIST_MODE_OPTIONS: { value: ListMode; label: string }[] = [
  { value: 'known', label: 'Ranked items' },
  { value: 'discovery', label: 'Gear needs' },
]

export function CompactRaidToggle({
  tier,
  game,
  updating,
  listMode,
  onToggleActive,
  onToggleRankings,
}: CompactRaidToggleProps) {
  const isUpdating = updating === tier.id
  const showListModeControl = listMode?.canManage === true
  const showDiscoveryBadge = listMode !== undefined && !listMode.canManage && tier.list_mode === 'discovery'
  // The row wraps (name, then the controls) only when it carries the extra
  // control, so rows on other expansions keep their single-line layout. It wraps
  // by its own width, not by breakpoints: phase cards stay narrow on wide screens.
  const wraps = showListModeControl || showDiscoveryBadge

  return (
    <div
      className={`p-2.5 rounded-lg transition-colors ${
        tier.is_guild_active
          ? 'bg-background-subtle'
          : 'bg-background-subtle/50 opacity-60'
      }`}
    >
      <div className={wraps ? 'flex flex-wrap items-center gap-2' : 'flex items-center gap-3'}>
        {/* Icon + Name */}
        <div className={`flex items-center gap-2 min-w-0 ${wraps ? 'grow basis-32' : 'flex-1'}`}>
          <img
            src={getRaidIcon(tier.name, game)}
            alt={tier.name}
            className="w-6 h-6 rounded border border-border/50 flex-shrink-0"
          />
          <span className="font-medium text-13 text-foreground truncate">
            {getRaidShorthand(tier.name)}
          </span>
        </div>

        {/* Toggles */}
        <div className={wraps ? 'flex flex-wrap items-center gap-2' : 'flex items-center gap-3 flex-shrink-0'}>
          {showListModeControl && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-11 text-muted-foreground">List mode</span>
              <div role="group" aria-label={`List mode for ${tier.name}`} className="whitespace-nowrap">
                <SegmentedControl
                  size="sm"
                  options={LIST_MODE_OPTIONS}
                  value={tier.list_mode}
                  onChange={listMode.onChange}
                  disabled={isUpdating}
                />
              </div>
            </div>
          )}
          {showDiscoveryBadge && <Badge variant="outline">Gear needs</Badge>}

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer" title="Include in loot lists">
              <span className="text-11 text-muted-foreground">Loot</span>
              <Switch
                checked={tier.is_guild_active}
                onCheckedChange={() => onToggleActive(tier.id, tier.is_guild_active)}
                disabled={isUpdating}
                className="data-[state=checked]:bg-accent scale-90"
              />
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer" title="Show rankings to players">
              <span className="text-11 text-muted-foreground">Ranks</span>
              <Switch
                checked={tier.master_sheet_visible && tier.is_guild_active}
                onCheckedChange={() => onToggleRankings(tier.id, tier.master_sheet_visible)}
                disabled={isUpdating || !tier.is_guild_active}
                className="data-[state=checked]:bg-green-600 scale-90"
              />
            </label>
          </div>
        </div>
      </div>

      {listMode?.reason && (
        // A tap dismisses it; the next successful change clears it as well.
        <div
          role="alert"
          onClick={listMode.onDismissReason}
          className="mt-2 cursor-pointer rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-12 text-foreground break-words"
        >
          {listMode.reason}
        </div>
      )}
    </div>
  )
}

/** What raiders can see right now while the option is on, and what changes that. */
function rankingsHoldStatus(phase: number, hold: RankingsHold): string {
  if (!hold.held) return 'The deadline has passed, so raiders can see raids with Ranks on.'
  if (!hold.deadline) return "Raiders can't see these rankings. Set a submission deadline to open them."
  const shared = hold.deadlinePhase !== phase
    ? ` That's the Phase ${hold.deadlinePhase} deadline, because the phases share one list.`
    : ''
  return `Raiders can't see these rankings until ${formatMoment(hold.deadline)}. Raids with Ranks on open then.${shared}`
}

interface PhaseCardProps {
  phase: number
  tiers: RaidTier[]
  game: GameVersion
  deadline: string | null
  deadlineInput: string
  isCurrentPhase: boolean
  isUnlocked: boolean
  updating: string | null
  /** The phase's "hide rankings until the deadline" state; null when it's off */
  rankingsHold: RankingsHold | null
  listMode?: {
    canManage: boolean
    reasons: Record<string, string>
    mixed: boolean
    onChange: (tierId: string, nextMode: ListMode) => void
    onDismissReason: (tierId: string) => void
  }
  onDeadlineInputChange: (value: string) => void
  onUpdateDeadline: (value: string) => void
  onLeaveDeadline: () => void
  onToggleRankingsHold: (enabled: boolean) => void
  onToggleRaidActive: (tierId: string, currentValue: boolean) => void
  onToggleRaidRankings: (tierId: string, currentValue: boolean) => void
}

function PhaseCard({
  phase,
  tiers,
  game,
  deadline,
  deadlineInput,
  isCurrentPhase,
  isUnlocked,
  updating,
  rankingsHold,
  listMode,
  onDeadlineInputChange,
  onUpdateDeadline,
  onLeaveDeadline,
  onToggleRankingsHold,
  onToggleRaidActive,
  onToggleRaidRankings,
}: PhaseCardProps) {
  const isUpdatingDeadline = updating === `phase-${phase}`

  return (
    <div
      className={`bg-background-elevated border rounded-xl overflow-hidden transition-colors flex flex-col ${
        isUnlocked ? 'border-border' : 'border-border/50 opacity-70'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border">
        <h3 className="text-15 font-semibold text-foreground">
          Phase {phase}
        </h3>
        {isCurrentPhase ? (
          <span className="px-2 py-0.5 text-11 font-semibold rounded-full bg-accent/20 text-accent border border-accent/40">
            CURRENT
          </span>
        ) : isUnlocked ? (
          <span className="px-2 py-0.5 text-11 font-semibold rounded-full bg-success/20 text-success border border-success/40">
            UNLOCKED
          </span>
        ) : (
          <span className="px-2 py-0.5 text-11 font-semibold rounded-full bg-muted text-muted-foreground border border-border">
            LOCKED
          </span>
        )}
      </div>

      {/* Content - only show details for unlocked phases */}
      {isUnlocked ? (
        <div className="p-3 space-y-3 flex-1">
          {/* Deadline */}
          <div>
            <label className="block text-11 font-medium text-muted-foreground mb-1.5">
              Submission deadline
            </label>
            <DateTimePicker
              value={deadlineInput}
              onChange={(e) => {
                onDeadlineInputChange(e.target.value)
                onUpdateDeadline(e.target.value)
              }}
              onBlur={onLeaveDeadline}
              variant="rounded"
              size="sm"
              className="w-full"
            />
            <label className="mt-3 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-13 text-foreground">Hide rankings until the deadline</span>
              <Switch
                size="sm"
                checked={rankingsHold !== null}
                onCheckedChange={onToggleRankingsHold}
                disabled={isUpdatingDeadline}
                aria-describedby={rankingsHold ? `rankings-hold-${phase}` : undefined}
              />
            </label>
            {rankingsHold && (
              <p id={`rankings-hold-${phase}`} className="mt-1.5 text-12 text-muted-foreground">
                {rankingsHoldStatus(phase, rankingsHold)}
              </p>
            )}
          </div>

          {/* Raids */}
          <div className="space-y-1.5">
            {tiers.map((tier) => (
              <CompactRaidToggle
                key={tier.id}
                tier={tier}
                game={game}
                updating={updating}
                listMode={listMode && {
                  canManage: listMode.canManage,
                  reason: listMode.reasons[tier.id],
                  onChange: (nextMode) => listMode.onChange(tier.id, nextMode),
                  onDismissReason: () => listMode.onDismissReason(tier.id),
                }}
                onToggleActive={onToggleRaidActive}
                onToggleRankings={onToggleRaidRankings}
              />
            ))}
            {listMode?.mixed && (
              <p className="text-12 text-muted-foreground">
                Raids in this phase use different list modes. Raiders see the item list until every raid matches.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 text-muted-foreground text-12 flex-1">
          Set current phase to {phase} or higher to configure.
        </div>
      )}
    </div>
  )
}

export default function ExpansionDetailPage({ params }: { params: Promise<{ expansionId: string }> }) {
  const { expansionId } = use(params)
  const [expansion, setExpansion] = useState<Expansion | null>(null)
  const [raidTiers, setRaidTiers] = useState<RaidTier[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState<string | null>(null)
  // The merge group whose unmerge is saving, so only its button spins
  const [unmergingGroup, setUnmergingGroup] = useState<number | null>(null)
  const [phaseDeadlines, setPhaseDeadlines] = useState<Record<number, string | null>>({})
  const [phaseDeadlineInputs, setPhaseDeadlineInputs] = useState<Record<number, string>>({})
  const [deadlineHiddenPhases, setDeadlineHiddenPhases] = useState<number[]>([])
  // The deadline being typed, until it is saved
  const unsavedDeadline = useRef<{ phase: number; value: string; timer?: ReturnType<typeof setTimeout> } | null>(null)
  const [currentPhase, setCurrentPhase] = useState<number | null>(null)
  const [phaseGroupsConfig, setPhaseGroupsConfig] = useState<number[][] | null>(null)
  const [mergeMode, setMergeMode] = useState<'display' | 'selecting'>('display')
  const [newGroupSelection, setNewGroupSelection] = useState<Set<number>>(new Set())
  const [mergeError, setMergeError] = useState<{ message: string; characters?: string[] } | null>(null)
  const [listModeReasons, setListModeReasons] = useState<Record<string, string>>({})

  const supabase = createClient()
  const router = useRouter()
  const { mutate } = useSWRConfig()
  const { activeGuild, loading: guildLoading, hasPermission } = useGuildContext()
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()
  const isForeverGuild = getGuildGame(activeGuild) === 'forever'

  useEffect(() => {
    trackClientEvent('expansion_settings_page_viewed')
  }, [])

  useEffect(() => {
    if (expansion) {
      document.title = `LootList+ • ${getExpansionDisplayName(expansion.expansion_name)} Raid Tiers`
    }
  }, [expansion])

  useEffect(() => {
    if (!guildLoading) {
      if (!hasPermission('manage_settings')) {
        router.push('/overview')
        return
      }
      if (activeGuild) {
        loadData()
      }
    }
  }, [guildLoading, activeGuild, hasPermission, expansionId])

  // Define raid tier progression order
  const getRaidTierOrder = (tierName: string): number => {
    const order: Record<string, number> = {
      // Classic
      'Molten Core': 1, 'MC': 1,
      'Onyxia\'s Lair': 2, 'Onyxia': 2,
      'Blackwing Lair': 3, 'BWL': 3,
      'Zul\'Gurub': 4, 'ZG': 4,
      'Ruins of Ahn\'Qiraj': 5, 'AQ20': 5,
      'Temple of Ahn\'Qiraj': 6, 'AQ40': 6,
      'Naxxramas': 7, 'Naxx': 7,
      // TBC
      'Karazhan': 10, 'Kara': 10,
      'Gruul\'s Lair': 11, 'Gruul': 11,
      'Magtheridon\'s Lair': 12, 'Magtheridon': 12, 'Mag': 12,
      'Serpentshrine Cavern': 20, 'SSC': 20,
      'Tempest Keep: The Eye': 21, 'Tempest Keep': 21, 'The Eye': 21, 'TK': 21,
      'Hyjal Summit': 30, 'Mount Hyjal': 30, 'Hyjal': 30,
      'Black Temple': 31, 'BT': 31,
      'Zul\'Aman': 32, 'ZA': 32,
      'Sunwell Plateau': 33, 'Sunwell': 33, 'SWP': 33,
      // WotLK
      'Vault of Archavon': 40, 'VoA': 40,
      'Obsidian Sanctum': 41, 'OS': 41,
      'Eye of Eternity': 42, 'EoE': 42,
      'Naxxramas (10)': 43, 'Naxxramas (25)': 44,
      'Ulduar': 50,
      'Trial of the Crusader': 60, 'ToC': 60,
      'Trial of the Grand Crusader': 61, 'ToGC': 61,
      'Onyxia\'s Lair (10)': 62, 'Onyxia\'s Lair (25)': 63,
      'Icecrown Citadel': 70, 'ICC': 70,
      'Ruby Sanctum': 80, 'RS': 80
    }
    return order[tierName] || 999
  }

  const loadData = async () => {
    if (!activeGuild) return
    setLoading(true)

    try {
      // Load expansion info
      const { data: expansions, error: expError } = await supabase
        .rpc('get_guild_expansions', { p_guild_id: activeGuild.id })

      if (expError) {
        console.error('Error loading expansion:', expError)
        showNotification('error', isForeverGuild ? 'Couldn\'t load data. Check your connection and try again.' : 'Couldn\'t load expansion. Check your connection and try again.')
        setLoading(false)
        return
      }

      const exp = expansions?.find((e: Expansion) => e.expansion_id === expansionId)
      if (!exp) {
        showNotification('error', isForeverGuild ? 'Page not found' : 'Expansion not found')
        setLoading(false)
        return
      }

      setExpansion(exp)

      // Load raid tiers for this expansion (only fields we need)
      const { data: tiersData, error: tiersError } = await supabase
        .from('raid_tiers')
        .select('id, name, phase, is_guild_active, master_sheet_visible, list_mode')
        .eq('expansion_id', expansionId)

      if (tiersError) {
        console.error('Error loading raid tiers:', tiersError)
      } else {
        // Sort by progression order
        const sortedTiers = (tiersData || []).map((tier: { id: string; name: string; phase: number | null; is_guild_active: boolean | null; master_sheet_visible: boolean | null; list_mode: string | null }) => ({
          ...tier,
          is_guild_active: tier.is_guild_active ?? true,
          master_sheet_visible: tier.master_sheet_visible ?? true,
          // Anything but a known mode reads as Known, the safe side (D-12 fails closed to the editor).
          list_mode: isListMode(tier.list_mode) ? tier.list_mode : 'known'
})).sort((a: RaidTier, b: RaidTier) => {
          return getRaidTierOrder(a.name) - getRaidTierOrder(b.name)
        })
        setRaidTiers(sortedTiers)
      }

      // Load phase deadlines and current_phase from expansion
      const { data: expansionData, error: expansionError } = await supabase
        .from('expansions')
        .select('phase_deadlines, current_phase, phase_groups, deadline_hidden_phases')
        .eq('id', expansionId)
        .single()

      if (!expansionError && expansionData) {
        setCurrentPhase(expansionData.current_phase || 1)
        setPhaseGroupsConfig(expansionData.phase_groups as number[][] | null)
        setDeadlineHiddenPhases(expansionData.deadline_hidden_phases ?? [])

        if (expansionData.phase_deadlines) {
          const deadlinesFromDb = expansionData.phase_deadlines as Record<string, string | null>
          const phaseDeadlinesMap: Record<number, string | null> = {}
          const phaseDlInputs: Record<number, string> = {}

          Object.entries(deadlinesFromDb).forEach(([phase, deadline]) => {
            const phaseNum = parseInt(phase)
            phaseDeadlinesMap[phaseNum] = deadline
            if (deadline) {
              // Format as local datetime for the input (avoid toISOString which converts to UTC)
              const d = new Date(deadline)
              const yyyy = d.getFullYear()
              const mm = String(d.getMonth() + 1).padStart(2, '0')
              const dd = String(d.getDate()).padStart(2, '0')
              const hh = String(d.getHours()).padStart(2, '0')
              const min = String(d.getMinutes()).padStart(2, '0')
              phaseDlInputs[phaseNum] = `${yyyy}-${mm}-${dd}T${hh}:${min}`
            } else {
              phaseDlInputs[phaseNum] = ''
            }
          })
          setPhaseDeadlines(phaseDeadlinesMap)
          setPhaseDeadlineInputs(phaseDlInputs)
        }
      }
    } catch (error) {
      console.error('Error loading data:', error)
      showNotification('error', 'Couldn\'t load data. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleToggleGuildActive = async (tierId: string, currentValue: boolean) => {
    if (!activeGuild) return
    setUpdating(tierId)

    try {
      const res = await fetch('/api/raid-tiers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id, tier_id: tierId, updates: { is_guild_active: !currentValue } }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        showNotification('error', errBody.error || 'Couldn\'t update raid. Try again.')
        return
      }

      showNotification('success', !currentValue ? 'Raid added to loot lists' : 'Raid removed from loot lists')
      mutate((key: string) => typeof key === 'string' && (key.startsWith('/api/raid-tiers') || key.startsWith('/api/loot-items')), undefined, { revalidate: true })
      await loadData()
    } catch (error: unknown) {
      console.error('Toggle error:', error)
      showNotification('error', (error instanceof Error && error.message) || 'Couldn\'t update raid. Try again.')
    } finally {
      setUpdating(null)
    }
  }

  const handleToggleMasterSheetVisibility = async (tierId: string, currentValue: boolean) => {
    if (!activeGuild) return
    setUpdating(tierId)

    try {
      const res = await fetch('/api/raid-tiers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id, tier_id: tierId, updates: { master_sheet_visible: !currentValue } }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        showNotification('error', errBody.error || 'Couldn\'t update visibility. Try again.')
        return
      }

      showNotification('success', !currentValue ? 'Rankings now visible to players' : 'Rankings hidden from players')
      mutate((key: string) => typeof key === 'string' && (key.startsWith('/api/raid-tiers') || key.startsWith('/api/loot-items')), undefined, { revalidate: true })
      await loadData()
    } catch (error: unknown) {
      console.error('Toggle visibility error:', error)
      showNotification('error', (error instanceof Error && error.message) || 'Couldn\'t update visibility. Try again.')
    } finally {
      setUpdating(null)
    }
  }

  const isForeverExpansion = expansion?.expansion_name === FOREVER_EXPANSION_NAME
  const canManageListMode = hasPermission('manage_settings')

  const applyListMode = async (tierId: string, nextMode: ListMode) => {
    if (!activeGuild) return
    setUpdating(tierId)

    try {
      const res = await fetch('/api/raid-tiers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id, tier_id: tierId, updates: { list_mode: nextMode } }),
      })

      if (!res.ok) {
        // The route's own reason (D-03 409, D-17 or validation 400) is the
        // explanation; the control is driven by the saved mode, so it stays put.
        const errBody = await res.json().catch(() => ({}))
        const reason = typeof errBody?.error === 'string' && errBody.error ? errBody.error : LIST_MODE_FALLBACK_REASON
        setListModeReasons((prev) => ({ ...prev, [tierId]: reason }))
        return
      }

      // Known moves every Discovery raid of the phase group at once.
      const result = await res.json().catch(() => ({}))
      const changedIds = new Set<string>(
        Array.isArray(result?.switched_tier_ids) ? [tierId, ...result.switched_tier_ids] : [tierId]
      )
      setListModeReasons((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !changedIds.has(id))))
      setRaidTiers((prev) => prev.map((t) => (changedIds.has(t.id) ? { ...t, list_mode: nextMode } : t)))
      if (nextMode === 'known') {
        const cleared = typeof result?.lists_reset === 'number' ? result.lists_reset : 0
        showNotification(
          'success',
          cleared > 0
            ? `Raiders rank items now. ${cleared === 1 ? '1 list is' : `${cleared} lists are`} back to an empty draft, so tell your raiders.`
            : 'Raiders rank items now.'
        )
      }
      mutate((key: string) => typeof key === 'string' && (key.startsWith('/api/raid-tiers') || key.startsWith('/api/loot-items')), undefined, { revalidate: true })
    } catch (error: unknown) {
      console.error('List mode change error:', error)
      setListModeReasons((prev) => ({ ...prev, [tierId]: LIST_MODE_FALLBACK_REASON }))
    } finally {
      setUpdating(null)
    }
  }

  const handleChangeListMode = (tierId: string, nextMode: ListMode) => {
    const tier = raidTiers.find((t) => t.id === tierId)
    if (!tier || tier.list_mode === nextMode || updating === tierId) return

    // Both directions ask first.
    if (nextMode === 'discovery') {
      confirm({
        title: `Switch ${tier.name} to gear needs?`,
        description: 'Raiders will pick five gear needs instead of ranking items. If you switch back later, those needs are cleared.',
        confirmLabel: 'Switch to gear needs',
        cancelLabel: 'Not now',
        variant: 'default',
        onConfirm: () => applyListMode(tierId, nextMode),
      })
      return
    }

    const raidNames = tiersSwitchingToItems(raidTiers, phaseGroupsConfig, tierId).map((t) => t.name)
    confirm({
      title: 'Switch to ranked items?',
      description: `Raiders will rank the real drops from ${formatList(raidNames)} instead of five gear needs. This clears every raider's needs for these raids, and they make a new list. Bad luck credit moves to items of the same slot.`,
      confirmLabel: 'Clear needs and switch',
      cancelLabel: 'Not now',
      variant: 'warning',
      onConfirm: () => applyListMode(tierId, nextMode),
    })
  }

  const handleDismissListModeReason = (tierId: string) => {
    setListModeReasons((prev) => {
      const { [tierId]: _cleared, ...rest } = prev
      void _cleared
      return rest
    })
  }

  // The deadlines are saved as one map, so a failed read must stop the save
  // instead of writing the map back without the other phases.
  const readPhaseDeadlines = async (failure: string) => {
    const { data, error } = await supabase
      .from('expansions')
      .select('phase_deadlines')
      .eq('id', expansionId)
      .single()
    if (error) throw new Error(failure)
    return (data?.phase_deadlines || {}) as Record<string, string | null>
  }

  const handleUpdatePhaseDeadline = async (phase: number, value?: string) => {
    if (!activeGuild) return
    const input = value !== undefined ? value : (phaseDeadlineInputs[phase] || '')
    // A year that was never finished (0002, 0020, 0202) is not a deadline.
    if (input && new Date(input).getFullYear() < 2000) return
    setUpdating(`phase-${phase}`)

    try {
      const currentDeadlines = await readPhaseDeadlines('Couldn\'t update phase deadline. Try again.')
      // Saved as one moment, so raiders and the server agree on it in any timezone.
      const deadlineValue = input ? toInstant(input) : null

      const updatedDeadlines = {
        ...currentDeadlines,
        [phase.toString()]: deadlineValue
      }

      const res = await fetch(`/api/guilds/${activeGuild.id}/expansions/${expansionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phaseDeadlines: updatedDeadlines }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        throw new Error(errBody.error || 'Failed to update')
      }

      showNotification('success', deadlineValue ? `Phase ${phase} deadline updated` : `Phase ${phase} deadline cleared`)
      await loadData()
    } catch (error: unknown) {
      showNotification('error', (error instanceof Error && error.message) || 'Couldn\'t update phase deadline. Try again.')
    } finally {
      setUpdating(null)
    }
  }

  const saveTypedDeadline = () => {
    const typed = unsavedDeadline.current
    if (!typed) return
    clearTimeout(typed.timer)
    unsavedDeadline.current = null
    void handleUpdatePhaseDeadline(typed.phase, typed.value)
  }

  // The field reports a value on every key: typing month 12 passes through
  // January. A date in the past opens hidden rankings, so it is only saved once
  // the officer leaves the field; anything else is saved after a short pause.
  const handleDeadlineTyped = (phase: number, value: string) => {
    clearTimeout(unsavedDeadline.current?.timer)
    const isPast = value !== '' && new Date(value) <= new Date()
    unsavedDeadline.current = { phase, value, timer: isPast ? undefined : setTimeout(saveTypedDeadline, 600) }
  }

  const handleToggleRankingsHold = async (phase: number, enabled: boolean) => {
    if (!activeGuild) return
    setUpdating(`phase-${phase}`)
    const failure = 'Couldn\'t change when rankings show. Try again.'

    try {
      const body: Record<string, unknown> = { hideRankingsUntilDeadline: { phase, enabled } }
      if (enabled) {
        // Deadlines saved before this option have no timezone. Save the ones this
        // hold uses as the moment this page shows the officer.
        const deadlines = await readPhaseDeadlines(failure)
        const converted = { ...deadlines }
        for (const p of phasesSharingList(phase, phaseGroupsConfig)) {
          const saved = deadlines[p]
          if (saved) converted[p] = toInstant(saved)
        }
        if (Object.keys(converted).some((key) => converted[key] !== deadlines[key])) body.phaseDeadlines = converted
      }

      const res = await fetch(`/api/guilds/${activeGuild.id}/expansions/${expansionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(failure)

      const result = await res.json()
      setDeadlineHiddenPhases(result.deadline_hidden_phases)
      if (body.phaseDeadlines) setPhaseDeadlines(body.phaseDeadlines as Record<number, string | null>)
      showNotification(
        'success',
        enabled ? `Phase ${phase} rankings are hidden until the deadline` : `Phase ${phase} rankings no longer wait for the deadline`
      )
    } catch (error: unknown) {
      console.error('Rankings hold error:', error)
      showNotification('error', failure)
    } finally {
      setUpdating(null)
    }
  }

  const handleSetCurrentPhase = async (phase: number) => {
    if (!activeGuild) return
    setUpdating(`set-phase-${phase}`)

    try {
      const response = await fetch(`/api/guilds/${activeGuild.id}/expansions/${expansionId}/phase`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phase })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Couldn\'t set current phase. Try again.')
      }

      showNotification('success', `Phase ${phase} is now current`)
      mutate((key: string) => typeof key === 'string' && (key.startsWith('/api/raid-tiers') || key.startsWith('/api/loot-items')), undefined, { revalidate: true })
      await loadData()
    } catch (error: unknown) {
      showNotification('error', (error instanceof Error && error.message) || 'Couldn\'t set current phase. Try again.')
    } finally {
      setUpdating(null)
    }
  }

  // Compute available phases from tiers and resolved groups
  const availablePhases = [...new Set(raidTiers.map(t => t.phase).filter((p): p is number => p != null))].sort((a, b) => a - b)
  const currentResolvedGroups = resolvePhaseGroups(phaseGroupsConfig, availablePhases)

  // Raiders get the picker only when every guild-active tier of the phase group
  // is Discovery (D-12), so a turned-off tier cannot make the group mixed.
  const hasMixedListModes = (phase: number): boolean => {
    const group = currentResolvedGroups.find((g) => g.phases.includes(phase))
    const phases = group?.phases ?? [phase]
    const modes = new Set(
      raidTiers.filter((t) => t.is_guild_active && t.phase !== null && phases.includes(t.phase)).map((t) => t.list_mode)
    )
    return modes.size > 1
  }

  // Shared save function — takes the full config directly (no state dependency)
  const savePhaseGroups = async (config: number[][] | null) => {
    if (!activeGuild) return
    setUpdating('merge')
    setMergeError(null)

    try {
      const response = await fetch(`/api/guilds/${activeGuild.id}/expansions/${expansionId}/phase-groups`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phase_groups: config })
      })

      const data = await response.json()

      if (!response.ok) {
        if (response.status === 409 && data.conflicting_characters) {
          setMergeError({
            message: data.error,
            characters: data.conflicting_characters
          })
        } else {
          showNotification('error', data.error || 'Couldn\'t update phase groups. Try again.')
        }
        return
      }

      setPhaseGroupsConfig(data.phase_groups)
      setMergeMode('display')
      setNewGroupSelection(new Set())
      showNotification('success', config ? 'Phase groups updated' : 'Phases split into separate lists')
      mutate((key: string) => typeof key === 'string' && (key.startsWith('/api/raid-tiers') || key.startsWith('/api/loot-items')), undefined, { revalidate: true })
    } catch (error: unknown) {
      showNotification('error', (error instanceof Error && error.message) || 'Couldn\'t update phase groups. Try again.')
    } finally {
      setUpdating(null)
    }
  }

  const handleCreateMergeGroup = async () => {
    const selectedPhases = [...newGroupSelection].sort((a, b) => a - b)
    if (selectedPhases.length < 2) return

    // Remove selected phases from any existing single-phase groups, keep other merged groups
    const currentGroups = phaseGroupsConfig
      ? phaseGroupsConfig.filter(g => !g.some(p => newGroupSelection.has(p)))
      : availablePhases.filter(p => !newGroupSelection.has(p)).map(p => [p])

    // Add the new merged group + any unassigned phases as individual groups
    const newGroups = [...currentGroups, selectedPhases]
    const assignedPhases = new Set(newGroups.flat())
    for (const p of availablePhases) {
      if (!assignedPhases.has(p)) newGroups.push([p])
    }
    newGroups.sort((a, b) => a[0] - b[0])

    const allSingle = newGroups.every(g => g.length === 1)
    await savePhaseGroups(allSingle ? null : newGroups)
  }

  const handleUnmergeGroup = async (groupPhases: number[]) => {
    // Remove this group, split its phases back to individual
    const currentGroups = phaseGroupsConfig || []
    const groupKey = JSON.stringify(groupPhases.slice().sort((a, b) => a - b))
    const newGroups = currentGroups.filter(
      g => JSON.stringify(g.slice().sort((a, b) => a - b)) !== groupKey
    )
    // Add back as individual phases
    for (const phase of groupPhases) {
      newGroups.push([phase])
    }
    newGroups.sort((a, b) => a[0] - b[0])

    const allSingle = newGroups.every(g => g.length === 1)
    await savePhaseGroups(allSingle ? null : newGroups)
  }

  const handleToggleNewGroupPhase = (phase: number) => {
    setMergeError(null)
    setNewGroupSelection(prev => {
      const next = new Set(prev)
      if (next.has(phase)) {
        next.delete(phase)
      } else {
        next.add(phase)
      }
      return next
    })
  }

  // Same skeleton as this route's loading.tsx
  if (loading || guildLoading) return <ExpansionPageSkeleton />

  if (!expansion) {
    return (
      <div className="p-8">
        <Button
          variant="ghost"
          onClick={() => router.push('/guild-settings')}
          className="mb-6"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
          Back
        </Button>
        <p className="text-foreground-muted">{isForeverGuild ? 'Page not found' : 'Expansion not found'}</p>
      </div>
    )
  }

  const visuals = getExpansionVisuals(expansion.expansion_name)
  const activeGuildRaids = raidTiers.filter(t => t.is_guild_active).length

  // Get unique phases
  const uniquePhases = [...new Set(raidTiers.map(t => t.phase).filter((p): p is number => p !== null))].sort((a, b) => a - b)

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Back Button */}
      <Button
        variant="outline"
        onClick={() => router.push('/guild-settings')}
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
        Back
      </Button>

      {/* Expansion Header */}
      <div
        className="relative overflow-hidden rounded-xl border p-6 lg:py-12"
        style={{
          background: visuals.bgColor,
          borderColor: expansion.is_current ? visuals.accentColor : visuals.borderColor
        }}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{ background: visuals.gradient }}
        />
        {visuals.bossUrl && (
          <span aria-hidden="true" className="absolute inset-y-2 right-6 hidden w-40 pointer-events-none lg:block">
            <Image src={visuals.bossUrl} alt="" fill sizes="160px" className="object-contain" />
          </span>
        )}

        <div className="relative flex items-start gap-4">
          <div
            className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 border"
            style={{ borderColor: visuals.borderColor }}
          >
            <img
              src={visuals.logoUrl}
              alt={getExpansionDisplayName(expansion.expansion_name)}
              className={`w-full h-full ${visuals.logoFit === 'contain' ? 'object-contain p-1' : 'object-cover'}`}
            />
          </div>

          <div className="flex-1">
            <div className="flex items-center gap-3 mb-1">
              <h1
                className="text-2xl font-bold"
                style={{ color: visuals.textColor }}
              >
                {getExpansionDisplayName(expansion.expansion_name)}
              </h1>
              {expansion.is_current && (
                <span
                  className="px-3 py-1 text-xs font-semibold rounded-full"
                  style={{
                    backgroundColor: `${visuals.accentColor}20`,
                    color: visuals.accentColor,
                    border: `1px solid ${visuals.accentColor}40`
                  }}
                >
                  CURRENT
                </span>
              )}
            </div>
            <p className="text-sm" style={{ color: `${visuals.textColor}80` }}>
              {raidTiers.length} raid tiers • {activeGuildRaids} active for guild
            </p>
          </div>
        </div>
      </div>

      {/* Current Phase + Phase Merging */}
      {uniquePhases.length > 0 && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <Heading level={4} className="mb-2">Current phase</Heading>
          <p className="text-muted-foreground text-sm mb-4">
            Select the phase your guild is progressing through. All phases up to this point will be visible for loot list submissions.
          </p>

          <div className="flex flex-wrap gap-2">
            {uniquePhases.map((phase) => {
              const tiersInPhase = raidTiers.filter(t => t.phase === phase)
              const activeTiers = tiersInPhase.filter(t => t.is_guild_active)
              const tierNames = activeTiers.map(t => getRaidShorthand(t.name)).join(', ')
              const isCurrent = currentPhase === phase
              const isUnlocked = currentPhase !== null && phase <= currentPhase
              const isUpdating = updating === `set-phase-${phase}`

              return (
                <Button
                  key={phase}
                  variant={isCurrent ? 'primary' : isUnlocked ? 'outline' : 'ghost'}
                  size="sm"
                  onClick={() => !isCurrent && handleSetCurrentPhase(phase)}
                  disabled={isUpdating}
                  loading={isUpdating}
                  title={tierNames || 'No active raids'}
                  className={isCurrent ? 'ring-2 ring-accent ring-offset-2 ring-offset-background' : ''}
                >
                  Phase {phase}
                  {isCurrent && ' ✓'}
                </Button>
              )
            })}
          </div>
        </Card>

        {/* Phase Merging */}
        {uniquePhases.length > 1 && (
        <Card className="p-5">
          <Heading level={4} className="mb-2">Phase merging</Heading>
          <p className="text-muted-foreground text-sm mb-4">
            Combine phases so raiders rank items from multiple raids on one list.
          </p>

          {mergeError && (
            <div className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm">
              <p className="text-destructive font-medium">{mergeError.message}</p>
              {mergeError.characters && mergeError.characters.length > 0 && (
                <p className="text-muted-foreground mt-1">
                  Affected raiders: {mergeError.characters.join(', ')}
                </p>
              )}
            </div>
          )}

          {mergeMode === 'display' ? (
            <>
              {/* Display current merge groups */}
              <div className="flex flex-wrap gap-2">
                {currentResolvedGroups
                  .filter(g => g.phases.some(p => currentPhase !== null && p <= currentPhase))
                  .map((group) => {
                    const merged = isMergedGroup(group)
                    return (
                      <div
                        key={group.canonicalPhase}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg ${
                          merged
                            ? 'bg-accent/10 border border-accent/30'
                            : 'bg-background-subtle border border-border'
                        }`}
                      >
                        {group.phases.map((phase, i) => (
                          <span key={phase} className="flex items-center gap-1.5">
                            {i > 0 && <span className={`text-xs font-medium ${merged ? 'text-accent' : 'text-muted-foreground'}`}>+</span>}
                            <span className={`text-sm font-semibold ${merged ? 'text-accent' : 'text-foreground'}`}>
                              P{phase}
                            </span>
                          </span>
                        ))}
                        {merged && (() => {
                          const isUnmerging = updating === 'merge' && unmergingGroup === group.canonicalPhase
                          return (
                            <button
                              onClick={() => {
                                setUnmergingGroup(group.canonicalPhase)
                                handleUnmergeGroup(group.phases).finally(() => setUnmergingGroup(null))
                              }}
                              disabled={updating === 'merge'}
                              aria-busy={isUnmerging || undefined}
                              className="ml-1.5 p-0.5 text-accent/50 hover:text-accent transition-colors disabled:opacity-50 aria-busy:opacity-100 aria-busy:text-accent"
                              title="Unmerge these phases"
                              aria-label="Unmerge these phases"
                            >
                              {isUnmerging ? (
                                <Spinner size="sm" />
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M18 6L6 18M6 6l12 12" />
                                </svg>
                              )}
                            </button>
                          )
                        })()}
                      </div>
                    )
                  })}
              </div>

              {/* Create merge group button */}
              {(() => {
                const unlockedPhases = availablePhases.filter(p => currentPhase !== null && p <= currentPhase)
                const alreadyMergedPhases = new Set(
                  currentResolvedGroups.filter(g => isMergedGroup(g)).flatMap(g => g.phases)
                )
                const unmergedCount = unlockedPhases.filter(p => !alreadyMergedPhases.has(p)).length
                // Need at least 2 unmerged phases to create a new group
                return unmergedCount >= 2 ? (
                  <div className="mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setMergeMode('selecting')
                        setNewGroupSelection(new Set())
                        setMergeError(null)
                      }}
                    >
                      Create merge group
                    </Button>
                  </div>
                ) : null
              })()}
            </>
          ) : (
            <>
              {/* Selection mode — pick phases for a new merge group */}
              <div className="flex flex-wrap gap-2">
                {availablePhases
                  .filter(p => currentPhase !== null && p <= currentPhase)
                  .map((phase) => {
                    const tiersInPhase = raidTiers.filter(t => t.phase === phase)
                    const raidNames = tiersInPhase.map(t => getRaidShorthand(t.name)).join(', ')
                    const isChecked = newGroupSelection.has(phase)
                    // Check if this phase is already in an existing merged group
                    const existingGroup = currentResolvedGroups.find(
                      g => isMergedGroup(g) && g.phases.includes(phase)
                    )
                    const isDisabled = !!existingGroup

                    if (isDisabled) {
                      return (
                        <div
                          key={phase}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-background-subtle/50 border border-transparent opacity-50"
                          title={`Merged with P${existingGroup!.phases.filter(p => p !== phase).join(', P')}`}
                        >
                          <input type="checkbox" disabled className="w-4 h-4 rounded border-border" />
                          <span className="text-sm font-semibold text-foreground">P{phase}</span>
                        </div>
                      )
                    }

                    return (
                      <label
                        key={phase}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-accent/10 border border-accent/20'
                            : 'bg-background-subtle border border-transparent hover:bg-muted'
                        }`}
                        title={raidNames}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleNewGroupPhase(phase)}
                          className="w-4 h-4 rounded border-border accent-accent"
                        />
                        <span className="text-sm font-semibold text-foreground">P{phase}</span>
                      </label>
                    )
                  })}
              </div>

              {/* Selection mode footer */}
              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="text-xs text-muted-foreground">
                  {newGroupSelection.size >= 2
                    ? `Merge ${newGroupSelection.size} phases into one loot list`
                    : newGroupSelection.size === 1
                      ? 'Select at least 2 phases to merge'
                      : 'Select phases to merge'
                  }
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMergeMode('display')
                      setNewGroupSelection(new Set())
                      setMergeError(null)
                    }}
                    disabled={updating === 'merge'}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleCreateMergeGroup}
                    disabled={newGroupSelection.size < 2 || updating === 'merge'}
                    loading={updating === 'merge'}
                  >
                    Merge {newGroupSelection.size} phases
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
        )}
      </div>
      )}

      {/* Phase Cards */}
      {uniquePhases.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {uniquePhases.map((phase) => {
            const tiersInPhase = raidTiers.filter(t => t.phase === phase)
            const isUnlocked = currentPhase !== null && phase <= currentPhase
            const isCurrent = currentPhase === phase

            return (
              <PhaseCard
                key={phase}
                phase={phase}
                tiers={tiersInPhase}
                game={getGuildGame(activeGuild)}
                deadline={phaseDeadlines[phase] || null}
                deadlineInput={phaseDeadlineInputs[phase] || ''}
                isCurrentPhase={isCurrent}
                isUnlocked={isUnlocked}
                updating={updating}
                rankingsHold={resolveRankingsHold(phase, {
                  hiddenPhases: deadlineHiddenPhases,
                  phaseDeadlines,
                  phaseGroups: phaseGroupsConfig,
                })}
                listMode={isForeverExpansion ? {
                  canManage: canManageListMode,
                  reasons: listModeReasons,
                  mixed: hasMixedListModes(phase),
                  onChange: handleChangeListMode,
                  onDismissReason: handleDismissListModeReason,
                } : undefined}
                onDeadlineInputChange={(value) => setPhaseDeadlineInputs({
                  ...phaseDeadlineInputs,
                  [phase]: value
                })}
                onUpdateDeadline={(value) => handleDeadlineTyped(phase, value)}
                onLeaveDeadline={saveTypedDeadline}
                onToggleRankingsHold={(enabled) => handleToggleRankingsHold(phase, enabled)}
                onToggleRaidActive={handleToggleGuildActive}
                onToggleRaidRankings={handleToggleMasterSheetVisibility}
              />
            )
          })}
        </div>
      )}

      {/* Empty state */}
      {raidTiers.length === 0 && (
        <Card className="p-8 text-center">
          <p className="text-foreground-muted">{isForeverGuild ? 'Your guild has no raids set up yet.' : 'No raid tiers found for this expansion'}</p>
        </Card>
      )}

      {ConfirmDialog}
    </div>
  )
}
