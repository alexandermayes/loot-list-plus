'use client'

/**
 * RaidLootView: what each WoW Forever boss drops, as far as anyone has
 * reported. Read only: a raider looks here while choosing their five needs.
 */
import { useMemo, useState } from 'react'

import ItemLink from '@/app/components/ItemLink'
import { Card } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select } from '@/components/ui/select'
import { foreverRaidsForTierNames } from '@/data/expansions/forever/lookup'
import {
  BOSS_ALSO_KNOWN_AS,
  RAID_LOOT_CHECKED_ON,
  SLOT_GROUPS,
  describeItem,
  raidLootFor,
  slotGroupOf,
  type RaidLootItem,
  type SlotGroup,
} from '@/data/expansions/forever/raid-loot'

// One table, so a wording change touches this constant and the test only. No em dashes.
export const RAID_LOOT_COPY = {
  title: 'Raid loot',
  intro: 'What each boss drops, based on what players have reported so far.',
  checked: (day: string) => `Last checked ${day}.`,
  raidLabel: 'Raid',
  slotLabel: 'Slot',
  allSlots: 'All slots',
  trash: 'Trash',
  unreported: (names: string) => `No drops reported yet: ${names}.`,
  noneForSlot: (slot: string, raid: string) => `No known ${slot} drops in ${raid}.`,
} as const

const checkedDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${RAID_LOOT_CHECKED_ON}T00:00:00Z`))

const nameList = new Intl.ListFormat('en-US', { type: 'conjunction' })

function LootCard({ title, alias, items }: { title: string; alias?: string; items: RaidLootItem[] }) {
  return (
    <Card className="p-4">
      <h3 className="text-md font-semibold text-foreground">{title}</h3>
      {alias && <p className="text-12 text-muted-foreground">{alias}</p>}
      <ul className="mt-2 divide-y divide-border">
        {items.map(item => {
          const details = describeItem(item)
          return (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <ItemLink name={item.name} wowheadId={item.id} domain="forever" className="text-13 font-medium" />
                {details && <p className="pl-[26px] text-12 text-muted-foreground">{details}</p>}
              </div>
              {item.slot !== null && (
                <span className="shrink-0 text-12 tabular-nums text-muted-foreground">
                  <span aria-hidden="true">ilvl </span>
                  <span className="sr-only">Item level </span>
                  {item.itemLevel}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function RaidLootView({ tierNames }: { tierNames: readonly string[] }) {
  const raids = useMemo(() => foreverRaidsForTierNames(tierNames).map(({ raid }) => raid), [tierNames])
  const [raidName, setRaidName] = useState<string | null>(null)
  const [slot, setSlot] = useState<SlotGroup | 'all'>('all')

  // A raid an officer turns off leaves the list, so fall back to the first one.
  const raid = raids.find(({ name }) => name === raidName) ?? raids[0]
  if (!raid) return null

  const loot = raidLootFor(raid)
  const inSlot = (items: RaidLootItem[]) =>
    slot === 'all' ? items : items.filter(item => slotGroupOf(item) === slot)
  const bosses = loot.bosses
    .map(({ boss, items }) => ({ boss, items: inSlot(items) }))
    .filter(({ items }) => items.length > 0)
  const trash = inSlot(loot.trash)

  return (
    <section aria-labelledby="raid-loot-title">
      <h2 id="raid-loot-title" className="text-3xl font-semibold">{RAID_LOOT_COPY.title}</h2>
      <p className="mt-1 text-md text-foreground-secondary">
        {RAID_LOOT_COPY.intro} {RAID_LOOT_COPY.checked(checkedDay)}
      </p>

      <div className="mt-4 flex items-center gap-3">
        {/* Three raid names do not fit across a phone, so it gets a dropdown,
            like the phase picker above. */}
        <div className="flex-1 sm:hidden">
          <Select
            aria-label={RAID_LOOT_COPY.raidLabel}
            size="sm"
            value={raid.name}
            onChange={event => setRaidName(event.target.value)}
          >
            {raids.map(({ name }) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </div>
        <SegmentedControl
          className="hidden sm:inline-flex"
          size="sm"
          options={raids.map(({ name }) => ({ value: name, label: name }))}
          value={raid.name}
          onChange={setRaidName}
        />
        <Select
          aria-label={RAID_LOOT_COPY.slotLabel}
          size="sm"
          className="w-40"
          value={slot}
          onChange={event => setSlot(event.target.value as SlotGroup | 'all')}
        >
          <option value="all">{RAID_LOOT_COPY.allSlots}</option>
          {SLOT_GROUPS.map(group => <option key={group} value={group}>{group}</option>)}
        </Select>
      </div>

      {loot.unreported.length > 0 && (
        <p className="mt-4 text-13 text-foreground-secondary">
          {RAID_LOOT_COPY.unreported(nameList.format(loot.unreported.map(({ name }) => name)))}
        </p>
      )}

      {bosses.length === 0 && trash.length === 0 ? (
        <p role="status" className="mt-4 text-md text-foreground-secondary">
          {RAID_LOOT_COPY.noneForSlot(slot.toLowerCase(), raid.name)}
        </p>
      ) : (
        // Columns, not a grid: boss lists differ a lot in length and a grid
        // would leave a hole under every short one.
        <div className="mt-4 gap-4 lg:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
          {bosses.map(({ boss, items }) => (
            <LootCard key={boss.key} title={boss.name} alias={BOSS_ALSO_KNOWN_AS[boss.key]} items={items} />
          ))}
          {trash.length > 0 && <LootCard title={RAID_LOOT_COPY.trash} items={trash} />}
        </div>
      )}
    </section>
  )
}
