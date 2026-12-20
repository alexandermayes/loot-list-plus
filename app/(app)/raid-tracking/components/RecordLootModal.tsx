'use client'

import { useMemo, useState } from 'react'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/ui/empty-state'
import { Search01Icon } from '@hugeicons/core-free-icons'
import { parseDate } from '@/utils/date'
import {
  RECORD_LOOT_ITEM_LIMIT,
  bossNames,
  filterLootItems,
  splitRaidersByPresence,
  type RecordLootInput,
  type RecordLootOutcome,
} from './record-loot'
import type { AttendanceStatus, LootItem, Member } from './types'

interface RecordLootModalProps {
  target: { raidId: string; date: string }
  /** Whose raid this is, when the page shows more than one team. */
  teamLabel?: string
  lootItems: LootItem[]
  members: Member[]
  attendanceMap: Record<string, AttendanceStatus> | undefined
  onClose: () => void
  onRecord: (input: RecordLootInput) => Promise<RecordLootOutcome>
}

/**
 * Records one drop at a time for a raid day: the boss, the item and who got
 * it. Stays open after each save, with the boss kept, because a boss drops
 * several items and an officer records them in a row.
 */
export function RecordLootModal({
  target,
  teamLabel,
  lootItems,
  members,
  attendanceMap,
  onClose,
  onRecord,
}: RecordLootModalProps) {
  const [boss, setBoss] = useState('')
  const [query, setQuery] = useState('')
  const [itemId, setItemId] = useState('')
  const [characterId, setCharacterId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set when the raider already has this item from this night: the copy
  // number a second press of the button will record.
  const [extraCopy, setExtraCopy] = useState<number | null>(null)
  const [recorded, setRecorded] = useState<{ item: string; raider: string; savedTo?: string }[]>([])

  const bosses = useMemo(() => bossNames(lootItems), [lootItems])
  const matchingItems = useMemo(
    () => filterLootItems(lootItems, boss, query),
    [lootItems, boss, query],
  )
  const raiders = useMemo(
    () => splitRaidersByPresence(members, attendanceMap),
    [members, attendanceMap],
  )

  const selectedItem = lootItems.find((item) => item.id === itemId) ?? null
  const selectedMember = members.find((m) => m.character_id === characterId) ?? null
  const visibleItems = matchingItems.slice(0, RECORD_LOOT_ITEM_LIMIT)

  const clearNotice = () => {
    setError(null)
    setExtraCopy(null)
  }

  // A pick the search has taken off the list is dropped, so Record loot can
  // only ever save an item the officer can see is selected.
  const changeQuery = (next: string) => {
    setQuery(next)
    const stillListed = filterLootItems(lootItems, boss, next)
      .slice(0, RECORD_LOOT_ITEM_LIMIT)
      .some((item) => item.id === itemId)
    if (itemId && !stillListed) {
      setItemId('')
      clearNotice()
    }
  }

  // Every field is disabled while a save runs, so its answer (a duplicate
  // warning above all) is always about what is still picked.
  const save = async () => {
    if (!selectedItem || !selectedMember || saving) return
    setSaving(true)
    setError(null)
    try {
      const outcome = await onRecord({
        raidId: target.raidId,
        date: target.date,
        item: selectedItem,
        member: selectedMember,
        ...(extraCopy !== null ? { awardCopy: extraCopy } : {}),
      })

      if (outcome.kind === 'recorded') {
        setRecorded((prev) => [
          { item: selectedItem.name, raider: selectedMember.character_name, savedTo: outcome.savedTo },
          ...prev,
        ])
        // Keep the boss: the next drop is usually from the same one.
        setItemId('')
        setCharacterId('')
        setQuery('')
        setExtraCopy(null)
        return
      }

      if (outcome.kind === 'duplicate') {
        if (typeof outcome.nextAwardCopy === 'number') {
          setExtraCopy(outcome.nextAwardCopy)
        } else if (outcome.nextAwardCopy === null) {
          setError(
            `${selectedMember.character_name} already has 10 copies of ${selectedItem.name} from this raid.`,
          )
        } else {
          setError(
            `${selectedMember.character_name} already has ${selectedItem.name} from this raid.`,
          )
        }
        return
      }

      setError(outcome.message)
    } finally {
      setSaving(false)
    }
  }

  const raidDay = parseDate(target.date).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })

  return (
    <Modal open onClose={() => !saving && onClose()} size="default">
      <ModalHeader emblem="loot-sack" onClose={() => !saving && onClose()}>
        <ModalTitle>Record loot</ModalTitle>
        <ModalDescription>
          {raidDay}{teamLabel && `, ${teamLabel}`}. Pick the boss, the item that dropped and who got it.
        </ModalDescription>
      </ModalHeader>
      <ModalBody className="space-y-4">
        {lootItems.length === 0 ? (
          <EmptyState
            icon={Search01Icon}
            title="No loot tables yet"
            description="This expansion has no items to pick from. Check Loot Management."
            size="compact"
          />
        ) : (
          <>
            <div>
              <Label htmlFor="record-loot-boss" className="mb-2">
                Boss
              </Label>
              <Select
                id="record-loot-boss"
                variant="rounded"
                value={boss}
                disabled={saving}
                onChange={(e) => {
                  setBoss(e.target.value)
                  setItemId('')
                  clearNotice()
                }}
              >
                <option value="">All bosses</option>
                {bosses.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="record-loot-search" className="mb-2">
                Item
              </Label>
              <Input
                id="record-loot-search"
                variant="rounded"
                size="sm"
                value={query}
                disabled={saving}
                onChange={(e) => changeQuery(e.target.value)}
                placeholder={boss ? `Search ${boss}'s loot...` : 'Search items...'}
              />
              <div
                role="listbox"
                aria-label="Items"
                className="mt-2 max-h-44 overflow-y-auto space-y-1"
              >
                {visibleItems.map((item) => {
                  const isSelected = item.id === itemId
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={saving}
                      onClick={() => {
                        setItemId(item.id)
                        clearNotice()
                      }}
                      className={`w-full px-4 py-2 rounded-xl border text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                        isSelected
                          ? 'border-accent bg-accent/10'
                          : 'border-border bg-background-elevated hover:bg-muted'
                      }`}
                    >
                      <span className="block text-sm font-medium text-foreground">
                        {item.name}
                      </span>
                      {!boss && item.boss_name && (
                        <span className="block text-xs text-muted-foreground">
                          {item.boss_name}
                        </span>
                      )}
                    </button>
                  )
                })}
                {matchingItems.length === 0 && (
                  <EmptyState
                    icon={Search01Icon}
                    title="No items found"
                    description="Try a different search, or pick another boss."
                    size="compact"
                  />
                )}
              </div>
              {matchingItems.length > visibleItems.length && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Showing {visibleItems.length} of {matchingItems.length}. Search to narrow it down.
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="record-loot-raider" className="mb-2">
                Who got it
              </Label>
              <Select
                id="record-loot-raider"
                variant="rounded"
                value={characterId}
                disabled={saving}
                onChange={(e) => {
                  setCharacterId(e.target.value)
                  clearNotice()
                }}
              >
                <option value="" disabled>
                  Select a raider...
                </option>
                {raiders.present.length > 0 && (
                  <optgroup label="In this raid">
                    {raiders.present.map((m) => (
                      <option key={m.character_id} value={m.character_id}>
                        {m.character_name} ({m.class_name})
                      </option>
                    ))}
                  </optgroup>
                )}
                {raiders.others.length > 0 && (
                  <optgroup label={raiders.present.length > 0 ? 'Everyone else' : 'Raiders'}>
                    {raiders.others.map((m) => (
                      <option key={m.character_id} value={m.character_id}>
                        {m.character_name} ({m.class_name})
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </div>

            {extraCopy !== null && selectedItem && selectedMember && (
              <Alert variant="warning">
                <AlertDescription>
                  {selectedMember.character_name} already has {selectedItem.name} from this raid.
                  Record it again only if a second one dropped.
                </AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {recorded.length > 0 && (
              <div aria-live="polite">
                <p className="text-xs text-muted-foreground mb-1">
                  Recorded just now ({recorded.length})
                </p>
                <ul className="space-y-1">
                  {recorded.slice(0, 5).map((entry, index) => (
                    <li key={`${entry.item}-${entry.raider}-${index}`} className="text-sm text-foreground">
                      {entry.item} <span className="text-muted-foreground">to</span> {entry.raider}
                      {entry.savedTo && (
                        <span className="block text-xs text-muted-foreground">
                          Saved to {entry.savedTo}&apos;s raid day, not this one
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {recorded.length > 0 ? 'Done' : 'Cancel'}
        </Button>
        <Button
          variant="primary"
          onClick={save}
          loading={saving}
          disabled={!selectedItem || !selectedMember || saving}
        >
          {extraCopy !== null ? 'Record another copy' : 'Record loot'}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
