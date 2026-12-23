'use client'

import React, { useState, useRef, useMemo, useCallback, useEffect, memo } from 'react'
import dynamic from 'next/dynamic'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type DragCancelEvent,
} from '@dnd-kit/core'
import SearchableItemSelect from '@/app/components/SearchableItemSelect'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { getGuildGame } from '@/domain/expansion/game'
import { ExpansionGuard } from '@/app/components/ExpansionGuard'
import { TierTabsSkeleton, LootListContentSkeleton, LootListPageSkeleton, LootListStatusBannerSkeleton, LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeletons'
import { Spinner } from '@/components/ui/loading-spinner'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
} from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useConfirm } from '@/components/ui/confirm-modal'
import { Heading, Text } from '@/components/ui/typography'
import { normalizeBossName } from '@/utils/bossOrder'
import { getRaidIcon, getRaidShorthand } from '@/utils/raidIcons'
import { CheckFilledIcon, ClockFilledIcon, AlertFilledIcon, CancelFilledIcon } from '@/components/ui/icons'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { HugeiconsIcon } from '@hugeicons/react'
import { InformationCircleIcon } from '@hugeicons/core-free-icons'
import { LIST_LOAD_ERROR, useLootList, type DraftSave, type LootItem } from '@/app/contexts/LootListContext'
import { ErrorState } from '@/components/ui/error-state'
import { getPhaseGroupShortLabel } from '@/domain/expansion/phase-groups'
import { copyLimitState } from '@/domain/loot/item-copies'
import { positionKey } from '@/domain/loot/list-row-updates'
import { canRankInZone } from '@/domain/loot/prio-zones'
import { findPrioViolations, PRIO_MARKER_LABEL, PRIO_MARKER_TEXT } from '@/domain/loot/prio-violations'
import { lockedRankTitle, type ListSlotLock } from '@/domain/loot/slot-locks'
import { SUBMISSION_NOTE_NOT_SAVED_CODE } from '@/domain/loot/submission-note'
import { useNotification } from '@/app/contexts/NotificationContext'
import { trackClientEvent, usePagePerf } from '@/utils/analytics/client'
import { ClassificationBadge } from '@/components/ui/classification-badge'
import { InfoTooltip } from '@/components/ui/info-tooltip'
import { Card } from '@/components/ui/card'
import { ListSentMoment } from '@/app/components/ListSentMoment'
import { SubmitListDialog } from '@/app/(app)/loot-list/components/SubmitListDialog'
import { NoRaidsEmptyState } from '@/app/components/NoRaidsEmptyState'
import { NeedPicker } from '@/app/(app)/loot-list/components/NeedPicker'
import { SetYourFiveLinkEntry } from '@/app/(app)/loot-list/components/SetYourFiveLinkEntry'
import { getExpansionDisplayName } from '@/utils/expansionVisuals'
// Lazy: it carries the whole Forever drop list, which the picker never needs.
const RaidLootView = dynamic(
  () => import('@/app/(app)/loot-list/components/RaidLootView').then(m => m.RaidLootView),
  { loading: () => <LootListContentSkeleton /> },
)
// BisImportModal is lazy-loaded — its ~326-line chunk only downloads when
// the user actually clicks "Import BiS" rather than on every page load.
const BisImportModal = dynamic(
  () => import('@/app/components/BisImportModal').then(m => m.BisImportModal),
)
// Forever has no BiS data of its own yet, so raiders paste their own list.
const BisPasteModal = dynamic(
  () => import('@/app/components/BisPasteModal').then(m => m.BisPasteModal),
)
import { HorizontalScroll } from '@/components/ui/horizontal-scroll'
import { SegmentedControl } from '@/components/ui/segmented-control'
import ItemLink from '@/app/components/ItemLink'
import { WonMark } from '@/app/components/WonMark'
import { getCharacterPrimaryStat } from '@/utils/specPrimaryStat'
import { getClassArmorType } from '@/utils/wowClassRestrictions'
import { classTextColor } from '@/lib/class-text-color'

const PICKER_VIEWS: Array<{ value: 'needs' | 'loot'; label: string }> = [
  { value: 'needs', label: 'Your 5' },
  { value: 'loot', label: 'Raid loot' },
]

// Helper function for rank colors - defined outside component for stability
const getRankColor = (rank: number) => {
  if (rank >= 48) return 'from-red-900 to-red-700' // Bracket 1
  if (rank >= 45) return 'from-orange-900 to-orange-700' // Bracket 2
  if (rank >= 42) return 'from-yellow-900 to-yellow-700' // Bracket 3
  if (rank >= 39) return 'from-amber-900 to-amber-700' // Bracket 4
  if (rank >= 25) return 'from-green-900 to-green-700' // No Bracket (Main-spec)
  return 'from-blue-900 to-blue-700' // Off-spec
}

// Solid background color for mobile cards (no gradient needed)
const getRankBgColor = (rank: number) => {
  if (rank >= 48) return 'bg-red-800'
  if (rank >= 45) return 'bg-orange-800'
  if (rank >= 42) return 'bg-yellow-800'
  if (rank >= 39) return 'bg-amber-800'
  if (rank >= 25) return 'bg-green-800'
  return 'bg-blue-800'
}

// Wrap a filled slot so the user can drag it to another slot.
// Uses dnd-kit's distance activation so single-click still opens the item picker.
function DraggableSlot({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id })
  // As the activator, only the wrapper itself starts a keyboard drag. Without
  // it Space and Enter typed in the item search inside were taken as a drag.
  const setRefs = useCallback((node: HTMLElement | null) => {
    setNodeRef(node)
    setActivatorNodeRef(node)
  }, [setNodeRef, setActivatorNodeRef])
  return (
    <div
      ref={setRefs}
      {...attributes}
      {...listeners}
      className={`cursor-grab active:cursor-grabbing transition-opacity ${isDragging ? 'opacity-30' : ''}`}
    >
      {children}
    </div>
  )
}

// Drag handle for items in the Unranked panel — drop onto a rank slot to
// rank the item directly without opening a picker (GH #74). The drag id is
// namespaced `unranked:<itemId>` so handleDragEnd can distinguish it from
// the inter-slot moves DraggableSlot produces.
function UnrankedDraggable({ itemId, children }: { itemId: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `unranked:${itemId}` })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cursor-grab active:cursor-grabbing transition-opacity min-w-0 ${isDragging ? 'opacity-30' : ''}`}
    >
      {children}
    </div>
  )
}

// Marks a ranked item that submit will refuse because officers set its prio
// to other classes (#484). The visible text is short; the full reason is the
// hover title and is read out by screen readers.
function OutOfPrioBadge() {
  return (
    <span
      title={PRIO_MARKER_LABEL}
      className="inline-flex items-center gap-1 text-11 font-medium px-1.5 py-0.5 rounded bg-warning/20 text-warning shrink-0"
    >
      <AlertFilledIcon size={12} />
      {PRIO_MARKER_TEXT}
      <span className="sr-only">. {PRIO_MARKER_LABEL}</span>
    </span>
  )
}

// Slot drop target. Disabled when the slot is locked by a Reserved companion
// or the list is approved (no edits allowed).
function DroppableSlot({
  id,
  disabled,
  children,
}: {
  id: string
  disabled?: boolean
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled })
  return (
    <div
      ref={setNodeRef}
      className={`rounded-[52px] transition-shadow ${isOver && !disabled ? 'ring-2 ring-accent ring-offset-2 ring-offset-background' : ''}`}
    >
      {children}
    </div>
  )
}

// Type for tracking which items have errors
type ItemError = {
  rank: number
  slot: 1 | 2
  itemId: string
  errorType: 'allocation' | 'duplicate_type' | 'duplicate_slot' | 'reserved_companion' | 'duplicate_copy'
  message: string
}

// RankRow component - defined outside main component to prevent remounting on parent re-renders
interface RankRowProps {
  rank: number
  lootItems: LootItem[]
  selectedItemId1: string | undefined
  selectedItemId2: string | undefined
  /** Items at their copy limit: still pickable, tagged "On list" (GH #594) */
  selectedItems: Set<string>
  onItemSelect: (rank: number, slot: number, itemId: string) => void
  /** Errors affecting slot 1 */
  slot1Errors?: ItemError[]
  /** Errors affecting slot 2 */
  slot2Errors?: ItemError[]
  /** Set of wowhead_ids that the user already owns (imported from WowSims) */
  ownedWowheadIds?: Set<number>
  /** When true, shows remove buttons instead of edit controls */
  isApproved?: boolean
  /** Called when user removes an item from an approved list */
  onRemoveItem?: (lootItemId: string, itemName: string, position: { rank: number; slot: number }) => void
  /** Position key ("{rank}-{slot}") of the copy currently being removed */
  removingItemId?: string | null
  /** Items that were removed from this rank (keyed by rank-slot) */
  removedRankings?: Record<string, string>
  /** Called when user restores a removed item */
  onRestoreItem?: (lootItemId: string, itemName: string, position: { rank: number; slot: number }) => void
  /**
   * When true (default), a Reserved item in one slot disables its sibling.
   * Brackets 1-4 enforce this — Reserved costs 1 allocation point and the
   * cap is 3 per bracket, so the rule keeps Reserved-heavy rows tidy.
   * No Bracket and Off-spec zones have no allocation cap (and the engine
   * skips bracket rules for them, see bracket-validation.ts:252), so the
   * disable rule shouldn't apply there. GH #69.
   */
  enforceReservedAlone?: boolean
  /**
   * Broad pool of items the character can equip — used to resolve the
   * selected item id when it isn't in `lootItems` (the bracket-filtered
   * pool). Lets stuck items render and be removable even if they shouldn't
   * have been placed in this bracket (GH #79).
   */
  allLootItems?: LootItem[]
  /** Award slot locks of this list, keyed "{rank}-{slot}": a locked cell cannot be moved, replaced or removed */
  lockedPositions?: Record<string, ListSlotLock>
  /** "{rank}-{slot}" keys of ranked items outside their zone's officer prio (#484) */
  outOfPrioPositions?: ReadonlySet<string>
  /** Rows already won, "{rank}-{slot}" to the award date */
  wonPositions?: Record<string, string>
}

const NO_POSITIONS: ReadonlySet<string> = new Set()
const NO_WINS: Record<string, string> = {}

const RankRow = memo(function RankRow({
  rank,
  lootItems,
  selectedItemId1,
  selectedItemId2,
  selectedItems,
  onItemSelect,
  slot1Errors = [],
  slot2Errors = [],
  ownedWowheadIds = new Set(),
  isApproved = false,
  onRemoveItem,
  removingItemId,
  removedRankings = {},
  onRestoreItem,
  enforceReservedAlone = true,
  allLootItems,
  lockedPositions = {},
  outOfPrioPositions = NO_POSITIONS,
  wonPositions = NO_WINS,
}: RankRowProps) {
  // Lookup uses the bracket-filtered pool first, then falls back to the broad
  // pool so an item placed via a path the bracket filter doesn't allow still
  // renders (GH #79).
  const resolveItem = (id: string) =>
    lootItems.find(i => i.id === id) ?? allLootItems?.find(i => i.id === id) ?? null
  const selectedItem1 = selectedItemId1 ? resolveItem(selectedItemId1) : null
  const selectedItem2 = selectedItemId2 ? resolveItem(selectedItemId2) : null
  const removedItemId1 = removedRankings[`${rank}-1`]
  const removedItemId2 = removedRankings[`${rank}-2`]
  const removedItem1 = removedItemId1 ? resolveItem(removedItemId1) : null
  const removedItem2 = removedItemId2 ? resolveItem(removedItemId2) : null

  // A slot is locked while its cell still holds the awarded item.
  const lock1 = lockedPositions[`${rank}-1`]
  const lock2 = lockedPositions[`${rank}-2`]
  const isLocked1 = !!lock1 && selectedItemId1 === lock1.loot_item_id
  const isLocked2 = !!lock2 && selectedItemId2 === lock2.loot_item_id
  const isOutOfPrio1 = outOfPrioPositions.has(`${rank}-1`)
  const isOutOfPrio2 = outOfPrioPositions.has(`${rank}-2`)

  // Disable sibling slot if a Reserved item is selected — only in zones that
  // enforce bracket rules.
  const isSlot1DisabledByReserved = enforceReservedAlone && selectedItem2?.classification === 'Reserved'
  const isSlot2DisabledByReserved = enforceReservedAlone && selectedItem1?.classification === 'Reserved'

  // Check if this row has errors
  const hasSlot1Error = slot1Errors.length > 0
  const hasSlot2Error = slot2Errors.length > 0
  const hasRowError = hasSlot1Error || hasSlot2Error

  // Get unique error messages for display below dropdown
  const slot1ErrorMessages = [...new Set(slot1Errors.map(e => e.message))]
  const slot2ErrorMessages = [...new Set(slot2Errors.map(e => e.message))]

  return (
    <tr className={`border-b border-border ${hasRowError ? 'bg-red-900/20' : ''}`}>
      <td className={`px-3 py-2.5 font-semibold text-13 text-white bg-gradient-to-r ${getRankColor(rank)}`} rowSpan={1}>
        {rank}
      </td>
      <td className="px-3 py-2.5">
        {!selectedItemId1 && removedItem1 ? (
          <Card className="px-3 py-2 opacity-50 overflow-hidden group hover:opacity-75 transition-opacity">
            <span className="flex items-center gap-2 min-w-0">
              <span className="truncate min-w-0"><ItemLink name={removedItem1.name} wowheadId={removedItem1.wowhead_id} clickable={false} className="line-through" /></span>
              <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-success/20 text-success shrink-0">Removed</span>
              {onRestoreItem && (
                <button
                  onClick={() => onRestoreItem(removedItem1.id, removedItem1.name, { rank, slot: 1 })}
                  className="text-11 font-medium px-1.5 py-0.5 rounded bg-foreground/10 text-foreground shrink-0 hover:bg-foreground/20"
                >
                  Undo
                </button>
              )}
            </span>
          </Card>
        ) : (
          <DroppableSlot id={`${rank}-1`} disabled={isApproved || isSlot1DisabledByReserved || isLocked1}>
            <div className="space-y-1">
              {selectedItemId1 && !isApproved && !isLocked1 ? (
                <DraggableSlot id={`${rank}-1`}>
                  <SearchableItemSelect
                    items={lootItems}
                    valueFallbackItems={allLootItems}
                    value={selectedItemId1 || ''}
                    onChange={(value) => onItemSelect(rank, 1, value)}
                    listed={selectedItems}
                    currentValue={selectedItemId1}
                    isSlotDisabled={isSlot1DisabledByReserved}
                    hasError={hasSlot1Error}
                    ownedWowheadIds={ownedWowheadIds}
                    readOnly={isApproved}
                    onRemove={isApproved && onRemoveItem && selectedItemId1 ? () => {
                      const item = resolveItem(selectedItemId1)
                      if (item) onRemoveItem(item.id, item.name, { rank, slot: 1 })
                    } : undefined}
                  />
                </DraggableSlot>
              ) : (
                <SearchableItemSelect
                  items={lootItems}
                  valueFallbackItems={allLootItems}
                  value={selectedItemId1 || ''}
                  onChange={(value) => onItemSelect(rank, 1, value)}
                  listed={selectedItems}
                  currentValue={selectedItemId1}
                  isSlotDisabled={isSlot1DisabledByReserved}
                  hasError={hasSlot1Error}
                  ownedWowheadIds={ownedWowheadIds}
                  readOnly={isApproved || isLocked1}
                  onRemove={isApproved && !isLocked1 && onRemoveItem && selectedItemId1 ? () => {
                    const item = resolveItem(selectedItemId1)
                    if (item) onRemoveItem(item.id, item.name, { rank, slot: 1 })
                  } : undefined}
                  lockedTitle={isLocked1 ? lockedRankTitle(lock1.locked_at) : undefined}
                />
              )}
              {hasSlot1Error && (
                <p className="text-destructive text-11 pl-3">
                  {slot1ErrorMessages.join(' · ')}
                </p>
              )}
            </div>
          </DroppableSlot>
        )}
      </td>
      <td className="px-3 py-2.5">
        {selectedItem1 ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-foreground-muted text-12">{normalizeBossName(selectedItem1.boss_name)}</p>
            {selectedItem1.classification && (
              <ClassificationBadge classification={selectedItem1.classification as 'Reserved' | 'Limited' | 'Unlimited'} />
            )}
            {isOutOfPrio1 && <OutOfPrioBadge />}
            {wonPositions[`${rank}-1`] && <WonMark awardedDate={wonPositions[`${rank}-1`]} />}
          </div>
        ) : removedItem1 ? (
          <span className="text-muted-foreground text-12">{normalizeBossName(removedItem1.boss_name)}</span>
        ) : isSlot1DisabledByReserved ? (
          <span className="text-muted-foreground text-12 italic">Reserved item in slot 2</span>
        ) : <span className="text-foreground-muted text-12">-</span>}
      </td>
      <td className="px-3 py-2.5">
        {!selectedItemId2 && removedItem2 ? (
          <Card className="px-3 py-2 opacity-50 overflow-hidden group hover:opacity-75 transition-opacity">
            <span className="flex items-center gap-2 min-w-0">
              <span className="truncate min-w-0"><ItemLink name={removedItem2.name} wowheadId={removedItem2.wowhead_id} clickable={false} className="line-through" /></span>
              <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-success/20 text-success shrink-0">Removed</span>
              {onRestoreItem && (
                <button
                  onClick={() => onRestoreItem(removedItem2.id, removedItem2.name, { rank, slot: 2 })}
                  className="text-11 font-medium px-1.5 py-0.5 rounded bg-foreground/10 text-foreground shrink-0 hover:bg-foreground/20"
                >
                  Undo
                </button>
              )}
            </span>
          </Card>
        ) : (
          <DroppableSlot id={`${rank}-2`} disabled={isApproved || isSlot2DisabledByReserved || isLocked2}>
            <div className="space-y-1">
              {selectedItemId2 && !isApproved && !isLocked2 ? (
                <DraggableSlot id={`${rank}-2`}>
                  <SearchableItemSelect
                    items={lootItems}
                    valueFallbackItems={allLootItems}
                    value={selectedItemId2 || ''}
                    onChange={(value) => onItemSelect(rank, 2, value)}
                    listed={selectedItems}
                    currentValue={selectedItemId2}
                    isSlotDisabled={isSlot2DisabledByReserved}
                    hasError={hasSlot2Error}
                    ownedWowheadIds={ownedWowheadIds}
                    readOnly={isApproved}
                    onRemove={isApproved && onRemoveItem && selectedItemId2 ? () => {
                      const item = resolveItem(selectedItemId2)
                      if (item) onRemoveItem(item.id, item.name, { rank, slot: 2 })
                    } : undefined}
                  />
                </DraggableSlot>
              ) : (
                <SearchableItemSelect
                  items={lootItems}
                  valueFallbackItems={allLootItems}
                  value={selectedItemId2 || ''}
                  onChange={(value) => onItemSelect(rank, 2, value)}
                  listed={selectedItems}
                  currentValue={selectedItemId2}
                  isSlotDisabled={isSlot2DisabledByReserved}
                  hasError={hasSlot2Error}
                  ownedWowheadIds={ownedWowheadIds}
                  readOnly={isApproved || isLocked2}
                  onRemove={isApproved && !isLocked2 && onRemoveItem && selectedItemId2 ? () => {
                    const item = resolveItem(selectedItemId2)
                    if (item) onRemoveItem(item.id, item.name, { rank, slot: 2 })
                  } : undefined}
                  lockedTitle={isLocked2 ? lockedRankTitle(lock2.locked_at) : undefined}
                />
              )}
              {hasSlot2Error && (
                <p className="text-destructive text-11 pl-3">
                  {slot2ErrorMessages.join(' · ')}
                </p>
              )}
            </div>
          </DroppableSlot>
        )}
      </td>
      <td className="px-3 py-2.5">
        {selectedItem2 ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-foreground-muted text-12">{normalizeBossName(selectedItem2.boss_name)}</p>
            {selectedItem2.classification && (
              <ClassificationBadge classification={selectedItem2.classification as 'Reserved' | 'Limited' | 'Unlimited'} />
            )}
            {isOutOfPrio2 && <OutOfPrioBadge />}
            {wonPositions[`${rank}-2`] && <WonMark awardedDate={wonPositions[`${rank}-2`]} />}
          </div>
        ) : removedItem2 ? (
          <span className="text-muted-foreground text-12">{normalizeBossName(removedItem2.boss_name)}</span>
        ) : isSlot2DisabledByReserved ? (
          <span className="text-muted-foreground text-12 italic">Reserved item in slot 1</span>
        ) : <span className="text-foreground-muted text-12">-</span>}
      </td>
    </tr>
  )
})

// MobileRankCard - stacked card layout for mobile (replaces table row below sm: breakpoint)
const MobileRankCard = memo(function MobileRankCard({
  rank,
  lootItems,
  selectedItemId1,
  selectedItemId2,
  selectedItems,
  onItemSelect,
  slot1Errors = [],
  slot2Errors = [],
  ownedWowheadIds = new Set(),
  isApproved = false,
  onRemoveItem,
  removingItemId,
  removedRankings = {},
  onRestoreItem,
  enforceReservedAlone = true,
  allLootItems,
  lockedPositions = {},
  outOfPrioPositions = NO_POSITIONS,
  wonPositions = NO_WINS,
}: RankRowProps) {
  // Same fallback resolver as RankRow — see GH #79.
  const resolveItem = (id: string) =>
    lootItems.find(i => i.id === id) ?? allLootItems?.find(i => i.id === id) ?? null
  const selectedItem1 = selectedItemId1 ? resolveItem(selectedItemId1) : null
  const selectedItem2 = selectedItemId2 ? resolveItem(selectedItemId2) : null
  const removedItemId1 = removedRankings[`${rank}-1`]
  const removedItemId2 = removedRankings[`${rank}-2`]
  const removedItem1 = removedItemId1 ? resolveItem(removedItemId1) : null
  const removedItem2 = removedItemId2 ? resolveItem(removedItemId2) : null

  const isSlot1DisabledByReserved = enforceReservedAlone && selectedItem2?.classification === 'Reserved'
  const isSlot2DisabledByReserved = enforceReservedAlone && selectedItem1?.classification === 'Reserved'

  const hasSlot1Error = slot1Errors.length > 0
  const hasSlot2Error = slot2Errors.length > 0
  const hasCardError = hasSlot1Error || hasSlot2Error

  const slot1ErrorMessages = [...new Set(slot1Errors.map(e => e.message))]
  const slot2ErrorMessages = [...new Set(slot2Errors.map(e => e.message))]

  const renderSlot = (
    slotNum: 1 | 2,
    selectedItemId: string | undefined,
    selectedItem: typeof selectedItem1,
    removedItem: typeof removedItem1,
    isSlotDisabledByReserved: boolean,
    otherSlotReservedLabel: string,
    hasError: boolean,
    errorMessages: string[],
    onRestore?: typeof onRestoreItem
  ) => {
    // A slot is locked while its cell still holds the awarded item.
    const lock = lockedPositions[`${rank}-${slotNum}`]
    const isLocked = !!lock && selectedItemId === lock.loot_item_id
    return (
    <div className="px-3 py-2.5 border-t border-border/50">
      <p className="text-11 text-muted-foreground font-medium mb-1.5">Slot {slotNum}</p>
      {!selectedItemId && removedItem ? (
        <Card className="px-3 py-2 opacity-50 group">
          <span className="flex items-center gap-2 min-w-0">
            <span className="truncate min-w-0"><ItemLink name={removedItem.name} wowheadId={removedItem.wowhead_id} clickable={false} className="line-through" /></span>
            <span className="text-11 font-medium px-1.5 py-0.5 rounded bg-success/20 text-success shrink-0">Removed</span>
            {onRestore && (
              <button
                onClick={() => onRestore(removedItem.id, removedItem.name, { rank, slot: slotNum })}
                className="text-11 font-medium px-1.5 py-0.5 rounded bg-foreground/10 text-foreground shrink-0 hover:bg-foreground/20"
              >
                Undo
              </button>
            )}
          </span>
        </Card>
      ) : (
        <div className="space-y-1.5">
          <SearchableItemSelect
            items={lootItems}
            valueFallbackItems={allLootItems}
            value={selectedItemId || ''}
            onChange={(value) => onItemSelect(rank, slotNum, value)}
            listed={selectedItems}
            currentValue={selectedItemId}
            isSlotDisabled={isSlotDisabledByReserved}
            hasError={hasError}
            ownedWowheadIds={ownedWowheadIds}
            readOnly={isApproved || isLocked}
            onRemove={isApproved && !isLocked && onRemoveItem && selectedItemId ? () => {
              const item = resolveItem(selectedItemId)
              if (item) onRemoveItem(item.id, item.name, { rank, slot: slotNum })
            } : undefined}
            lockedTitle={isLocked ? lockedRankTitle(lock.locked_at) : undefined}
            mobile
          />
          {/* Boss + classification inline below the select */}
          {selectedItem ? (
            <div className="flex flex-wrap items-center gap-2 pl-1">
              <p className="text-foreground-muted text-11">{normalizeBossName(selectedItem.boss_name)}</p>
              {selectedItem.classification && (
                <ClassificationBadge classification={selectedItem.classification as 'Reserved' | 'Limited' | 'Unlimited'} />
              )}
              {outOfPrioPositions.has(`${rank}-${slotNum}`) && <OutOfPrioBadge />}
              {wonPositions[`${rank}-${slotNum}`] && <WonMark awardedDate={wonPositions[`${rank}-${slotNum}`]} />}
            </div>
          ) : isSlotDisabledByReserved ? (
            <p className="text-muted-foreground text-11 italic pl-1">{otherSlotReservedLabel}</p>
          ) : null}
          {hasError && (
            <p className="text-destructive text-11 pl-1">
              {errorMessages.join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
    )
  }

  return (
    <Card className={`overflow-hidden ${hasCardError ? 'border-destructive/50 bg-red-900/10' : ''}`}>
      {/* Rank header */}
      <div className={`px-3 py-2 flex items-center gap-2`}>
        <span className={`inline-flex items-center justify-center w-8 h-6 rounded text-12 font-bold text-white ${getRankBgColor(rank)}`}>
          {rank}
        </span>
        <span className="text-13 text-muted-foreground">Rank {rank}</span>
      </div>
      {renderSlot(1, selectedItemId1, selectedItem1, removedItem1, isSlot1DisabledByReserved, 'Reserved item in slot 2', hasSlot1Error, slot1ErrorMessages, onRestoreItem)}
      {renderSlot(2, selectedItemId2, selectedItem2, removedItem2, isSlot2DisabledByReserved, 'Reserved item in slot 1', hasSlot2Error, slot2ErrorMessages, onRestoreItem)}
    </Card>
  )
})

// BracketSection - shared component for rendering a bracket with both desktop table and mobile cards
interface BracketSectionProps {
  name: string
  headerBgClass: string
  borderColorClass: string
  tooltipContent: string
  subtitle?: string
  showAllocationPoints?: boolean
  /** Passed through to RankRow / MobileRankCard. See enforceReservedAlone on RankRowProps. */
  enforceReservedAlone?: boolean
  ranks: number[]
  lootItems: LootItem[]
  /** Broad pool of equippable items — see allLootItems on RankRowProps (GH #79). */
  allLootItems?: LootItem[]
  disabledItems: Set<string>
  rankings: Record<string, string>
  onItemSelect: (rank: number, slot: number, itemId: string) => void
  getSlotErrors: (rank: number, slot: 1 | 2) => ItemError[]
  ownedWowheadIds: Set<number>
  isApproved: boolean
  onRemoveItem: (lootItemId: string, itemName: string, position: { rank: number; slot: number }) => void
  removingItemId: string | null
  removedRankings: Record<string, string>
  onRestoreItem: (lootItemId: string, itemName: string, position: { rank: number; slot: number }) => void
  /** Award slot locks of this list, keyed "{rank}-{slot}" (passed through to the rows) */
  lockedPositions: Record<string, ListSlotLock>
  /** Ranked positions outside officer prio (passed through to the rows, #484) */
  outOfPrioPositions: ReadonlySet<string>
  /** Rows already won, with the award date (passed through to the rows) */
  wonPositions: Record<string, string>
  validation?: { allocationPoints: number; maxPoints: number; violations: string[] }
  maxAllocationPoints?: number
  expandedErrors: Set<string>
  toggleErrorExpanded: (bracketName: string) => void
  isCollapsed: boolean
  onToggleCollapse: () => void
}

function BracketSection({
  name,
  headerBgClass,
  borderColorClass,
  tooltipContent,
  subtitle,
  showAllocationPoints = false,
  enforceReservedAlone = true,
  ranks,
  lootItems,
  allLootItems,
  disabledItems,
  rankings,
  onItemSelect,
  getSlotErrors,
  ownedWowheadIds,
  isApproved,
  onRemoveItem,
  removingItemId,
  removedRankings,
  onRestoreItem,
  lockedPositions,
  outOfPrioPositions,
  wonPositions,
  validation,
  maxAllocationPoints,
  expandedErrors,
  toggleErrorExpanded,
  isCollapsed,
  onToggleCollapse,
}: BracketSectionProps) {
  const isExpanded = expandedErrors.has(name)
  const hasViolations = validation && validation.violations.length > 0

  // Count how many ranks have at least one item selected
  const rankedInSection = ranks.filter(r =>
    rankings[`${r}-1`] || rankings[`${r}-2`]
  ).length

  return (
    <Card className="overflow-hidden">
      {/* Header - tappable on mobile for collapse */}
      <div
        className={`${headerBgClass} border-l-4 ${borderColorClass} px-4 py-2 sm:cursor-default cursor-pointer`}
        onClick={() => onToggleCollapse()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <h2 className="text-15 font-semibold text-foreground inline-flex items-center gap-1.5">
              {name} <InfoTooltip content={tooltipContent} />
            </h2>
            {showAllocationPoints && validation ? (
              <p className="text-12 font-medium mt-1 text-foreground">
                Allocation Points: {validation.allocationPoints}/{validation.maxPoints} <InfoTooltip content={`Reserved and Limited items cost 1 point each. Unlimited items cost 0. You can spend up to ${validation.maxPoints} points per bracket.`} iconSize={12} />
              </p>
            ) : showAllocationPoints ? (
              <p className="text-foreground-secondary text-12 mt-1">Max {maxAllocationPoints ?? 3} allocation points per bracket</p>
            ) : subtitle ? (
              <p className="text-foreground-secondary text-12">{subtitle}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {/* Error button (desktop + mobile) */}
            {hasViolations && (
              <div className="flex flex-col items-end gap-2">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleErrorExpanded(name)
                  }}
                  className="flex items-center gap-2"
                >
                  <span className="whitespace-nowrap">
                    {validation!.violations.length} {validation!.violations.length === 1 ? 'Error' : 'Errors'}
                  </span>
                  <span className="text-xs">{isExpanded ? '▼' : '▶'}</span>
                </Button>
                {isExpanded && (
                  <Alert variant="destructive" className="max-w-md px-3 py-2">
                    <AlertDescription>
                      <ul className="space-y-1 text-sm text-foreground">
                        {validation!.violations.map((violation, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <span className="text-destructive">•</span>
                            <span>{violation}</span>
                          </li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            )}
            {/* Collapse control (phones only). A real button, so a keyboard or a screen reader can open
                the two brackets that start closed. The header's own click stays as a larger tap area. */}
            <button
              type="button"
              className="sm:hidden -my-1 -mr-2 flex min-h-11 items-center gap-2 rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              aria-expanded={!isCollapsed}
              aria-label={`${name}, ${rankedInSection} ranked`}
              onClick={(e) => {
                e.stopPropagation()
                onToggleCollapse()
              }}
            >
              {isCollapsed && (
                <span className="text-12 text-muted-foreground">{rankedInSection} ranked</span>
              )}
              <svg
                aria-hidden="true"
                className={`w-4 h-4 text-muted-foreground transition-transform ${isCollapsed ? '' : 'rotate-90'}`}
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Content - collapsible on mobile */}
      <div className={`sm:block ${isCollapsed ? 'hidden' : 'block'}`}>
        {/* Desktop table. It scrolls, so the browser makes it a tab stop: it needs a role and a name. */}
        <div
          role="region"
          aria-label={`${name} ranks`}
          tabIndex={0}
          className="hidden sm:block overflow-x-auto max-h-[70vh] overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: '64px' }} />
              <col style={{ width: '320px' }} />
              <col style={{ width: '160px' }} />
              <col style={{ width: '320px' }} />
              <col style={{ width: '160px' }} />
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr className="bg-background-subtle border-b border-border">
                <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted bg-background-subtle">Rank</th>
                <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted bg-background-subtle">Loot #1</th>
                <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted bg-background-subtle">Details</th>
                <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted bg-background-subtle">Loot #2</th>
                <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted bg-background-subtle">Details</th>
              </tr>
            </thead>
            <tbody>
              {ranks.map(rank => (
                <RankRow
                  key={rank}
                  rank={rank}
                  lootItems={lootItems}
                  allLootItems={allLootItems}
                  selectedItemId1={rankings[`${rank}-1`]}
                  selectedItemId2={rankings[`${rank}-2`]}
                  selectedItems={disabledItems}
                  onItemSelect={onItemSelect}
                  slot1Errors={getSlotErrors(rank, 1)}
                  slot2Errors={getSlotErrors(rank, 2)}
                  ownedWowheadIds={ownedWowheadIds}
                  isApproved={isApproved}
                  onRemoveItem={onRemoveItem}
                  removingItemId={removingItemId}
                  removedRankings={removedRankings}
                  onRestoreItem={onRestoreItem}
                  enforceReservedAlone={enforceReservedAlone}
                  lockedPositions={lockedPositions}
                  outOfPrioPositions={outOfPrioPositions}
                  wonPositions={wonPositions}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile card list */}
        <div className="sm:hidden space-y-2 p-2">
          {ranks.map(rank => (
            <MobileRankCard
              key={rank}
              rank={rank}
              lootItems={lootItems}
              allLootItems={allLootItems}
              selectedItemId1={rankings[`${rank}-1`]}
              selectedItemId2={rankings[`${rank}-2`]}
              enforceReservedAlone={enforceReservedAlone}
              selectedItems={disabledItems}
              onItemSelect={onItemSelect}
              slot1Errors={getSlotErrors(rank, 1)}
              slot2Errors={getSlotErrors(rank, 2)}
              ownedWowheadIds={ownedWowheadIds}
              isApproved={isApproved}
              onRemoveItem={onRemoveItem}
              removingItemId={removingItemId}
              removedRankings={removedRankings}
              onRestoreItem={onRestoreItem}
              lockedPositions={lockedPositions}
              outOfPrioPositions={outOfPrioPositions}
              wonPositions={wonPositions}
            />
          ))}
        </div>
      </div>
    </Card>
  )
}

/**
 * Says where the raider's latest edit is: on this device, on its way, or
 * saved. "Saved" is never "submitted"; the status line beside it covers that.
 */
function DraftSaveStatus({ save, unsaved, isDraft, onRetry }: {
  save: DraftSave | null
  unsaved: boolean
  isDraft: boolean
  onRetry: () => void
}) {
  const saved = save?.state === 'saved' && !unsaved
  // Undoing the edit that failed leaves nothing to save, and nothing to warn about.
  const failed = save?.state === 'failed' && unsaved
  return (
    <span className="flex items-center gap-1.5 text-foreground-secondary">
      {/* Only a finished save is announced. A failed one already has its own error toast. */}
      <span role="status">
        {saved && `${isDraft ? 'Draft saved' : 'Saved'} ${save.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
      </span>
      {save?.state === 'saving' && (
        <>
          <Spinner size="xs" />
          <span>Saving…</span>
        </>
      )}
      {failed && (
        <>
          <span aria-hidden="true" className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warning text-11 font-bold leading-none text-warning-foreground">!</span>
          <span className="font-medium text-foreground">Not saved</span>
          <button type="button" onClick={onRetry} className="min-h-6 font-medium text-foreground underline underline-offset-2">
            Try again
          </button>
        </>
      )}
      {unsaved && save?.state !== 'saving' && !failed && 'Not saved yet'}
    </span>
  )
}

export default function LootListContent({
  serverHeading,
}: { serverHeading?: React.ReactNode } = {}) {
  const {
    activeGuild,
    activeCharacter,
    guildExpansions,
    viewingExpansionId,
    setViewingExpansion
  } = useGuildContext()
  const guildGame = getGuildGame(activeGuild)

  // Get all data and actions from context
  const {
    lootItems,
    submission,
    rankings,
    raidTiers,
    phaseTiers,
    phases,
    resolvedGroups,
    phaseSubmissionStatuses,
    selectedPhase,
    phaseDeadline,
    enforceSlotRestrictions,
    bracketLimits,
    equippedWowheadIds,
    isLoading,
    isContentLoading,
    isSaving,
    isImportingBis,
    hasNoRaidTiers,
    hasChanges,
    draftSave,
    originalStatus,
    removedItems,
    lockedPositions,
    wonPositions,
    needTierSlots,
    loadFailed,
    refreshData,
    setSelectedPhase,
    handleItemSelect,
    moveRanking,
    clearAllRankings,
    saveSubmission,
    retryDraftSave,
    importBisItems,
    previewBisList,
    applyBisList,
    refreshGear,
    removeApprovedItem,
    restoreRemovedItem
  } = useLootList()

  const [removingItemId, setRemovingItemId] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)

  // A group whose active tiers are all Discovery gets the five-row picker
  // instead of the 50-rank editor (D-12). The slot map is only present for such
  // a group, so Known and mixed groups keep this page exactly as it was.
  const pickerMode = Boolean(needTierSlots)
  const [pickerView, setPickerView] = useState<'needs' | 'loot'>('needs')
  const activeRaidNames = useMemo(
    () => phaseTiers.filter(tier => tier.is_guild_active !== false).map(tier => tier.name),
    [phaseTiers],
  )

  // The Discord link's create-character step takes over the page, so another
  // guild's list never shows under it (D-24).
  const [linkBlocking, setLinkBlocking] = useState(false)

  // Build a set of removed item IDs keyed by rank-slot for display
  const removedRankings = useMemo(() => {
    const map: Record<string, string> = {}
    for (const item of removedItems) {
      map[`${item.rank}-${item.slot}`] = item.loot_item_id
    }
    return map
  }, [removedItems])

  const handleRemoveApprovedItem = (
    lootItemId: string,
    itemName: string,
    position: { rank: number; slot: number },
  ) => {
    confirm({
      title: `Remove ${itemName}?`,
      description: 'This removes the item from your approved list. Your list stays approved.',
      confirmLabel: 'Remove item',
      variant: 'warning',
      onConfirm: async () => {
        setRemovingItemId(positionKey(position.rank, position.slot))
        const success = await removeApprovedItem(lootItemId, itemName, position)
        if (success) {
          showNotification('success', `${itemName} removed from your list.`)
        } else {
          showNotification('error', 'Couldn\'t remove item. Try again.')
        }
        setRemovingItemId(null)
      },
    })
  }

  const handleRestoreItem = async (
    lootItemId: string,
    itemName: string,
    position: { rank: number; slot: number },
  ) => {
    const success = await restoreRemovedItem(lootItemId, position)
    if (success) {
      showNotification('success', `${itemName} restored to your list.`)
    } else {
      showNotification('error', 'Couldn\'t restore item. Try again.')
    }
  }

  // Local UI state
  const [showInstructionsModal, setShowInstructionsModal] = useState(false)
  const [showBisImportModal, setShowBisImportModal] = useState(false)
  const [expandedErrors, setExpandedErrors] = useState<Set<string>>(new Set())
  const [showUnrankedPanel, setShowUnrankedPanel] = useState(false)
  const [unrankedSlotFilter, setUnrankedSlotFilter] = useState<string>('all')
  const [unrankedDifficulty, setUnrankedDifficulty] = useState<'all' | 'normal' | 'heroic'>('all')
  const [unrankedView, setUnrankedView] = useState<'boss' | 'slot'>('boss')
  const [unrankedSpecOnly, setUnrankedSpecOnly] = useState<boolean>(false)
  const [unrankedArmorOnly, setUnrankedArmorOnly] = useState<boolean>(false)
  // Toggle: only show items where the character's spec_type is 'primary' or
  // 'secondary' (i.e. officers have explicitly prio'd this item for the
  // raider's spec). GH #91.
  const [unrankedPrioOnly, setUnrankedPrioOnly] = useState<boolean>(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [contentReady, setContentReady] = useState(false)
  const hasLoadedOnce = useRef(false)
  // Mobile collapsible brackets - No Bracket and Off-spec start collapsed
  const [collapsedBrackets, setCollapsedBrackets] = useState<Set<string>>(
    new Set(['No bracket (38-25) - Main-spec', 'Off-spec (24-1)'])
  )
  const moreMenuRef = React.useRef<HTMLDivElement>(null)

  const { confirm, ConfirmDialog } = useConfirm()
  const { showNotification } = useNotification()
  const [listSentOpen, setListSentOpen] = useState(false)
  // Lists sent during this visit; the loaded copy can still lack its sent date.
  const sentThisVisit = useRef(new Set<string>())

  // Set page title
  useEffect(() => {
    document.title = 'LootList+ • Loot List'
  }, [])

  // Fade in content after loading to avoid wowhead tooltip flash
  useEffect(() => {
    if (!isLoading && !isContentLoading) {
      hasLoadedOnce.current = true
      const timer = setTimeout(() => setContentReady(true), 50)
      return () => clearTimeout(timer)
    } else {
      // Only show skeleton/fade on initial load, not phase switches
      if (!hasLoadedOnce.current) {
        setContentReady(false)
      }
      setIsEditing(false)
    }
  }, [isLoading, isContentLoading])

  // Track page view and load performance
  useEffect(() => {
    if (activeGuild?.id) trackClientEvent('loot_list_page_viewed', { guild_id: activeGuild.id })
  }, [activeGuild?.id])
  usePagePerf('loot_list', isLoading || isContentLoading)

  // Close More menu when clicking outside
  useEffect(() => {
    if (!showMoreMenu) return
    const handleClickOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMoreMenu])

  // Helper to check if we're past the submission deadline
  const isPastDeadline = (): boolean => {
    if (!phaseDeadline) return false
    return new Date() > new Date(phaseDeadline)
  }

  const handleClearList = useCallback(() => {
    confirm({
      title: 'Clear all rankings',
      description: 'Are you sure you want to clear all ranked items? This cannot be undone.',
      confirmLabel: 'Clear all',
      variant: 'danger',
      onConfirm: () => {
        clearAllRankings()
      }
    })
  }, [confirm, clearAllRankings])

  const toggleErrorExpanded = useCallback((bracketName: string) => {
    setExpandedErrors(prev => {
      const newSet = new Set(prev)
      if (newSet.has(bracketName)) {
        newSet.delete(bracketName)
      } else {
        newSet.add(bracketName)
      }
      return newSet
    })
  }, [])

  const toggleBracketCollapsed = useCallback((bracketName: string) => {
    setCollapsedBrackets(prev => {
      const newSet = new Set(prev)
      if (newSet.has(bracketName)) {
        newSet.delete(bracketName)
      } else {
        newSet.add(bracketName)
      }
      return newSet
    })
  }, [])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'bg-success/10 border-success text-foreground'
      case 'pending': return 'bg-warning/10 border-warning text-foreground'
      case 'needs_revision': return 'bg-destructive/10 border-destructive text-foreground'
      case 'rejected': return 'bg-destructive/10 border-destructive text-foreground'
      default: return 'bg-background-elevated border-border text-muted-foreground'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'approved': return 'Approved'
      case 'pending': return 'Pending'
      case 'needs_revision': return 'Needs revision'
      case 'rejected': return 'Rejected'
      default: return 'Draft'
    }
  }

  const rankedCount = Object.keys(rankings).length

  // Check if either item column is completely empty
  const emptyColumn = useMemo(() => {
    let hasSlot1 = false
    let hasSlot2 = false
    for (const key of Object.keys(rankings)) {
      const slot = key.split('-')[1]
      if (slot === '1') hasSlot1 = true
      if (slot === '2') hasSlot2 = true
      if (hasSlot1 && hasSlot2) return null
    }
    if (!hasSlot1 && !hasSlot2) return null // empty list, no warning needed
    if (!hasSlot1) return 'Item #1'
    return 'Item #2'
  }, [rankings])

  // Copies are counted by the real item (wowhead_id), so one item dropped by
  // two bosses counts once (GH #293). Non-token items are counted across the
  // whole list; non-unique rings, trinkets and one-handers may appear twice
  // (see maxCopiesForItem). Tokens are counted separately in main spec
  // (Brackets 1-4 plus No Bracket, ranks 50-25) and in off-spec (ranks 24-1),
  // each up to the number of gear slots the token turns into (GH #331). The
  // submit route applies the same rule (domain/loot/item-copies.ts).
  const copyLimits = useMemo(() => {
    // Rankings key format: "{rank}-{slot}" e.g., "50-1", "38-2"
    const listed = Object.entries(rankings).map(([key, itemId]) => ({
      rank: parseInt(key.split('-')[0]),
      itemId,
      position: key,
    }))
    return copyLimitState(listed, lootItems)
  }, [rankings, lootItems])

  // Items at their copy limit, per spec group: Brackets 1-4 and No Bracket
  // share main spec's set. The picker tags them "On list" but still lets the
  // raider pick one; the copies are then marked as duplicates (GH #594).
  const mainSpecDisabledItems = copyLimits.mainSpecAtLimit
  const offSpecDisabledItems = copyLimits.offSpecAtLimit

  // Listed items above their copy limit (shown as duplicates, block submit).
  const duplicateItems = useMemo(() => {
    // If loot items haven't loaded yet, we can't tell tokens from other items.
    // Skip duplicate detection entirely to avoid false positives.
    if (lootItems.length === 0) return []
    return [...copyLimits.overLimit]
  }, [copyLimits, lootItems])
  const duplicateNames = useMemo(() => {
    const ids = new Set(duplicateItems)
    return [...new Set(lootItems.filter(item => ids.has(item.id)).map(item => item.name))].join(', ')
  }, [duplicateItems, lootItems])

  // The pools cascade: Brackets 1-4 within No Bracket within Off-spec. Loot
  // Council items are listed in every pool (as non-selectable) but never
  // rankable. The prio rule lives in domain/loot/prio-zones.ts because Import
  // BIS must apply the same prio (#484).
  const { bracket14Items, noBracketItems, offSpecItems } = useMemo(() => {
    const lcItems = lootItems.filter(item => item.is_loot_council)

    const bracket14Items = [
      ...lootItems.filter(item => canRankInZone(item, 'bracket')),
      ...lcItems,
    ]
    const noBracketItems = [
      ...lootItems.filter(item => canRankInZone(item, 'noBracket')),
      ...lcItems,
    ]
    const offSpecItems = [
      ...lootItems.filter(item => canRankInZone(item, 'offSpec')),
      ...lcItems,
    ]

    return { bracket14Items, noBracketItems, offSpecItems }
  }, [lootItems])

  // Ranked items the submit route will refuse for officer prio (#484), most
  // often placed before an officer changed prio. Same rule as the server, so
  // the marker and the refusal always agree. Locked ranks are never marked.
  const outOfPrioPositions = useMemo(() => {
    const entries = Object.entries(rankings).map(([key, loot_item_id]) => {
      const [rankStr, slotStr] = key.split('-')
      return { loot_item_id, rank: parseInt(rankStr, 10), slot: parseInt(slotStr, 10) }
    })
    const violations = findPrioViolations(entries, lootItems, Object.values(lockedPositions))
    return new Set(violations.map(v => positionKey(v.rank, v.slot)))
  }, [rankings, lootItems, lockedPositions])

  // Compute unranked items (all spec items not yet on the list, excluding LC items)
  // unrankedItemsAll is the full unfiltered set, used to derive stable filter options.
  // Items that can be listed again stay draggable until they hit their limit
  // in both spec groups, so a token with room in either group, or a second
  // copy of a ring, can be dragged in rather than only picked from the dropdown.
  const unrankedItemsAll = useMemo(() => {
    return lootItems.filter(
      item =>
        !(copyLimits.mainSpecAtLimit.has(item.id) && copyLimits.offSpecAtLimit.has(item.id)) &&
        !item.is_loot_council
    )
  }, [lootItems, copyLimits])

  // Slot order matches gear-layout convention (head down to weapons).
  const SLOT_ORDER = [
    'Head', 'Neck', 'Shoulder', 'Shoulders', 'Back', 'Chest', 'Wrist', 'Hands',
    'Waist', 'Legs', 'Feet', 'Finger', 'Trinket',
    'One-Hand', 'Main Hand', 'Off Hand', 'Off-Hand', 'Held In Off-hand', 'Shield',
    'Two-Hand', 'Ranged',
  ]

  const slotOptions = useMemo(() => {
    const slots = new Set<string>()
    unrankedItemsAll.forEach(item => {
      if (item.item_slot) slots.add(item.item_slot)
    })
    const ordered = SLOT_ORDER.filter(s => slots.has(s))
    const extras = [...slots].filter(s => !SLOT_ORDER.includes(s)).sort()
    return [...ordered, ...extras]
  }, [unrankedItemsAll])

  const hasHeroicItems = useMemo(
    () => unrankedItemsAll.some(item => /\(Heroic\)/i.test(item.name)),
    [unrankedItemsAll]
  )

  const hasPrimaryStatData = useMemo(
    () => unrankedItemsAll.some(item => item.primary_stat),
    [unrankedItemsAll]
  )

  const hasArmorTypeData = useMemo(
    () => unrankedItemsAll.some(item => item.armor_type),
    [unrankedItemsAll]
  )

  // Only surface the prio toggle when at least one unranked item is prio'd
  // for the active character — otherwise it'd hide everything and confuse.
  const hasPrioData = useMemo(
    () => unrankedItemsAll.some(item => item.character_spec_type === 'primary' || item.character_spec_type === 'secondary'),
    [unrankedItemsAll]
  )

  const characterPrimaryStat = useMemo(
    () => getCharacterPrimaryStat(activeCharacter?.class?.name, activeCharacter?.spec?.name),
    [activeCharacter?.class?.name, activeCharacter?.spec?.name]
  )

  const characterArmorType = useMemo(
    () => getClassArmorType(activeCharacter?.class?.name),
    [activeCharacter?.class?.name]
  )

  // Apply user filters (slot + difficulty + spec) to derive the visible set.
  const unrankedItems = useMemo(() => {
    const otherPrimaries = characterPrimaryStat
      ? (['Strength', 'Agility', 'Intellect'] as const).filter(s => s !== characterPrimaryStat)
      : []

    return unrankedItemsAll.filter(item => {
      if (unrankedSlotFilter !== 'all' && item.item_slot !== unrankedSlotFilter) return false
      if (unrankedDifficulty !== 'all') {
        const isHeroic = /\(Heroic\)/i.test(item.name)
        if (unrankedDifficulty === 'heroic' && !isHeroic) return false
        if (unrankedDifficulty === 'normal' && isHeroic) return false
      }
      if (unrankedSpecOnly && characterPrimaryStat && item.primary_stat) {
        // primary_stat can be multi-valued for MoP-era flex items
        // (e.g. 'Agility,Intellect' for Druid/Monk leather). Hide only if no
        // listed stat matches the user's spec AND every listed stat is a
        // mismatch. Stamina or unknown stays visible — matches the prior
        // "don't filter what we can't classify" behavior.
        const stats = item.primary_stat.split(',').map(s => s.trim())
        const matchesUserSpec = stats.includes(characterPrimaryStat)
        const allOtherSpec = stats.every(s => (otherPrimaries as readonly string[]).includes(s))
        if (!matchesUserSpec && allOtherSpec) return false
      }
      // Armor-type filter: only hide items that HAVE an armor_type and don't
      // match. Items with no armor_type (weapons, trinkets, rings, necks,
      // cloaks in some expansions) pass through — otherwise we'd hide
      // legitimate non-armor drops the raider could still use (GH #59).
      if (unrankedArmorOnly && characterArmorType && item.armor_type) {
        if (item.armor_type !== characterArmorType) return false
      }
      // Prio'd-only filter: hide items where the active character isn't the
      // primary or secondary recipient. GH #91 — companion toggle to the
      // P / S badges so officers can quickly narrow to "what I'm actually
      // on the hook for."
      if (unrankedPrioOnly) {
        if (item.character_spec_type !== 'primary' && item.character_spec_type !== 'secondary') return false
      }
      return true
    })
  }, [unrankedItemsAll, unrankedSlotFilter, unrankedDifficulty, unrankedSpecOnly, unrankedArmorOnly, unrankedPrioOnly, characterPrimaryStat, characterArmorType])

  const isUnrankedFiltered =
    unrankedSlotFilter !== 'all' || unrankedDifficulty !== 'all' || unrankedSpecOnly || unrankedArmorOnly || unrankedPrioOnly

  // Group unranked items by boss for display
  const unrankedByBoss = useMemo(() => {
    const byBoss: Record<string, LootItem[]> = {}
    unrankedItems.forEach(item => {
      const boss = normalizeBossName(item.boss_name || 'Unknown')
      if (!byBoss[boss]) {
        byBoss[boss] = []
      }
      byBoss[boss].push(item)
    })
    return byBoss
  }, [unrankedItems])

  // Group unranked items by slot for the alternate view (Onnias's ask).
  const unrankedBySlot = useMemo(() => {
    const bySlot: Record<string, LootItem[]> = {}
    unrankedItems.forEach(item => {
      const slot = item.item_slot || 'Other'
      if (!bySlot[slot]) bySlot[slot] = []
      bySlot[slot].push(item)
    })
    return bySlot
  }, [unrankedItems])

  const slotGroupOrder = useMemo(() => {
    const present = Object.keys(unrankedBySlot)
    const ordered = SLOT_ORDER.filter(s => present.includes(s))
    const extras = present.filter(s => !SLOT_ORDER.includes(s)).sort()
    return [...ordered, ...extras]
  }, [unrankedBySlot])

  // PERFORMANCE: Create Map for O(1) item lookups instead of O(n) .find() calls.
  // Uses bracket14Items (not all lootItems) so validation only counts items visible in brackets 1-4.
  // Rankings can reference items no longer in bracket14Items (e.g., allocation changed after save),
  // which appear as empty "Select item" in the UI but would cause phantom validation errors.
  const bracket14ItemsById = useMemo(() => {
    return new Map(bracket14Items.map(item => [item.id, item]))
  }, [bracket14Items])

  // Bracket validation
  type BracketValidation = {
    bracketName: string
    allocationPoints: number
    maxPoints: number
    ranks: number[]
    violations: string[]
    itemErrors: ItemError[]
  }

  const bracketValidations = useMemo((): BracketValidation[] => {
    const brackets: BracketValidation[] = [
      { bracketName: 'Bracket 1 (50-48)', allocationPoints: 0, maxPoints: bracketLimits.maxAllocationPoints ?? 3, ranks: [50, 49, 48], violations: [], itemErrors: [] },
      { bracketName: 'Bracket 2 (47-45)', allocationPoints: 0, maxPoints: bracketLimits.maxAllocationPoints ?? 3, ranks: [47, 46, 45], violations: [], itemErrors: [] },
      { bracketName: 'Bracket 3 (44-42)', allocationPoints: 0, maxPoints: bracketLimits.maxAllocationPoints ?? 3, ranks: [44, 43, 42], violations: [], itemErrors: [] },
      { bracketName: 'Bracket 4 (41-39)', allocationPoints: 0, maxPoints: bracketLimits.maxAllocationPoints ?? 3, ranks: [41, 40, 39], violations: [], itemErrors: [] },
    ]

    brackets.forEach(bracket => {
      const itemTypesInBracket: Record<string, { count: number; items: Array<{ rank: number; slot: 1 | 2; itemId: string }> }> = {}
      const itemSlotsInBracket: Record<string, { count: number; items: Array<{ rank: number; slot: 1 | 2; itemId: string }> }> = {}
      const allocationItems: Array<{ rank: number; slot: 1 | 2; itemId: string; cost: number }> = []

      bracket.ranks.forEach(rank => {
        const item1Id = rankings[`${rank}-1`]
        const item2Id = rankings[`${rank}-2`]

        // Check slot 1
        // Use bracket14ItemsById so validation only counts items visible in brackets 1-4.
        // Rankings can reference items no longer in bracket14Items (e.g., allocation changed),
        // which appear as empty "Select item" in the UI but would cause phantom validation errors.
        if (item1Id) {
          const item = bracket14ItemsById.get(item1Id)
          if (item) {
            // Track allocation cost items
            const cost = item.allocation_cost || 0
            bracket.allocationPoints += cost
            if (cost > 0) {
              allocationItems.push({ rank, slot: 1, itemId: item1Id, cost })
            }

            // Track item types for duplicate detection (skip tokens — different tokens are distinct items)
            if (item.item_type && item.item_type !== 'Token') {
              if (!itemTypesInBracket[item.item_type]) {
                itemTypesInBracket[item.item_type] = { count: 0, items: [] }
              }
              itemTypesInBracket[item.item_type].count++
              itemTypesInBracket[item.item_type].items.push({ rank, slot: 1, itemId: item1Id })
            }

            // Track item slots for duplicate detection (if enabled)
            if (enforceSlotRestrictions && item.item_slot) {
              if (!itemSlotsInBracket[item.item_slot]) {
                itemSlotsInBracket[item.item_slot] = { count: 0, items: [] }
              }
              itemSlotsInBracket[item.item_slot].count++
              itemSlotsInBracket[item.item_slot].items.push({ rank, slot: 1, itemId: item1Id })
            }
          }
        }

        // Check slot 2
        if (item2Id) {
          const item = bracket14ItemsById.get(item2Id)
          if (item) {
            // Track allocation cost items
            const cost = item.allocation_cost || 0
            bracket.allocationPoints += cost
            if (cost > 0) {
              allocationItems.push({ rank, slot: 2, itemId: item2Id, cost })
            }

            // Track item types for duplicate detection (skip tokens — different tokens are distinct items)
            if (item.item_type && item.item_type !== 'Token') {
              if (!itemTypesInBracket[item.item_type]) {
                itemTypesInBracket[item.item_type] = { count: 0, items: [] }
              }
              itemTypesInBracket[item.item_type].count++
              itemTypesInBracket[item.item_type].items.push({ rank, slot: 2, itemId: item2Id })
            }

            // Track item slots for duplicate detection (if enabled)
            if (enforceSlotRestrictions && item.item_slot) {
              if (!itemSlotsInBracket[item.item_slot]) {
                itemSlotsInBracket[item.item_slot] = { count: 0, items: [] }
              }
              itemSlotsInBracket[item.item_slot].count++
              itemSlotsInBracket[item.item_slot].items.push({ rank, slot: 2, itemId: item2Id })
            }

            // Check if Reserved item has a companion
            if (item1Id) {
              const item1 = bracket14ItemsById.get(item1Id)
              if (item1?.classification === 'Reserved' || item.classification === 'Reserved') {
                bracket.violations.push(`Reserved items must be alone at rank ${rank}`)
                // Add errors to both slots
                bracket.itemErrors.push({
                  rank, slot: 1, itemId: item1Id,
                  errorType: 'reserved_companion',
                  message: 'Remove one item from this rank'
                })
                bracket.itemErrors.push({
                  rank, slot: 2, itemId: item2Id,
                  errorType: 'reserved_companion',
                  message: 'Remove one item from this rank'
                })
              }
            }
          }
        }
      })

      // Check allocation points and mark affected items
      if (bracket.allocationPoints > bracket.maxPoints) {
        bracket.violations.push(`Too many allocation points: ${bracket.allocationPoints}/${bracket.maxPoints}`)
        // Mark all items that contribute to allocation as errors
        allocationItems.forEach(item => {
          bracket.itemErrors.push({
            ...item,
            errorType: 'allocation',
            message: `Remove a Limited or Reserved item`
          })
        })
      }

      // Check for duplicate item types and mark affected items
      const maxCategory = bracketLimits.maxCategory ?? 1
      Object.entries(itemTypesInBracket).forEach(([type, data]) => {
        if (data.count > maxCategory) {
          bracket.violations.push(`Too many ${type} items (${data.count}/${maxCategory})`)
          data.items.forEach(item => {
            bracket.itemErrors.push({
              ...item,
              errorType: 'duplicate_type',
              message: `Change one ${type} item`
            })
          })
        }
      })

      // Check for duplicate item slots and mark affected items (if enforcement is enabled)
      if (enforceSlotRestrictions) {
        const maxTokens = bracketLimits.maxTokens ?? 1
        Object.entries(itemSlotsInBracket).forEach(([slot, data]) => {
          if (data.count > maxTokens) {
            bracket.violations.push(`Too many ${slot} items (${data.count}/${maxTokens})`)
            data.items.forEach(item => {
              bracket.itemErrors.push({
                ...item,
                errorType: 'duplicate_slot',
                message: `Change one ${slot} item`
              })
            })
          }
        })
      }
    })

    return brackets.filter(b => b.violations.length > 0 || b.allocationPoints > 0)
  }, [rankings, bracket14ItemsById, enforceSlotRestrictions, bracketLimits])
  const hasValidationErrors = bracketValidations.some(b => b.violations.length > 0)

  // A list can be submitted once it has items and clears the duplicate/bracket checks.
  const canSubmit = rankedCount > 0 && duplicateItems.length === 0 && !hasValidationErrors

  // The note goes out with the next submit of the list it was written for. A
  // submit that fails, or a closed dialog, keeps it.
  const noteListId = `${activeGuild?.id}|${activeCharacter?.id}|${viewingExpansionId}|${selectedPhase}`
  const [note, setNote] = useState<{ listId: string; text: string } | null>(null)
  const noteText = note?.listId === noteListId ? note.text : ''
  const [submitOpen, setSubmitOpen] = useState(false)
  // Right after a submit the loaded copy can still lack its sent date.
  const sentBefore = Boolean(submission?.submitted_at) || (submission?.status ?? 'draft') !== 'draft'

  const sendForReview = async () => {
    const listId = `${activeCharacter?.id}|${selectedPhase}`
    const firstTime =
      !submission?.submitted_at &&
      (!submission?.status || submission.status === 'draft') &&
      !sentThisVisit.current.has(listId)
    const result = await saveSubmission(true, { quietSuccess: firstTime, note: noteText })
    if (!result.ok) {
      // The raider can clear the note and send the list, and the note is only in the dialog.
      if (result.code !== SUBMISSION_NOTE_NOT_SAVED_CODE) setSubmitOpen(false)
      return
    }
    setSubmitOpen(false)
    setNote(null)
    sentThisVisit.current.add(listId)
    if (firstTime) setListSentOpen(true)
  }

  // Which of the two submit buttons was pressed, so only that one shows it is
  // sending while the other just waits.
  const [submitFrom, setSubmitFrom] = useState<'banner' | 'nudge'>('banner')

  // True when this list was submitted before but now sits as an unsubmitted draft,
  // usually because the raider edited an already-approved list (auto-save reverts it).
  const hasUnsubmittedChanges = originalStatus === 'draft' && !!submission?.submitted_at && rankedCount > 0

  // True when officers rejected the list and it's sitting there needing a revise +
  // resubmit. Pairs with hasUnsubmittedChanges to drive the resubmit nudge.
  const isRejectedAwaitingResubmit = submission?.status === 'rejected' && rankedCount > 0

  // Any state where the raider still needs to (re)submit so officers can act.
  const needsResubmitNudge = hasUnsubmittedChanges || isRejectedAwaitingResubmit

  // Get validation for a specific bracket by name
  const getBracketValidation = (bracketName: string) => {
    return bracketValidations.find(b => b.bracketName === bracketName)
  }

  // Get errors for a specific rank and slot
  const getSlotErrors = useCallback((rank: number, slot: 1 | 2): ItemError[] => {
    const allErrors: ItemError[] = []
    // Every copy of an item listed too many times is marked, like a bracket
    // error, so the raider can remove the copy they don't want (GH #594).
    // Same guard as duplicateItems: no catalog yet, no duplicate marks.
    const key = `${rank}-${slot}`
    if (lootItems.length > 0 && copyLimits.overLimitPositions.has(key)) {
      allErrors.push({
        rank, slot, itemId: rankings[key],
        errorType: 'duplicate_copy',
        message: 'Listed too many times. Remove one copy',
      })
    }
    bracketValidations.forEach(bracket => {
      bracket.itemErrors.forEach(error => {
        if (error.rank === rank && error.slot === slot) {
          allErrors.push(error)
        }
      })
    })
    return allErrors
  }, [bracketValidations, copyLimits, lootItems.length, rankings])

  // Group ranks by brackets (matching Google Sheet structure)
  const bracket1 = Array.from({ length: 3 }, (_, i) => 50 - i) // 50-48
  const bracket2 = Array.from({ length: 3 }, (_, i) => 47 - i) // 47-45
  const bracket3 = Array.from({ length: 3 }, (_, i) => 44 - i) // 44-42
  const bracket4 = Array.from({ length: 3 }, (_, i) => 41 - i) // 41-39
  const noBracket = Array.from({ length: 14 }, (_, i) => 38 - i) // 38-25
  const offSpec = Array.from({ length: 24 }, (_, i) => 24 - i) // 24-1

  // Drag and drop: PointerSensor requires 8px of movement before drag activates
  // so a normal click still opens the item picker. Keyboard sensor adds a11y.
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  )
  const [activeDragKey, setActiveDragKey] = useState<string | null>(null)
  const activeDragItem = useMemo(() => {
    if (!activeDragKey) return null
    // Unranked panel drag: id is `unranked:<itemId>`, look up directly.
    if (activeDragKey.startsWith('unranked:')) {
      const itemId = activeDragKey.slice('unranked:'.length)
      return lootItems.find(i => i.id === itemId) ?? null
    }
    // Inter-slot drag: id is `<rank>-<slot>`, look up via rankings.
    const itemId = rankings[activeDragKey]
    return itemId ? lootItems.find(i => i.id === itemId) ?? null : null
  }, [activeDragKey, rankings, lootItems])

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragKey(String(event.active.id))
  }, [])
  const handleDragCancel = useCallback((_event: DragCancelEvent) => {
    setActiveDragKey(null)
  }, [])
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    setActiveDragKey(null)
    const sourceKey = String(event.active.id)
    const targetKey = event.over ? String(event.over.id) : null
    if (!targetKey || sourceKey === targetKey) return

    // A locked rank cannot be dragged out of or onto (the cells are not
    // draggable or droppable either; this covers an unranked-panel drop).
    if (lockedPositions[sourceKey] || lockedPositions[targetKey]) return

    const poolForRank = (rank: number) =>
      rank >= 39 ? bracket14Items : rank >= 25 ? noBracketItems : offSpecItems

    // Unranked → rank: dropping an item from the Unranked panel onto a rank
    // slot ranks it directly (GH #74). Validate against the target bracket
    // pool the same way the inter-slot drag does (GH #79), then route through
    // handleItemSelect so the rank/replace path stays a single call.
    if (sourceKey.startsWith('unranked:')) {
      const itemId = sourceKey.slice('unranked:'.length)
      const [rankStr, slotStr] = targetKey.split('-')
      const targetRank = parseInt(rankStr, 10)
      const targetSlot = parseInt(slotStr, 10)
      if (!Number.isFinite(targetRank) || !Number.isFinite(targetSlot)) return

      if (!poolForRank(targetRank).some(i => i.id === itemId)) {
        const item = offSpecItems.find(i => i.id === itemId)
        showNotification('error', item
          ? `${item.name} can't go there, it's prio'd to other classes for that bracket.`
          : `That item isn't allowed in that bracket.`)
        return
      }
      handleItemSelect(targetRank, targetSlot, itemId)
      return
    }

    // Block cross-bracket drags into a section whose pool doesn't include
    // the item — e.g. Off-spec → No Bracket on an item allocated to other
    // classes' prio. Without this check, moveRanking happily updates the
    // rankings state but the bracket's SearchableItemSelect can't resolve
    // the id and renders an empty slot (GH #79). The data-recovery fallback
    // covers items that already got stuck; this prevention covers new drags.
    const sourceRank = parseInt(sourceKey.split('-')[0], 10)
    const targetRank = parseInt(targetKey.split('-')[0], 10)
    const sourceItemId = rankings[sourceKey]
    const targetItemId = rankings[targetKey]

    const invalidId =
      (sourceItemId && !poolForRank(targetRank).some(i => i.id === sourceItemId) && sourceItemId) ||
      // Swap case: target item moves to source position; validate that direction too.
      (targetItemId && !poolForRank(sourceRank).some(i => i.id === targetItemId) && targetItemId) ||
      null
    if (invalidId) {
      const item = offSpecItems.find(i => i.id === invalidId)
      showNotification('error', item
        ? `${item.name} can't go there, it's prio'd to other classes for that bracket.`
        : `That item isn't allowed in that bracket.`)
      return
    }

    moveRanking(sourceKey, targetKey)
  }, [moveRanking, handleItemSelect, rankings, lockedPositions, bracket14Items, noBracketItems, offSpecItems, showNotification])

  return (
    <ExpansionGuard serverHeading={serverHeading} fallback={<LootListPageSkeleton />}>
      <DndContext
        sensors={dndSensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
        // dnd-kit's default auto-scroll trigger zone is 20% of the viewport,
        // which on tall screens kicks in several rows above the bottom and
        // feels grabby (GH #77). Tighten the vertical zone to 8% and disable
        // horizontal auto-scroll — the loot list doesn't scroll sideways.
        autoScroll={{ threshold: { x: 0, y: 0.08 } }}
      >
      <div className="font-poppins">
        {/* Header - heading may be server-rendered for LCP; subtitle stays client-driven */}
        <div className="p-4 sm:p-6 lg:p-8 pb-1.5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              {activeCharacter ? (
                <Heading level={1} emblem="quill">
                  Loot Lists for <span style={{ color: classTextColor(activeCharacter.class?.color_hex) }}>{activeCharacter.name}</span>
                </Heading>
              ) : (
                serverHeading ?? <Heading level={1} emblem="quill">Loot Lists</Heading>
              )}
              {/* Until the phases are in, a line the subtitle's size holds its place. */}
              {isLoading && !hasNoRaidTiers ? (
                <SkeletonText className="text-base mt-1 w-72 max-w-full" />
              ) : (
              <p className="text-muted-foreground mt-1 text-base">
                {!hasNoRaidTiers && (() => {
                  const group = resolvedGroups.find(g => g.canonicalPhase === selectedPhase)
                  const label = group ? getPhaseGroupShortLabel(group).replace(/^P/, 'Phase ').replace(/\+P/g, '+') : `Phase ${selectedPhase}`
                  return `Rank your preferred items for ${label}${phaseTiers.length > 0 ? ` (${phaseTiers.map(t => t.name).join(', ')})` : ''}`
                })()}
                {viewingExpansionId && guildGame !== 'forever' && (
                  <span className="ml-2 px-3 py-1 bg-blue-950/50 border border-blue-600/50 text-blue-300 text-xs font-medium rounded-full">
                    Viewing Past: {getExpansionDisplayName(guildExpansions.find(e => e.expansion_id === viewingExpansionId)?.expansion_name)}
                  </span>
                )}
              </p>
              )}
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Expansion Selector - Dropdown */}
              {guildGame !== 'forever' && guildExpansions.length > 1 && (
                <Select
                  variant="rounded"
                  aria-label="Expansion"
                  value={viewingExpansionId || guildExpansions.find(e => e.is_current)?.expansion_id || ''}
                  onChange={(e) => {
                    const expansion = guildExpansions.find(exp => exp.expansion_id === e.target.value)
                    setViewingExpansion(expansion?.is_current ? null : e.target.value)
                  }}
                >
                  {guildExpansions.map((expansion) => (
                    <option key={expansion.expansion_id} value={expansion.expansion_id}>
                      {getExpansionDisplayName(expansion.expansion_name)}{expansion.is_current ? ' ★' : ''}
                    </option>
                  ))}
                </Select>
              )}
              {/* How to Rank Button. The guide explains the 50-level editor, which a
                  Discovery group does not see, so the picker page leaves it out. */}
              {!pickerMode && (
                <Button variant="outline" onClick={() => setShowInstructionsModal(true)}>
                  <HugeiconsIcon icon={InformationCircleIcon} size={18} />
                  <span className="hidden sm:inline">How to rank</span>
                  <span className="sm:hidden">Info</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        <SetYourFiveLinkEntry onBlockingChange={setLinkBlocking} />

        {linkBlocking ? null : hasNoRaidTiers ? (
          <div className="px-4 sm:px-6 lg:px-8 pt-2">
            <NoRaidsEmptyState size="lg" game={guildGame} />
          </div>
        ) : (
        <>
        {/* Phase tabs and status banner, pinned together from the sm breakpoint up. Not pinned on a
            phone: with an officer note and the resubmit block it left as little as 127px to edit in. */}
        <div className="sm:sticky sm:top-0 z-20 bg-background">
        {isLoading ? (
          <div className="px-4 sm:px-6 lg:px-8 py-1.5">
            <TierTabsSkeleton />
          </div>
        ) : phases.length > 0 && (
          <div className="px-4 sm:px-6 lg:px-8 py-1.5">
            {/* Mobile: Dropdown selector */}
            <div className="sm:hidden">
              <Select
                variant="rounded"
                size="sm"
                value={selectedPhase ?? ''}
                aria-label="Phase"
                onChange={(e) => setSelectedPhase(parseInt(e.target.value))}
              >
                {resolvedGroups.map((group) => {
                  const status = phaseSubmissionStatuses[group.canonicalPhase]
                  const statusEmoji = status?.status === 'approved' ? ' ✓' :
                                      status?.status === 'pending' ? ' ⏳' :
                                      status?.status === 'needs_revision' ? ' ⚠' :
                                      status?.status === 'rejected' ? ' ✗' : ''
                  const phaseSet = new Set(group.phases)
                  const tiersInGroup = raidTiers.filter(t => t.phase != null && phaseSet.has(t.phase))
                  const activeTiersInGroup = tiersInGroup.filter(t => t.is_guild_active !== false)
                  const hasActiveTier = tiersInGroup.some(t => t.is_guild_active)
                  const raidNames = activeTiersInGroup.map(t => getRaidShorthand(t.name)).join(', ')
                  return (
                    <option key={group.canonicalPhase} value={group.canonicalPhase}>
                      {getPhaseGroupShortLabel(group)} {raidNames}{hasActiveTier ? ' ★' : ''}{statusEmoji}
                    </option>
                  )
                })}
              </Select>
            </div>
            {/* Desktop: Horizontal scroll tabs */}
            <div className="hidden sm:block">
              <HorizontalScroll>
                <div className="flex gap-2">
                  {resolvedGroups.map((group) => {
                    const status = phaseSubmissionStatuses[group.canonicalPhase]
                    const hasSubmission = !!status
                    const statusColor = hasSubmission
                      ? status.status === 'approved'
                        ? 'text-success'
                        : status.status === 'pending'
                        ? 'text-warning'
                        : status.status === 'needs_revision'
                        ? 'text-warning'
                        : status.status === 'rejected'
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                      : ''
                    const phaseSet = new Set(group.phases)
                    const tiersInGroup = raidTiers.filter(t => t.phase != null && phaseSet.has(t.phase))
                    const activeTiersInGroup = tiersInGroup.filter(t => t.is_guild_active !== false)
                    const hasActiveTier = tiersInGroup.some(t => t.is_guild_active)
                    const raidNames = activeTiersInGroup.map(t => getRaidShorthand(t.name)).join(', ')

                    // Get the first active tier for the icon, or first tier if none active
                    const iconTier = activeTiersInGroup[0] || tiersInGroup[0]

                    return (
                      <Button
                        key={group.canonicalPhase}
                        variant={selectedPhase === group.canonicalPhase ? 'selected' : 'outline'}
                        aria-pressed={selectedPhase === group.canonicalPhase}
                        onClick={() => setSelectedPhase(group.canonicalPhase)}
                        className="px-4 py-2.5 rounded-[40px] whitespace-nowrap text-13 font-medium"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-11 font-bold ${
                            selectedPhase === group.canonicalPhase
                              ? 'bg-foreground text-background'
                              : 'bg-foreground/10 text-foreground-secondary'
                          }`}>{getPhaseGroupShortLabel(group)}</span>
                          {iconTier && (
                            <img
                              src={getRaidIcon(iconTier.name, guildGame)}
                              alt=""
                              className="w-5 h-5 rounded border border-border/50"
                            />
                          )}
                          <span>{raidNames}</span>

                          {hasSubmission && (
                            <span className={statusColor}>
                              {status.status === 'approved' ? <CheckFilledIcon size={14} /> :
                               status.status === 'pending' ? <ClockFilledIcon size={14} /> :
                               status.status === 'needs_revision' ? <AlertFilledIcon size={14} /> :
                               status.status === 'rejected' ? <CancelFilledIcon size={14} /> :
                               <span className="w-2 h-2 rounded-full bg-current inline-block" />}
                            </span>
                          )}
                        </div>
                      </Button>
                    )
                  })}
                </div>
              </HorizontalScroll>
            </div>
          </div>
        )}

        {/* Status Banner skeleton - reserves space during loading to prevent CLS (initial load only) */}
        {(isLoading || isContentLoading) && !hasLoadedOnce.current && <LootListStatusBannerSkeleton />}
        {/* Status Banner - inside sticky header */}
        {!pickerMode && !loadFailed && !isLoading && !isContentLoading && selectedPhase !== null && (
          <div className="px-4 sm:px-6 lg:px-8 pb-2">
            <div className={`rounded-xl p-4 sm:p-6 border ${submission ? getStatusColor(submission.status) : getStatusColor('draft')}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {/* Show first active tier's raid icon, or first tier if none active */}
                  {phaseTiers.length > 0 && (
                    <img
                      src={getRaidIcon(phaseTiers.find(t => t.is_guild_active)?.name || phaseTiers[0]?.name || '', guildGame)}
                      alt=""
                      className="w-10 h-10 rounded-lg border-2 border-border/50 shadow-md"
                    />
                  )}
                  <div>
                    <h2 className="font-semibold text-lg text-foreground">
                      {(() => {
                        const group = resolvedGroups.find(g => g.canonicalPhase === selectedPhase)
                        return group ? getPhaseGroupShortLabel(group).replace(/^P/, 'Phase ').replace(/\+P/g, '+') : `Phase ${selectedPhase}`
                      })()}
                      {phaseTiers.length > 0 && (
                        <span className="font-normal text-muted-foreground text-sm ml-2">
                          ({phaseTiers.filter(t => t.is_guild_active).map(t => t.name).join(', ') || 'No active raids'})
                        </span>
                      )}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {submission ? getStatusLabel(submission.status) : 'Draft'}
                      {submission?.submitted_at && (
                        <span> · Submitted {new Date(submission.submitted_at).toLocaleDateString()}</span>
                      )}
                      {phaseDeadline && !isPastDeadline() && (
                        <span> · Due {new Date(phaseDeadline).toLocaleString()}</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  {/* Its own line on a phone, so the buttons stay put while the save state changes. */}
                  <div className="flex min-h-6 w-full items-center gap-2 text-sm sm:w-auto sm:flex-col sm:items-end sm:gap-0">
                    <span className="text-foreground-secondary">{rankedCount} {rankedCount === 1 ? 'item' : 'items'} ranked</span>
                    <DraftSaveStatus
                      save={draftSave ?? null}
                      unsaved={hasChanges}
                      isDraft={originalStatus === 'draft'}
                      onRetry={retryDraftSave}
                    />
                  </div>
                  {/* More Menu Dropdown */}
                  <div className="relative" ref={moreMenuRef}>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowMoreMenu(!showMoreMenu)}
                      className="w-10 h-10"
                      aria-label="More actions"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                        <circle cx="5" cy="12" r="2" />
                        <circle cx="12" cy="12" r="2" />
                        <circle cx="19" cy="12" r="2" />
                      </svg>
                    </Button>
                    {showMoreMenu && (
                      <Card className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-48 shadow-lg z-50 overflow-hidden">
                        <Button
                          variant="ghost"
                          className="w-full justify-start !rounded-none"
                          onClick={() => {
                            setShowUnrankedPanel(!showUnrankedPanel)
                            setShowMoreMenu(false)
                          }}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          Show {unrankedItems.length} unranked
                        </Button>
                        {rankedCount > 0 && (
                          <Button
                            variant="destructive-ghost"
                            className="w-full justify-start !rounded-none"
                            onClick={() => {
                              handleClearList()
                              setShowMoreMenu(false)
                            }}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                            Clear list
                          </Button>
                        )}
                      </Card>
                    )}
                  </div>
                  {/* Approved + not editing: show Edit list button */}
                  {originalStatus === 'approved' && !hasChanges && !isEditing ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        confirm({
                          title: 'Editing drops this list back to a draft',
                          description: "This list is approved. As soon as you change it, it returns to a draft and officers stop seeing it until you resubmit.",
                          confirmLabel: 'Edit list',
                          cancelLabel: 'Leave it approved',
                          variant: 'default',
                          onConfirm: () => setIsEditing(true),
                        })
                      }}
                    >
                      Edit list
                    </Button>
                  ) : (
                    <>
                      {/* Import BIS Button - hidden when list is approved */}
                      {originalStatus !== 'approved' && (
                        <Button
                          variant="outline"
                          onClick={() => setShowBisImportModal(true)}
                        >
                          {guildGame === 'forever' ? 'Paste BiS list' : 'Import BIS'}
                        </Button>
                      )}
                      {/* Submit for Review / Done editing Button */}
                      {isEditing && !hasChanges ? (
                        <Button onClick={() => setIsEditing(false)}>
                          Done editing
                        </Button>
                      ) : (
                        <Button
                          onClick={() => { setSubmitFrom('banner'); setSubmitOpen(true) }}
                          disabled={
                            !canSubmit ||
                            isSaving ||
                            (!hasChanges && (originalStatus === 'approved' || originalStatus === 'pending'))
                          }
                          loading={isSaving && submitFrom === 'banner'}
                        >
                          {(hasChanges && (originalStatus === 'approved' || originalStatus === 'pending')) || hasUnsubmittedChanges ? 'Resubmit for review' : 'Submit for review'}
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
              {submission?.status === 'approved' && submission?.change_rejected_at ? (
                <Alert variant="destructive" className="mt-3 flex items-start gap-2">
                  <AlertFilledIcon size={16} className="mt-0.5 shrink-0" />
                  <AlertDescription>
                    <span className="font-semibold">Your recent changes were rejected.</span>{' '}
                    Your last approved list is still active.
                    {submission.review_notes ? <> Reason: {submission.review_notes}</> : null}{' '}
                    Edit your list and resubmit to try again.
                  </AlertDescription>
                </Alert>
              ) : submission?.review_notes ? (
                <div className="mt-3 p-4 bg-black/[0.06] dark:bg-black/20 rounded-xl">
                  <p className="text-sm"><strong>Officer Notes:</strong> {submission.review_notes}</p>
                </div>
              ) : null}
            </div>
          </div>
        )}
        {/* Resubmit nudge: the list was submitted before but an edit reverted it
            to a draft, or officers rejected it. Either way officers can't act
            until the raider resubmits. */}
        {!pickerMode && !isLoading && !isContentLoading && needsResubmitNudge && (
          <div className="px-4 sm:px-6 lg:px-8 pb-2">
            <div className="bg-warning/10 border border-warning/30 rounded-xl px-4 py-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-warning text-12 font-bold leading-none text-warning-foreground">!</span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isRejectedAwaitingResubmit ? 'Sent back for changes' : 'Not submitted'}
                    </p>
                    <p className="text-sm text-foreground-secondary text-pretty">
                      {isRejectedAwaitingResubmit
                        ? 'Officers sent this list back. Make the changes they asked for, then resubmit so they can review it again.'
                        : "You've changed this list since you last submitted it. Officers can't see these changes until you resubmit."}
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => { setSubmitFrom('nudge'); setSubmitOpen(true) }}
                  disabled={!canSubmit || isSaving}
                  loading={isSaving && submitFrom === 'nudge'}
                  className="shrink-0"
                >
                  Resubmit for review
                </Button>
              </div>
            </div>
          </div>
        )}
        </div>

        {/* Deadline Warning - outside flex container so it matches status banner width */}
        <div
          className="grid transition-[grid-template-rows] duration-300 ease-in-out"
          style={{ gridTemplateRows: !isLoading && !isContentLoading && phaseDeadline && isPastDeadline() ? '1fr' : '0fr' }}
        >
          {/* Closed, it is only zero height: inert keeps it from being read out or tabbed into. */}
          <div className="overflow-hidden" inert={!(!isLoading && !isContentLoading && phaseDeadline && isPastDeadline())}>
            <div className="px-4 sm:px-6 lg:px-8 pb-2">
              <div className="bg-warning/10 border border-warning/30 rounded-xl px-4 py-3 text-foreground">
                <div className="flex items-center gap-2.5">
                  <ClockFilledIcon size={16} className="shrink-0 text-foreground-secondary" />
                  <p className="text-sm">
                    Deadline for Phase {selectedPhase} passed {phaseDeadline ? new Date(phaseDeadline).toLocaleDateString() : ''}. Changes will require officer approval.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Duplicate Warning - outside flex container so sidebar aligns with brackets */}
        {!pickerMode && !isLoading && !isContentLoading && (
        <div
          className="grid transition-[grid-template-rows] duration-300 ease-in-out px-4 sm:px-6 lg:px-8"
          style={{ gridTemplateRows: duplicateItems.length > 0 ? '1fr' : '0fr' }}
        >
          <div className="overflow-hidden" inert={duplicateItems.length === 0}>
            <div className="pb-4">
              <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-4 text-sm text-foreground">
                <strong>On your list too many times: {duplicateNames || 'some items'}.</strong> Remove the extra copies to submit. Most items can appear once, even if more than one boss drops them. Rings, trinkets and one-handed weapons that aren&apos;t Unique can appear twice. A token can appear once for each gear slot it turns into (twice for Qiraji Bindings), plus the same again in Off-spec.
              </div>
            </div>
          </div>
        </div>
        )}

        {/* First-time guidance - outside flex container so sidebar aligns with brackets */}
        {!pickerMode && !loadFailed && !isLoading && !isContentLoading && Object.keys(rankings).length === 0 && (
          <div className="px-4 sm:px-6 lg:px-8 pb-4">
            <Card className="px-4 py-3">
              <p className="text-sm text-foreground-secondary">
                <span className="text-foreground font-medium">Click any empty slot</span> to pick an item, rank from 50 (highest) to 1, then hit Submit for officer review.
              </p>
              {guildGame === 'forever' && (
                <p className="mt-1 text-sm text-foreground-secondary">
                  Already have a BiS list?{' '}
                  <button
                    type="button"
                    onClick={() => setShowBisImportModal(true)}
                    className="font-medium text-accent hover:underline"
                  >
                    Paste it
                  </button>{' '}
                  and we fill your ranks from it.
                </p>
              )}
            </Card>
          </div>
        )}

        {/* Main Content - Flex container for loot list and sidebar */}
        <div className={`flex items-start px-4 sm:px-6 lg:px-8 pt-1.5 pb-6 ${showUnrankedPanel ? 'gap-6' : ''}`}>
        {/* Loot List Content */}
        <div className={`flex-1 min-w-0 space-y-6 transition-all duration-300 ${showUnrankedPanel ? 'pr-0' : ''}`}>
        {/* Discovery groups get the picker, which brings its own loading skeleton.
            Otherwise: content loading state (initial load only, phase switches
            keep showing previous content). */}
        {pickerMode ? (
          <>
            <SegmentedControl options={PICKER_VIEWS} value={pickerView} onChange={setPickerView} />
            {/* Hidden, not unmounted, so looking at the loot keeps the open sheet and
                the last save's outcome. */}
            <div hidden={pickerView !== 'needs'}>
              {/* The key drops the picker's local edits when the character, their spec
                  (a new spec means a new default) or the phase changes. */}
              <NeedPicker key={`${activeCharacter?.id ?? ''}:${activeCharacter?.spec_id ?? ''}:${selectedPhase ?? ''}`} />
            </div>
            {pickerView === 'loot' && <RaidLootView tierNames={activeRaidNames} />}
          </>
        ) : (isLoading || isContentLoading) && !hasLoadedOnce.current ? (
          <LoadingRegion label="Loading your loot list">
            <LootListContentSkeleton />
          </LoadingRegion>
        ) : loadFailed ? (
          // An empty editor here would look like an empty list and invite a save over the real one.
          <ErrorState message={LIST_LOAD_ERROR} onRetry={refreshData} variant="card" size="lg" />
        ) : (
        <div className={`space-y-4 transition-opacity duration-200 ${contentReady ? 'opacity-100' : 'opacity-0'}`}>

        {/* Bracket Sections */}
        {([
          {
            name: 'Bracket 1 (50-48)',
            headerBgClass: 'bg-red-500/10',
            borderColorClass: 'border-l-red-800/60',
            tooltipContent: 'Highest priority tier. Reserved and Limited items here cost allocation points. Max 3 points per bracket.',
            showAllocationPoints: true,
            ranks: bracket1,
            lootItems: bracket14Items,
            disabledItems: mainSpecDisabledItems,
          },
          {
            name: 'Bracket 2 (47-45)',
            headerBgClass: 'bg-orange-500/10',
            borderColorClass: 'border-l-orange-800/60',
            tooltipContent: 'Second priority tier. Same allocation point rules as Bracket 1.',
            showAllocationPoints: true,
            ranks: bracket2,
            lootItems: bracket14Items,
            disabledItems: mainSpecDisabledItems,
          },
          {
            name: 'Bracket 3 (44-42)',
            headerBgClass: 'bg-yellow-500/10',
            borderColorClass: 'border-l-yellow-800/60',
            tooltipContent: 'Third priority tier. Same allocation point rules as Brackets 1-2.',
            showAllocationPoints: true,
            ranks: bracket3,
            lootItems: bracket14Items,
            disabledItems: mainSpecDisabledItems,
          },
          {
            name: 'Bracket 4 (41-39)',
            headerBgClass: 'bg-amber-500/10',
            borderColorClass: 'border-l-amber-800/60',
            tooltipContent: 'Fourth priority tier. Same allocation point rules as Brackets 1-3.',
            showAllocationPoints: true,
            ranks: bracket4,
            lootItems: bracket14Items,
            disabledItems: mainSpecDisabledItems,
          },
          {
            name: 'No bracket (38-25) - Main-spec',
            headerBgClass: 'bg-green-500/10',
            borderColorClass: 'border-l-green-800/60',
            tooltipContent: 'Standard priority list with no allocation point limits. Items here are still main-spec priority.',
            subtitle: 'Still main-spec priority',
            ranks: noBracket,
            lootItems: noBracketItems,
            disabledItems: mainSpecDisabledItems,
          },
          {
            name: 'Off-spec (24-1)',
            headerBgClass: 'bg-blue-500/10',
            borderColorClass: 'border-l-blue-800/60',
            tooltipContent: 'Items for your secondary spec or role. Lower priority than main-spec.',
            subtitle: 'Items for your secondary spec or role',
            ranks: offSpec,
            lootItems: offSpecItems,
            disabledItems: offSpecDisabledItems,
          },
        ] as const).map((bracket) => (
          <BracketSection
            key={bracket.name}
            name={bracket.name}
            headerBgClass={bracket.headerBgClass}
            borderColorClass={bracket.borderColorClass}
            tooltipContent={bracket.tooltipContent}
            subtitle={'subtitle' in bracket ? bracket.subtitle : undefined}
            showAllocationPoints={'showAllocationPoints' in bracket ? bracket.showAllocationPoints : false}
            // Bracket rules (Reserved-alone, allocation cap, etc.) only apply to
            // Brackets 1-4 — the engine skips them for No Bracket / Off-spec.
            // showAllocationPoints already identifies those zones cleanly.
            enforceReservedAlone={'showAllocationPoints' in bracket ? bracket.showAllocationPoints : false}
            ranks={bracket.ranks}
            lootItems={bracket.lootItems}
            // Broadest pool of items the character can equip — used to resolve
            // the selected item id when it isn't in the bracket-filtered pool
            // (e.g. a cross-bracket drag stuck an item here). GH #79.
            allLootItems={offSpecItems}
            disabledItems={bracket.disabledItems}
            rankings={rankings}
            onItemSelect={handleItemSelect}
            getSlotErrors={getSlotErrors}
            ownedWowheadIds={equippedWowheadIds}
            isApproved={originalStatus === 'approved' && !hasChanges && !isEditing}
            onRemoveItem={handleRemoveApprovedItem}
            removingItemId={removingItemId}
            removedRankings={removedRankings}
            onRestoreItem={handleRestoreItem}
            lockedPositions={lockedPositions}
            outOfPrioPositions={outOfPrioPositions}
            wonPositions={wonPositions}
            validation={getBracketValidation(bracket.name)}
            maxAllocationPoints={bracketLimits.maxAllocationPoints}
            expandedErrors={expandedErrors}
            toggleErrorExpanded={toggleErrorExpanded}
            isCollapsed={collapsedBrackets.has(bracket.name)}
            onToggleCollapse={() => toggleBracketCollapsed(bracket.name)}
          />
        ))}

        {/* How to Rank Modal */}
        <Modal open={showInstructionsModal} onClose={() => setShowInstructionsModal(false)} size="lg">
          <ModalHeader emblem="loot-steps" onClose={() => setShowInstructionsModal(false)}>
            <ModalTitle>How to rank</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-5">
            {/* Overview */}
            <div>
              <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-2 block">Overview</Text>
              <Text size="sm" color="muted">
                Your list has <Text as="span" size="sm" weight="semibold" color="default">50 ranks</Text> (rank 50 = the item you want most). Each rank holds <Text as="span" size="sm" weight="semibold" color="default">2 items</Text>, and the ranks are split into 6 brackets.
              </Text>
            </div>

            {/* Bracket reference */}
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <Text size="sm" weight="semibold" color="secondary" as="span">Bracket reference</Text>
              </div>
              <div className="divide-y divide-border">
                {[
                  { name: 'Bracket 1', levels: '50, 49, 48', color: 'bg-red-500', note: null },
                  { name: 'Bracket 2', levels: '47, 46, 45', color: 'bg-accent', note: null },
                  { name: 'Bracket 3', levels: '44, 43, 42', color: 'bg-yellow-500', note: null },
                  { name: 'Bracket 4', levels: '41, 40, 39', color: 'bg-yellow-400', note: null },
                  { name: 'No Bracket', levels: '38 – 25', color: 'bg-success', note: 'Main-spec priority' },
                  { name: 'Off-spec', levels: '24 – 1', color: 'bg-info', note: 'Below main-spec' },
                ].map((bracket) => (
                  <div key={bracket.name} className="flex items-center gap-3 px-4 py-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${bracket.color} shrink-0`} />
                    <span className="text-sm font-semibold text-foreground w-24 shrink-0">{bracket.name}</span>
                    <span className="text-sm text-muted-foreground font-mono">{bracket.levels}</span>
                    {bracket.note && (
                      <span className="text-xs text-muted-foreground ml-auto">{bracket.note}</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-background-subtle border-t border-border flex items-center gap-3 flex-wrap">
                <Text as="span" size="sm" color="muted">Max 3 pts per bracket:</Text>
                <span className="flex items-center gap-1.5">
                  <ClassificationBadge classification="Reserved" compact /> <Text as="span" size="xs" color="muted">= 1 pt</Text>
                </span>
                <span className="flex items-center gap-1.5">
                  <ClassificationBadge classification="Limited" compact /> <Text as="span" size="xs" color="muted">= 1 pt</Text>
                </span>
                <span className="flex items-center gap-1.5">
                  <ClassificationBadge classification="Unlimited" compact /> <Text as="span" size="xs" color="muted">= 0 pts</Text>
                </span>
              </div>
            </Card>

            {/* Rules for Brackets 1-4 */}
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <Text size="sm" weight="semibold" color="secondary" as="span">Rules for Brackets 1-4</Text>
              </div>
              <div className="divide-y divide-border">
                {[
                  { num: 1, title: 'Allocation point limit', desc: 'Maximum 3 points per bracket. Reserved and Limited items cost 1 point each. Unlimited items cost 0.' },
                  { num: 2, title: 'Type restriction', desc: 'Only 1 item of a given type per bracket. No duplicate weapon types in the same bracket.' },
                  { num: 3, title: 'Reserved items', desc: 'Must be alone at its rank. It can\'t share the rank with another item.' },
                  { num: 4, title: 'Equal priority', desc: 'Both items at a rank have the same priority.' },
                  { num: 5, title: 'Listing an item twice', desc: 'Rings, trinkets and one-handed weapons that aren\'t Unique can be listed twice. A token can be listed once for each gear slot it turns into, plus the same again in Off-spec.' },
                  { num: 6, title: 'Off-spec ranks', desc: 'Filling these in is encouraged. It gives officers more options when an item drops.' },
                ].map((rule) => (
                  <div key={rule.num} className="flex items-start gap-3 px-4 py-3">
                    <span className="flex items-center justify-center w-5 h-5 rounded-md bg-accent/15 text-accent text-xs font-bold shrink-0 mt-0.5">
                      {rule.num}
                    </span>
                    <div>
                      <Text as="span" size="sm" weight="semibold">{rule.title}</Text>
                      <Text size="sm" color="muted" className="mt-0.5">{rule.desc}</Text>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Important notes */}
            <Alert variant="info">
              <AlertDescription>
                <Text as="span" size="sm" weight="semibold" className="block mb-2">Important notes</Text>
                <ul className="space-y-1.5 text-sm">
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0">&bull;</span>
                    <span>Each item can be listed once across all ranks, even if more than one boss drops it, except the items in rule 5.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0">&bull;</span>
                    <span>You can still win items in &quot;No Bracket&quot;. Other classes have priority on them.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0">&bull;</span>
                    <span className="text-destructive font-semibold">If your rank number is tied, you will roll</span>
                  </li>
                </ul>
              </AlertDescription>
            </Alert>
          </ModalBody>
        </Modal>

        {/* Confirm Modal */}
        {ConfirmDialog}

        <SubmitListDialog
          open={submitOpen}
          onClose={() => setSubmitOpen(false)}
          onSubmit={sendForReview}
          sentBefore={sentBefore}
          emptyColumn={emptyColumn}
          note={noteText}
          onNoteChange={(text) => setNote({ listId: noteListId, text })}
        />

        <ListSentMoment open={listSentOpen} onClose={() => setListSentOpen(false)} mode="ranked" />

        {/* BIS Import Modal — only mount once the user opens it, so the
            lazy-loaded chunk doesn't download on initial page load. */}
        {showBisImportModal && activeCharacter && guildGame === 'forever' && (
          <BisPasteModal
            onClose={() => setShowBisImportModal(false)}
            items={lootItems}
            rankedCount={rankedCount}
            onPreview={previewBisList}
            onApply={(newRankings, importedCount) => {
              if (!applyBisList(newRankings)) {
                showNotification('error', LIST_LOAD_ERROR)
                return
              }
              showNotification(
                'success',
                `${importedCount === 1 ? '1 item' : `${importedCount} items`} added. Check the order, then submit your list.`,
              )
            }}
          />
        )}
        {showBisImportModal && activeCharacter && guildGame !== 'forever' && (
          <BisImportModal
            isOpen={true}
            onClose={() => setShowBisImportModal(false)}
            characterId={activeCharacter.id}
            characterName={activeCharacter.name}
            hasGearImported={equippedWowheadIds.size > 0}
            gearItemCount={equippedWowheadIds.size}
            rankedCount={rankedCount}
            onImportBis={importBisItems}
            onGearImported={refreshGear}
            isImportingBis={isImportingBis}
          />
        )}
        </div>
        )}
        </div>

        {/* Unranked Items Sidebar */}
        <div
          // The closed panel only shrinks to nothing, so its controls have to leave the tab order too.
          inert={!showUnrankedPanel}
          className={`shrink-0 self-stretch transition-all duration-300 ease-out ${
            showUnrankedPanel ? 'w-80 opacity-100' : 'w-0 opacity-0 overflow-hidden'
          }`}
        >
          {/* Sticky offset clears the page's tabs+banner header above us (line
              1593, sticky top-14 sm:top-0 z-20). The earlier top-14/top-0
              landed the panel at the exact same anchor as the page header, so
              the panel's own h3 sat behind the page header (z-0 vs z-20) and
              "looked unpinned" — GH issue from 2026-05-29 thread. The new
              offset puts the panel header just below where the page header
              settles (approximate, but stable). */}
          <Card className="w-80 flex flex-col sticky top-[160px] sm:top-[120px] max-h-[calc(100vh-180px)] overflow-hidden">
            {/* Panel Header */}
            <div className="p-4 border-b border-border flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-foreground">Unranked items</h3>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {isUnrankedFiltered
                    ? `${unrankedItems.length} of ${unrankedItemsAll.length} ${unrankedItemsAll.length === 1 ? 'item' : 'items'}`
                    : `${unrankedItemsAll.length} ${unrankedItemsAll.length === 1 ? 'item' : 'items'} not on your list`}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowUnrankedPanel(false)}
                className="w-8 h-8"
                aria-label="Close panel"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </Button>
            </div>

            {/* Filter Toolbar - pinned to top of scroll area */}
            {unrankedItemsAll.length > 0 && (
              <div className="px-4 py-3 border-b border-border space-y-2 shrink-0 bg-background-elevated">
                <Select
                  variant="rounded"
                  size="sm"
                  value={unrankedSlotFilter}
                  onChange={(e) => setUnrankedSlotFilter(e.target.value)}
                  aria-label="Filter by slot"
                >
                  <option value="all">All slots</option>
                  {slotOptions.map(slot => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </Select>
                <div className="flex gap-1 p-0.5 rounded-md bg-muted/40">
                  {(['boss', 'slot'] as const).map(view => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setUnrankedView(view)}
                      className={`flex-1 px-2 py-1 text-11 font-medium rounded transition-colors ${
                        unrankedView === view
                          ? 'bg-background-elevated text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      By {view}
                    </button>
                  ))}
                </div>
                {hasHeroicItems && (
                  <div className="flex gap-1 p-0.5 rounded-md bg-muted/40">
                    {(['all', 'normal', 'heroic'] as const).map(diff => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setUnrankedDifficulty(diff)}
                        className={`flex-1 px-2 py-1 text-11 font-medium rounded transition-colors capitalize ${
                          unrankedDifficulty === diff
                            ? 'bg-background-elevated text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                )}
                {hasPrimaryStatData && characterPrimaryStat && (
                  <button
                    type="button"
                    onClick={() => setUnrankedSpecOnly(v => !v)}
                    className={`w-full px-3 py-1.5 text-11 font-medium rounded-md border transition-colors ${
                      unrankedSpecOnly
                        ? 'bg-foreground/10 border-foreground/50 text-foreground'
                        : 'bg-muted/40 border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                    title={`Hide gear with the wrong primary stat (your spec: ${characterPrimaryStat})`}
                  >
                    {unrankedSpecOnly ? `Showing ${characterPrimaryStat} only` : `Match my spec (${characterPrimaryStat})`}
                  </button>
                )}
                {hasArmorTypeData && characterArmorType && (
                  <button
                    type="button"
                    onClick={() => setUnrankedArmorOnly(v => !v)}
                    className={`w-full px-3 py-1.5 text-11 font-medium rounded-md border transition-colors ${
                      unrankedArmorOnly
                        ? 'bg-foreground/10 border-foreground/50 text-foreground'
                        : 'bg-muted/40 border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                    title={`Hide armor of the wrong type (your class wears ${characterArmorType}). Weapons, trinkets and jewelry still show.`}
                  >
                    {unrankedArmorOnly ? `Showing ${characterArmorType} only` : `Match my armor (${characterArmorType})`}
                  </button>
                )}
                {hasPrioData && (
                  <button
                    type="button"
                    onClick={() => setUnrankedPrioOnly(v => !v)}
                    className={`w-full px-3 py-1.5 text-11 font-medium rounded-md border transition-colors ${
                      unrankedPrioOnly
                        ? 'bg-foreground/10 border-foreground/50 text-foreground'
                        : 'bg-muted/40 border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                    title="Show only items where your spec is the primary or secondary recipient (matches the P / S badges)"
                  >
                    {unrankedPrioOnly ? 'Showing my prio only' : 'Match my prio'}
                  </button>
                )}
              </div>
            )}

            {/* Panel Content - Scrollable. overflow-x-hidden ensures wide
                item names truncate inside the panel rather than bleeding
                past the right edge. */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0">
              {unrankedItemsAll.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-muted-foreground text-sm">All items are ranked</p>
                </div>
              ) : unrankedItems.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-muted-foreground text-sm">No items match these filters</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setUnrankedSlotFilter('all')
                      setUnrankedDifficulty('all')
                      setUnrankedSpecOnly(false)
                      setUnrankedArmorOnly(false)
                      setUnrankedPrioOnly(false)
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              ) : unrankedView === 'slot' ? (
                slotGroupOrder.map(slot => (
                  <div key={slot}>
                    <div className="px-4 py-2 bg-muted border-b border-border sticky top-0 z-10">
                      <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                        {slot}
                        <span className="ml-2 text-muted-foreground tabular-nums">{unrankedBySlot[slot].length}</span>
                      </p>
                    </div>
                    <div>
                      {unrankedBySlot[slot].map(item => (
                        <UnrankedDraggable key={item.id} itemId={item.id}>
                          <div className="px-4 py-3 hover:bg-muted/50 transition-colors border-b border-border/30 overflow-hidden">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="flex-1 min-w-0 overflow-hidden">
                                <ItemLink name={item.name} wowheadId={item.wowhead_id} clickable={true} />
                              </span>
                              {/* "What I'm prio'd on" indicator (GH #91). Sits next
                                  to the classification badge so officers' spec
                                  assignment is visible at a glance without
                                  opening the item. */}
                              {item.character_spec_type === 'primary' && (
                                <span
                                  className="flex-shrink-0 inline-flex items-center px-1.5 text-11 font-semibold rounded-full border bg-accent/15 text-accent border-accent/30"
                                  title="Your spec is the primary recipient for this item"
                                >
                                  P
                                </span>
                              )}
                              {item.character_spec_type === 'secondary' && (
                                <span
                                  className="flex-shrink-0 inline-flex items-center px-1.5 text-11 font-medium rounded-full border bg-info/15 text-info border-info/30"
                                  title="Your spec is a secondary recipient for this item"
                                >
                                  S
                                </span>
                              )}
                              {item.classification && item.classification !== 'Unlimited' && (
                                <ClassificationBadge
                                  classification={item.classification as 'Reserved' | 'Limited' | 'Unlimited'}
                                  compact
                                  className="flex-shrink-0"
                                />
                              )}
                            </div>
                            <p className="text-11 text-muted-foreground mt-1">
                              {normalizeBossName(item.boss_name || 'Unknown')}
                            </p>
                          </div>
                        </UnrankedDraggable>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                Object.keys(unrankedByBoss).sort().map(boss => (
                  <div key={boss}>
                    {/* Boss Header */}
                    <div className="px-4 py-2 bg-muted border-b border-border sticky top-0 z-10">
                      <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                        {boss}
                        <span className="ml-2 text-muted-foreground tabular-nums">{unrankedByBoss[boss].length}</span>
                      </p>
                    </div>
                    {/* Boss Items */}
                    <div>
                      {unrankedByBoss[boss].map(item => (
                        <UnrankedDraggable key={item.id} itemId={item.id}>
                          <div className="px-4 py-3 hover:bg-muted/50 transition-colors border-b border-border/30 overflow-hidden">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="flex-1 min-w-0 overflow-hidden">
                                <ItemLink name={item.name} wowheadId={item.wowhead_id} clickable={true} />
                              </span>
                              {/* "What I'm prio'd on" indicator (GH #91). Sits next
                                  to the classification badge so officers' spec
                                  assignment is visible at a glance without
                                  opening the item. */}
                              {item.character_spec_type === 'primary' && (
                                <span
                                  className="flex-shrink-0 inline-flex items-center px-1.5 text-11 font-semibold rounded-full border bg-accent/15 text-accent border-accent/30"
                                  title="Your spec is the primary recipient for this item"
                                >
                                  P
                                </span>
                              )}
                              {item.character_spec_type === 'secondary' && (
                                <span
                                  className="flex-shrink-0 inline-flex items-center px-1.5 text-11 font-medium rounded-full border bg-info/15 text-info border-info/30"
                                  title="Your spec is a secondary recipient for this item"
                                >
                                  S
                                </span>
                              )}
                              {item.classification && item.classification !== 'Unlimited' && (
                                <ClassificationBadge
                                  classification={item.classification as 'Reserved' | 'Limited' | 'Unlimited'}
                                  compact
                                  className="flex-shrink-0"
                                />
                              )}
                            </div>
                            <p className="text-11 text-muted-foreground mt-1">{item.item_slot}</p>
                          </div>
                        </UnrankedDraggable>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
        </div>
        </>
        )}
      </div>
      <DragOverlay dropAnimation={null}>
        {activeDragItem ? (
          <div className="px-3 py-2 bg-background-elevated border border-accent rounded-[52px] shadow-lg pointer-events-none">
            <span className="text-13 font-medium text-foreground truncate">
              {activeDragItem.name}
            </span>
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>
    </ExpansionGuard>
  )
}
