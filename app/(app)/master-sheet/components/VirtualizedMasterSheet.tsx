'use client'

import { forwardRef, useMemo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { BossSection, type ItemRankings, type PlayerRanking, type LootItem } from './BossSection'
import { RaidTierHeader } from './RaidTierHeader'
import { normalizeBossName } from '@/utils/bossOrder'
import { getBossOrder } from '@/utils/bossOrder'
import type { GameVersion } from '@/domain/expansion/game'

interface RaidTier {
  id: string
  name: string
  phase: number
}

interface SortedRaidTier {
  tier: RaidTier
  items: ItemRankings[]
}

// Virtual list item types
type VirtualItem =
  | { type: 'raid-tier-header'; tier: RaidTier; itemCount: number }
  | { type: 'boss-section'; boss: string; items: ItemRankings[]; tierId: string }

interface VirtualizedMasterSheetProps {
  sortedRaidTiers: SortedRaidTier[]
  collapsedRaidTiers: Set<string>
  collapsedBosses: Set<string>
  onToggleRaidTierCollapse: (tierId: string) => void
  onToggleBossCollapse: (boss: string) => void
  activeCharacterId?: string
  isOfficer?: boolean
  guildSettings?: {
    decimal_places?: number
    minimum_raid_days?: number
  }
  /** The date the scores were worked out on (YYYY-MM-DD, the guild's). */
  asOfDate?: string
  onCompare?: (itemName: string, userRanking: PlayerRanking, winnerRanking: PlayerRanking) => void
  onItemClick?: (item: LootItem, rankings: PlayerRanking[]) => void
  maxRankingsCount?: number
  game: GameVersion
}

/** Below this many flattened sections the sheet renders without virtualization. */
const VIRTUALIZE_FROM = 10
/** Clears the sticky header; matches the scroll margin on BossSection. */
const JUMP_OFFSET = 140
/** Frames to wait for a section the virtualizer has not mounted yet. */
const JUMP_FRAMES = 60

export interface MasterSheetHandle {
  /** Brings a boss into view, opening its raid first if that is collapsed. */
  scrollToBoss: (boss: string) => void
  /** Brings an item into view and marks it briefly, opening its raid and boss first. */
  scrollToItem: (itemId: string) => void
}

interface JumpTarget {
  tierId: string
  boss: string
  itemId?: string
}

/** Distance from the page top, unaffected by the dialog scroll lock on body. */
function pageOffsetTop(el: HTMLElement): number {
  let top = 0
  let node: HTMLElement | null = el
  while (node && node !== document.body) {
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return top
}

/**
 * Virtualized master sheet that only renders visible sections.
 * Flattens the raid tier + boss structure for efficient windowed rendering.
 */
export const VirtualizedMasterSheet = forwardRef<MasterSheetHandle, VirtualizedMasterSheetProps>(function VirtualizedMasterSheet({
  sortedRaidTiers,
  collapsedRaidTiers,
  collapsedBosses,
  onToggleRaidTierCollapse,
  onToggleBossCollapse,
  activeCharacterId,
  isOfficer,
  guildSettings,
  asOfDate,
  onCompare,
  onItemClick,
  maxRankingsCount,
  game,
}, ref) {
  const listRef = useRef<HTMLDivElement>(null)
  // The list starts below the page header, so the virtualizer needs its offset
  // to know which sections are on screen and where a jump should land.
  const [scrollMargin, setScrollMargin] = useState(0)
  useLayoutEffect(() => {
    if (listRef.current) setScrollMargin(pageOffsetTop(listRef.current))
  })
  const [jumpTarget, setJumpTarget] = useState<JumpTarget | null>(null)

  // Flatten the structure into a single list for virtualization
  const flattenedItems = useMemo(() => {
    const items: VirtualItem[] = []

    for (const { tier, items: tierItems } of sortedRaidTiers) {
      // Add raid tier header
      items.push({
        type: 'raid-tier-header',
        tier,
        itemCount: tierItems.length,
      })

      // If raid tier is collapsed, skip boss sections
      if (collapsedRaidTiers.has(tier.id)) {
        continue
      }

      // Group items by boss within this tier
      const tierGroupedByBoss: Record<string, ItemRankings[]> = {}
      tierItems.forEach((ir) => {
        const boss = normalizeBossName(ir.item.boss_name)
        if (!tierGroupedByBoss[boss]) {
          tierGroupedByBoss[boss] = []
        }
        tierGroupedByBoss[boss].push(ir)
      })

      // Sort boss names and add boss sections
      const tierBossNames = Object.keys(tierGroupedByBoss).sort(
        (a, b) => getBossOrder(a) - getBossOrder(b)
      )

      for (const boss of tierBossNames) {
        items.push({
          type: 'boss-section',
          boss,
          items: tierGroupedByBoss[boss],
          tierId: tier.id,
        })
      }
    }

    return items
  }, [sortedRaidTiers, collapsedRaidTiers])

  // Estimate item heights based on type and collapse state
  // Each virtual item wrapper has pb-3 (12px) padding, included in estimates
  const estimateSize = useCallback(
    (index: number) => {
      const WRAPPER_PADDING = 12 // pb-3
      const item = flattenedItems[index]
      if (item.type === 'raid-tier-header') {
        return 52 + WRAPPER_PADDING // Header: py-3 (24px) + content (~28px) = ~52px
      }
      // Boss section: header + table if not collapsed
      const isCollapsed = collapsedBosses.has(item.boss)
      if (isCollapsed) {
        return 52 + WRAPPER_PADDING // Just the boss header button
      }
      // Boss header (52px) + table header (37px) + rows (45px per row) + border (1px)
      const itemCount = item.items.length
      return 52 + 37 + itemCount * 45 + 1 + WRAPPER_PADDING
    },
    [flattenedItems, collapsedBosses]
  )

  const virtualizer = useWindowVirtualizer({
    count: flattenedItems.length,
    estimateSize,
    overscan: 3,
    scrollMargin,
    scrollPaddingStart: JUMP_OFFSET,
  })

  const virtualItems = virtualizer.getVirtualItems()
  const totalSize = virtualizer.getTotalSize()

  const isVirtualized = flattenedItems.length >= VIRTUALIZE_FROM

  const jumpTo = useCallback((match: (ir: ItemRankings) => boolean, itemId?: string) => {
    for (const { tier, items } of sortedRaidTiers) {
      const found = items.find(match)
      if (!found) continue
      const boss = normalizeBossName(found.item.boss_name)
      if (collapsedRaidTiers.has(tier.id)) onToggleRaidTierCollapse(tier.id)
      if (itemId && collapsedBosses.has(boss)) onToggleBossCollapse(boss)
      setJumpTarget({ tierId: tier.id, boss, itemId })
      return
    }
  }, [sortedRaidTiers, collapsedRaidTiers, collapsedBosses, onToggleRaidTierCollapse, onToggleBossCollapse])

  useImperativeHandle(ref, () => ({
    scrollToBoss: boss => jumpTo(ir => normalizeBossName(ir.item.boss_name) === boss),
    scrollToItem: itemId => jumpTo(ir => ir.item.id === itemId, itemId),
  }), [jumpTo])

  // Runs once the target's raid (and boss, for an item) is open. A section far
  // down the sheet is not in the page yet, so the virtualizer scrolls near it
  // first and the exact element is aligned as soon as it mounts.
  useEffect(() => {
    if (!jumpTarget) return
    const { tierId, boss, itemId } = jumpTarget
    const index = flattenedItems.findIndex(
      entry => entry.type === 'boss-section' && entry.tierId === tierId && entry.boss === boss
    )
    if (index === -1 || (itemId && collapsedBosses.has(boss))) return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = isVirtualized || reducedMotion ? 'auto' : 'smooth'
    // Not scrollToIndex: that keeps correcting itself back to the section's start
    // for several frames, which undoes the exact alignment below.
    const nearby = isVirtualized ? virtualizer.getOffsetForIndex(index, 'start') : undefined
    if (nearby) virtualizer.scrollToOffset(nearby[0])

    let frame = 0
    let framesLeft = JUMP_FRAMES
    const align = () => {
      const section = listRef.current?.querySelector<HTMLElement>(`[data-section-index="${index}"]`)
      // Both layouts are in the page and CSS hides one, so take the visible one.
      const target = itemId
        ? Array.from(section?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [])
            .find(el => el.dataset.itemId === itemId && el.getClientRects().length > 0)
        : section?.firstElementChild as HTMLElement | null | undefined
      if (!target) {
        if (framesLeft-- > 0) frame = requestAnimationFrame(align)
        else setJumpTarget(null)
        return
      }
      target.scrollIntoView({ behavior, block: itemId ? 'center' : 'start' })
      if (itemId) {
        target.classList.add('ring-2', 'ring-inset', 'ring-accent')
        window.setTimeout(() => target.classList.remove('ring-2', 'ring-inset', 'ring-accent'), 2000)
      } else {
        target.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
      }
      setJumpTarget(null)
    }
    frame = requestAnimationFrame(align)
    return () => cancelAnimationFrame(frame)
  }, [jumpTarget, flattenedItems, collapsedBosses, isVirtualized, virtualizer])

  // Both render paths below draw a section here, so they cannot drift apart.
  const renderSection = (entry: VirtualItem) =>
    entry.type === 'raid-tier-header' ? (
      <RaidTierHeader
        tierId={entry.tier.id}
        tierName={entry.tier.name}
        itemCount={entry.itemCount}
        isCollapsed={collapsedRaidTiers.has(entry.tier.id)}
        onToggle={onToggleRaidTierCollapse}
        game={game}
      />
    ) : (
      <BossSection
        boss={entry.boss}
        items={entry.items}
        isCollapsed={collapsedBosses.has(entry.boss)}
        onToggleCollapse={onToggleBossCollapse}
        activeCharacterId={activeCharacterId}
        isOfficer={isOfficer}
        guildSettings={guildSettings}
        asOfDate={asOfDate}
        onCompare={onCompare}
        onItemClick={onItemClick}
        maxRankingsCount={maxRankingsCount}
      />
    )

  const sectionKey = (entry: VirtualItem) =>
    entry.type === 'raid-tier-header' ? `tier-${entry.tier.id}` : `boss-${entry.tierId}-${entry.boss}`

  // If we have few items, render without virtualization
  if (!isVirtualized) {
    return (
      <div ref={listRef} className="space-y-4">
        {flattenedItems.map((entry, index) => (
          <div key={sectionKey(entry)} data-section-index={index}>
            {renderSection(entry)}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div ref={listRef}>
      <div
        style={{
          height: totalSize,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualItems.map((virtualItem) => {
          const entry = flattenedItems[virtualItem.index]
          return (
            <div
              key={sectionKey(entry)}
              data-index={virtualItem.index}
              data-section-index={virtualItem.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualItem.start - scrollMargin}px)`,
              }}
              className="pb-3"
            >
              {renderSection(entry)}
            </div>
          )
        })}
      </div>
    </div>
  )
})

export type { SortedRaidTier, ItemRankings, PlayerRanking }
