'use client'

import { useId, useMemo, useState } from 'react'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Text } from '@/components/ui/typography'
import { Alert, AlertDescription } from '@/components/ui/alert'
import ItemLink from '@/app/components/ItemLink'
import { parseBisPaste, type BisPasteItem } from '@/domain/loot/bis-paste'
import type { BisPlacementResult, BisSkipReason } from '@/domain/loot/bis-import-placement'
import { trackClientEvent } from '@/utils/analytics/client'

interface BisPasteModalProps {
  onClose: () => void
  /** The items this character can rank in the open raids. */
  items: readonly BisPasteItem[]
  /** How many items the list holds now; the paste replaces them. */
  rankedCount: number
  /** Where the items would land, best first. Changes nothing. */
  onPreview: (orderedItemIds: readonly string[]) => BisPlacementResult
  onApply: (rankings: Record<string, string>, importedCount: number) => void
}

// DRAFT copy in this whole file, waiting for the owner's sign-off.
const SKIP_REASON_TEXT: Record<BisSkipReason, string> = {
  owned: 'You already have it',
  loot_council: 'Officers hand this one out',
  prio: 'Officers gave other classes priority',
  no_room: 'No open rank fits it',
}

const MAX_UNMATCHED_SHOWN = 8

/**
 * Fills a loot list from a BiS list the raider pastes (Forever). Items are placed
 * in the raider's order, the bracket rules can still move one, and every rank is
 * shown before anything changes.
 */
export function BisPasteModal({ onClose, items, rankedCount, onPreview, onApply }: BisPasteModalProps) {
  const inputId = useId()
  const [text, setText] = useState('')

  const parsed = useMemo(() => parseBisPaste(text, items), [text, items])
  const placement = useMemo(() => onPreview(parsed.itemIds), [onPreview, parsed])
  const itemsById = useMemo(() => new Map(items.map(item => [item.id, item])), [items])

  const placed = useMemo(() => {
    const pasted = new Set(parsed.itemIds)
    return Object.entries(placement.rankings)
      .filter(([, itemId]) => pasted.has(itemId))
      .map(([position, itemId]) => {
        const [rank, slot] = position.split('-').map(Number)
        return { position, rank, slot, item: itemsById.get(itemId) }
      })
      .sort((a, b) => b.rank - a.rank || a.slot - b.slot)
  }, [placement, parsed, itemsById])

  // A bracket takes one item per slot and a few points, so an item can land
  // below one that was pasted after it. Say so instead of claiming the order held.
  const orderChanged = useMemo(() => {
    const rankByItem = new Map(placed.map(({ item, rank }) => [item?.id, rank]))
    const ranks = parsed.itemIds.flatMap(id => rankByItem.get(id) ?? [])
    return ranks.some((rank, index) => index > 0 && rank > ranks[index - 1])
  }, [placed, parsed])

  const hasText = text.trim() !== ''
  const hiddenUnmatched = parsed.unmatched.length - MAX_UNMATCHED_SHOWN

  const handleApply = () => {
    onApply(placement.rankings, placement.importedCount)
    trackClientEvent('bis_import_completed', {
      source: parsed.source,
      imported_count: placement.importedCount,
      skipped_count: placement.skipped.length,
      unmatched_count: parsed.unmatched.length,
    })
    onClose()
  }

  return (
    <Modal open onClose={onClose} size="lg">
      <ModalHeader onClose={onClose}>
        <ModalTitle>Paste your BiS list</ModalTitle>
        <ModalDescription>
          Put your best item first. We rank your items in that order, within your guild&apos;s bracket rules.
        </ModalDescription>
      </ModalHeader>

      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={inputId}>Wowhead links, item names or a WowSims export</Label>
          <Textarea
            id={inputId}
            value={text}
            onChange={event => setText(event.target.value)}
            rows={6}
            className="text-13"
          />
        </div>

        {parsed.error && (
          <Alert variant="destructive">
            <AlertDescription>{parsed.error}</AlertDescription>
          </Alert>
        )}

        {hasText && !parsed.error && parsed.itemIds.length === 0 && (
          <Text size="sm" color="muted" role="status">
            None of these items drop for your class in these raids.
          </Text>
        )}

        {parsed.itemIds.length > 0 && (
          <>
            {parsed.source === 'wowsims' && (
              <Text size="sm" color="secondary">
                WowSims sorts items by gear slot, not by how much you want them. Check the order after you add them.
              </Text>
            )}

            {orderChanged && (
              <Text size="sm" color="secondary">
                Your guild&apos;s bracket rules moved some items out of your order. These are the ranks you get:
              </Text>
            )}

            <section aria-label="Your new ranks" className="rounded-xl border border-border overflow-hidden">
              <Text size="sm" className="px-4 py-2 font-medium bg-background-subtle" role="status">
                {placement.importedCount === 1 ? '1 item gets a rank' : `${placement.importedCount} items get a rank`}
              </Text>
              <ol className="max-h-64 overflow-y-auto divide-y divide-border">
                {placed.map(({ position, rank, item }) => item && (
                  <li key={position} className="flex items-center gap-3 px-4 py-2 text-13">
                    <span className="w-6 shrink-0 text-right font-medium tabular-nums text-muted-foreground">{rank}</span>
                    <span className="min-w-0"><ItemLink name={item.name} wowheadId={item.wowhead_id} /></span>
                  </li>
                ))}
              </ol>
            </section>

            {placement.skipped.length > 0 && (
              <section aria-label="Left off your list" className="space-y-1">
                <Text size="sm" className="font-medium">Left off your list</Text>
                <ul className="space-y-1 text-13 text-muted-foreground">
                  {placement.skipped.map(({ itemId, reason }) => (
                    <li key={itemId} className="break-words">
                      {itemsById.get(itemId)?.name}: {SKIP_REASON_TEXT[reason]}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {parsed.itemIds.length > 0 && parsed.unmatched.length > 0 && (
          <section aria-label="Not found" className="space-y-1">
            <Text size="sm" className="font-medium">Not a drop for your class in these raids</Text>
            <ul className="space-y-1 text-13 text-muted-foreground">
              {parsed.unmatched.slice(0, MAX_UNMATCHED_SHOWN).map((line, index) => (
                <li key={`${index}-${line}`} className="truncate">{line}</li>
              ))}
              {hiddenUnmatched > 0 && <li>and {hiddenUnmatched} more</li>}
            </ul>
          </section>
        )}

        {rankedCount > 0 && placement.importedCount > 0 && (
          <div className="p-3 bg-warning/10 border border-warning/30 rounded-xl">
            <Text size="sm">
              This replaces the {rankedCount === 1 ? 'item' : `${rankedCount} items`} on your list now. Locked ranks stay.
            </Text>
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={handleApply} disabled={placement.importedCount === 0}>
          Add to my list
        </Button>
      </ModalFooter>
    </Modal>
  )
}
