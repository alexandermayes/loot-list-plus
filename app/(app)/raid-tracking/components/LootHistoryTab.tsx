'use client'

import { parseDay } from '@/utils/date'
import { createClient } from '@/utils/supabase/client'
import { assertRead } from '@/utils/supabase/assert-read'
import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import ItemLink from '@/app/components/ItemLink'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useExpansionData } from '@/app/contexts/ExpansionContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Skeleton } from '@/components/ui/skeletons'
import { Text } from '@/components/ui/typography'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { DatePicker } from '@/components/ui/date-picker'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { FileSearchIcon } from '@hugeicons/core-free-icons'
import { refreshWowheadTooltips } from '@/lib/wowhead'
import type { LootHistoryEntry } from '@/app/api/loot-history/route'
import PlayerLootModal from './PlayerLootModal'
import { LOOT_HISTORY_LOAD_ERROR, RAID_LISTS_LOAD_ERROR } from './load-errors'
import { Card } from '@/components/ui/card'
import { classTextColor } from '@/lib/class-text-color'

interface RaidTier {
  id: string
  name: string
  expansion_id: string
  phase: number | null
}

const ITEMS_PER_PAGE = 50

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className={`p-4 ${i === 2 ? ' col-span-2 sm:col-span-1' : ''}`}>
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-7 w-12 mt-1" />
        </Card>
      ))}
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-background-subtle">
            <th className="text-left px-4 py-2.5"><Skeleton className="h-3 w-12" /></th>
            <th className="text-left px-4 py-2.5"><Skeleton className="h-3 w-10" /></th>
            <th className="text-left px-4 py-2.5"><Skeleton className="h-3 w-14" /></th>
            <th className="text-left px-4 py-2.5"><Skeleton className="h-3 w-12" /></th>
            <th className="text-left px-4 py-2.5"><Skeleton className="h-3 w-10" /></th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 8 }).map((_, i) => (
            <tr key={i} className="border-b border-border last:border-0">
              <td className="px-4 py-3"><Skeleton className="h-4 w-16" /></td>
              <td className="px-4 py-3"><Skeleton className="h-4 w-32" /></td>
              <td className="px-4 py-3"><Skeleton className="h-4 w-24" /></td>
              <td className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>
              <td className="px-4 py-3"><Skeleton className="h-4 w-16" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface LootHistoryTabProps {
  /** The team picked on the page, or null for all teams. */
  activeTeamId: string | null
}

export default function LootHistoryTab({ activeTeamId }: LootHistoryTabProps) {
  const [entries, setEntries] = useState<LootHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  // Only the first load hides the filters, so a search being typed keeps its focus.
  const [firstLoad, setFirstLoad] = useState(true)
  // Filters can change while a read is running; only the newest answer counts.
  const requestRef = useRef(0)
  const [hasMore, setHasMore] = useState(true)
  const [total, setTotal] = useState(0)
  const [raidTiers, setRaidTiers] = useState<RaidTier[]>([])
  const [raidTiersRead, setRaidTiersRead] = useState<'ok' | 'failed' | 'retrying'>('ok')
  const raidTiersRequestRef = useRef(0)

  // Filters
  const [filterPhase, setFilterPhase] = useState<number | 'all'>('all')
  const [filterTier, setFilterTier] = useState<string>('all')
  const [characterSearch, setCharacterSearch] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [debouncedCharacter, setDebouncedCharacter] = useState('')
  const [debouncedItem, setDebouncedItem] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // Track known entry IDs to detect newly added loot awards
  const knownIdsRef = useRef<Set<string>>(new Set())
  const [newEntryIds, setNewEntryIds] = useState<Set<string>>(new Set())

  // Per-player loot drill-down
  const [selectedPlayer, setSelectedPlayer] = useState<LootHistoryEntry | null>(null)

  const supabase = createClient()
  const { activeGuild, hasPermission } = useGuildContext()
  const { guildExpansions } = useExpansionData()
  const canManageLoot = hasPermission('manage_loot')
  const { showNotification } = useNotification()

  const fetchHistory = useCallback(async (offset = 0, append = false) => {
    if (!activeGuild) return
    const request = ++requestRef.current
    setLoading(!append)
    setLoadingMore(append)
    setLoadFailed(false)

    try {
      const params = new URLSearchParams({
        guild_id: activeGuild.id,
        limit: ITEMS_PER_PAGE.toString(),
        offset: offset.toString()
      })

      if (filterPhase !== 'all') {
        params.append('phase', String(filterPhase))
      }
      if (filterTier && filterTier !== 'all') {
        params.append('raid_tier_id', filterTier)
      }
      if (debouncedCharacter.trim()) {
        params.append('character', debouncedCharacter.trim())
      }
      if (debouncedItem.trim()) {
        params.append('item', debouncedItem.trim())
      }
      if (fromDate) {
        params.append('from', fromDate)
      }
      if (toDate) {
        params.append('to', toDate)
      }
      if (activeTeamId) {
        params.append('raid_team_id', activeTeamId)
      }

      const response = await fetch(`/api/loot-history?${params}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to fetch')
      if (request !== requestRef.current) return

      const incoming: LootHistoryEntry[] = result.data

      // Detect newly awarded items (not seen in previous loads)
      if (knownIdsRef.current.size > 0) {
        const fresh = new Set<string>()
        for (const entry of incoming) {
          if (!knownIdsRef.current.has(entry.id)) {
            fresh.add(entry.id)
          }
        }
        if (fresh.size > 0) {
          setNewEntryIds(fresh)
          // Clear glow after animation completes
          setTimeout(() => setNewEntryIds(new Set()), 1600)
        }
      }

      // Track all known IDs
      for (const entry of incoming) {
        knownIdsRef.current.add(entry.id)
      }

      if (append) {
        setEntries(prev => [...prev, ...incoming])
      } else {
        setEntries(incoming)
      }

      setTotal(result.pagination.total)
      setHasMore(offset + result.data.length < result.pagination.total)
    } catch (error) {
      if (request !== requestRef.current) return
      console.error('Error fetching loot history:', error)
      if (append) {
        // The rows on screen are still right, and Load More is still there to press.
        showNotification('error', LOOT_HISTORY_LOAD_ERROR)
      } else {
        // The rows on screen are from the filters before this one.
        setEntries([])
        setLoadFailed(true)
      }
    } finally {
      if (request === requestRef.current) {
        setLoading(false)
        setLoadingMore(false)
        setFirstLoad(false)
      }
    }
  }, [activeGuild, filterPhase, filterTier, debouncedCharacter, debouncedItem, fromDate, toDate, activeTeamId, showNotification])

  const loadRaidTiers = useCallback(async () => {
    if (!activeGuild) return
    const request = ++raidTiersRequestRef.current

    // Load every guild expansion's tiers so the Phase dropdown can list all
    // content phases that have loot, and the Raid dropdown can scope to them.
    const expansionIds = guildExpansions.map(e => e.expansion_id)

    if (expansionIds.length === 0) {
      setRaidTiers([])
      setRaidTiersRead('ok')
      return
    }

    setRaidTiersRead(read => read === 'ok' ? 'ok' : 'retrying')
    try {
      const result = await supabase
        .from('raid_tiers')
        .select('id, name, expansion_id, phase')
        .in('expansion_id', expansionIds)
        .order('name')
      assertRead(result)
      if (request !== raidTiersRequestRef.current) return
      setRaidTiers(result.data ?? [])
      setRaidTiersRead('ok')
    } catch (error) {
      if (request !== raidTiersRequestRef.current) return
      console.error('Error loading raid tiers:', error)
      // Keep what an earlier read found, but never another guild's raids.
      setRaidTiers(tiers => tiers.filter(t => expansionIds.includes(t.expansion_id)))
      setRaidTiersRead('failed')
    }
  }, [activeGuild, guildExpansions, supabase])

  // Load raid tiers when the guild or its expansion list changes
  useEffect(() => {
    if (activeGuild) {
      loadRaidTiers()
    }
  }, [activeGuild, loadRaidTiers])

  // Distinct content phases (1-6) that have raids, for the Phase dropdown.
  // Mirrors the phase filter used across the rest of the app (PriorityListTab, etc.)
  const availablePhases = useMemo(() => {
    const phases = new Set<number>()
    raidTiers.forEach(t => { if (t.phase !== null) phases.add(t.phase) })
    return Array.from(phases).sort((a, b) => a - b)
  }, [raidTiers])

  // Raids to offer in the Raid dropdown, scoped to the selected phase.
  const phaseTiers = useMemo(() => {
    if (filterPhase === 'all') return raidTiers
    return raidTiers.filter(t => t.phase === filterPhase)
  }, [raidTiers, filterPhase])

  // Fetch history when filters change
  useEffect(() => {
    if (canManageLoot) fetchHistory()
  }, [canManageLoot, fetchHistory])

  // Debounce search filters
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCharacter(characterSearch)
      setDebouncedItem(itemSearch)
    }, 300)

    return () => clearTimeout(timer)
  }, [characterSearch, itemSearch])

  // Refresh Wowhead tooltips after entries load
  useEffect(() => {
    if (entries.length > 0) {
      refreshWowheadTooltips(true)
    }
  }, [entries])

  const handleLoadMore = () => {
    fetchHistory(entries.length, true)
  }

  const handlePhaseChange = (value: string) => {
    setFilterPhase(value === 'all' ? 'all' : Number(value))
    // Raid options are phase-specific, so a tier from another phase no longer applies
    setFilterTier('all')
  }

  const handleClearFilters = () => {
    setFilterPhase('all')
    setFilterTier('all')
    setCharacterSearch('')
    setItemSearch('')
    setDebouncedCharacter('')
    setDebouncedItem('')
    setFromDate('')
    setToDate('')
  }

  const hasActiveFilters = filterPhase !== 'all' || filterTier !== 'all' || !!characterSearch || !!itemSearch || !!fromDate || !!toDate

  const expansionNames = new Map(guildExpansions.map(e => [e.expansion_id, e.expansion_name]))

  const formatDate = (dateString: string) => {
    const date = parseDay(dateString)
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  // Calculate stats
  const thisWeek = entries.filter(e => {
    const date = parseDay(e.awarded_date)
    const now = new Date()
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    return date >= weekAgo
  }).length

  if (firstLoad) {
    return (
      <div className="space-y-6">
        <StatsSkeleton />
        {/* Filters skeleton */}
        <Card className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="h-3.5 w-20 mb-2" />
                <Skeleton className="h-9 w-full rounded-[52px]" />
              </div>
            ))}
          </div>
        </Card>
        <TableSkeleton />
      </div>
    )
  }

  // One press is enough when both reads failed.
  const handleRetry = () => {
    fetchHistory()
    if (raidTiersRead === 'failed') loadRaidTiers()
  }

  const waiting = loading && entries.length === 0

  // The history does not need these lists, so only the lists say they failed.
  const raidListsError = raidTiersRead !== 'ok' && (
    <div role="alert" className="mt-3 flex flex-wrap items-center gap-3">
      <Text size="sm" color="muted">{RAID_LISTS_LOAD_ERROR}</Text>
      <Button variant="outline" size="sm" onClick={loadRaidTiers} loading={raidTiersRead === 'retrying'}>
        Try again
      </Button>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Stats. After a failed load there is nothing to count, and 0 would be a claim. */}
      {waiting ? (
        <StatsSkeleton />
      ) : !loadFailed && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <Card className="p-4">
            <Text size="sm" color="muted">Total Awards</Text>
            <p className="text-2xl font-bold text-foreground">{total}</p>
          </Card>
          <Card className="p-4">
            <Text size="sm" color="muted">This Week</Text>
            <p className="text-2xl font-bold text-accent">{thisWeek}</p>
          </Card>
          <Card className="p-4 col-span-2 sm:col-span-1">
            <Text size="sm" color="muted">Showing</Text>
            <p className="text-2xl font-bold text-foreground">{entries.length}</p>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Character Search */}
          <div>
            <Label className="mb-2">Search Player</Label>
            <Input
              variant="rounded"
              size="sm"
              value={characterSearch}
              onChange={(e) => setCharacterSearch(e.target.value)}
              placeholder="Character name..."
            />
          </div>

          {/* Item Search */}
          <div>
            <Label className="mb-2">Search Item</Label>
            <Input
              variant="rounded"
              size="sm"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Item name..."
            />
          </div>

          {/* Phase Filter */}
          <div>
            <Label className="mb-2">Phase</Label>
            <Select
              variant="rounded"
              size="sm"
              value={filterPhase === 'all' ? 'all' : String(filterPhase)}
              aria-label="Phase"
              onChange={(e) => handlePhaseChange(e.target.value)}
            >
              <option value="all">All phases</option>
              {availablePhases.map(phase => (
                <option key={phase} value={phase}>
                  Phase {phase}
                </option>
              ))}
            </Select>
          </div>

          {/* Raid Tier Filter */}
          <div>
            <Label className="mb-2">Raid</Label>
            <Select
              variant="rounded"
              size="sm"
              value={filterTier}
              aria-label="Raid"
              onChange={(e) => setFilterTier(e.target.value)}
            >
              <option value="all">All raids</option>
              {phaseTiers.map(tier => (
                <option key={tier.id} value={tier.id}>
                  {filterPhase === 'all' && expansionNames.get(tier.expansion_id)
                    ? `${tier.name} · ${expansionNames.get(tier.expansion_id)}`
                    : tier.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-2 lg:col-span-2">
            <div>
              <Label className="mb-2">From</Label>
              <DatePicker
                variant="rounded"
                size="sm"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div>
              <Label className="mb-2">To</Label>
              <DatePicker
                variant="rounded"
                size="sm"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        {raidListsError}

        {/* Clear Filters */}
        {hasActiveFilters && (
          <div className="mt-3 pt-3 border-t border-border">
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              Clear Filters
            </Button>
          </div>
        )}
      </Card>

      {/* Table */}
      {waiting ? (
        <TableSkeleton />
      ) : loadFailed ? (
        <ErrorState message={LOOT_HISTORY_LOAD_ERROR} onRetry={handleRetry} variant="card" size="lg" />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={FileSearchIcon}
          art={hasActiveFilters ? undefined : 'empty'}
          title="No loot awards found"
          description={
            hasActiveFilters
              ? "Try adjusting your filters."
              : "Loot awards show up here after items are distributed in raid."
          }
          size="default"
          variant="card"
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Mobile Cards */}
          <div className="sm:hidden divide-y divide-border">
            {entries.map((entry) => (
              <div key={entry.id} className="px-4 py-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <ItemLink name={entry.item_name} wowheadId={entry.wowhead_id} />
                  <span className="text-11 text-muted-foreground whitespace-nowrap">{formatDate(entry.awarded_date)}</span>
                </div>
                <div className="flex items-center gap-2 text-12">
                  <button
                    type="button"
                    onClick={() => setSelectedPlayer(entry)}
                    className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    style={{ color: classTextColor(entry.character_class_color) }}
                  >
                    {entry.character_name}
                  </button>
                  <span className="text-muted-foreground">from {entry.boss_name}</span>
                </div>
                {entry.notes && (
                  <p className="text-11 text-muted-foreground truncate">{entry.notes}</p>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-x-auto max-h-[calc(100vh-400px)] overflow-y-auto">
            <table className="w-full min-w-[800px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-muted border-b border-border">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Item
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Player
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Boss
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Raid
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Awarded By
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground bg-muted">
                    Notes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries.map((entry) => (
                  <tr key={entry.id} className={`hover:bg-muted/50 ${newEntryIds.has(entry.id) ? 'animate-loot-glow' : ''}`}>
                    <td className="px-4 py-3 text-foreground text-sm whitespace-nowrap">
                      {formatDate(entry.awarded_date)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <ItemLink name={entry.item_name} wowheadId={entry.wowhead_id} />
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayer(entry)}
                        className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                        style={{ color: classTextColor(entry.character_class_color) }}
                      >
                        {entry.character_name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-sm">
                      {entry.boss_name}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-sm whitespace-nowrap">
                      {entry.raid_tier_name}
                    </td>
                    <td className="px-4 py-3 text-foreground-secondary text-sm">
                      {entry.awarded_by_name || '-'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-sm max-w-[200px] truncate">
                      {entry.notes || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Load More */}
          {hasMore && (
            <div className="p-4 border-t border-border flex justify-center">
              <Button
                variant="outline"
                onClick={handleLoadMore}
                loading={loadingMore}
                // Until the new filters' rows are in, there is no next page to add to.
                disabled={loading}
              >
                Load More
              </Button>
            </div>
          )}
        </Card>
      )}

      {selectedPlayer && (
        <PlayerLootModal
          open={!!selectedPlayer}
          onClose={() => setSelectedPlayer(null)}
          guildId={activeGuild!.id}
          characterId={selectedPlayer.character_id}
          characterName={selectedPlayer.character_name}
          classColor={selectedPlayer.character_class_color}
          availablePhases={availablePhases}
          initialPhase={filterPhase}
          phasesError={raidListsError}
        />
      )}
    </div>
  )
}
