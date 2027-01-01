import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/typography'
import { Label } from '@/components/ui/label'
import { LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeleton'

/**
 * Loading skeletons for the Priority list and Donations tabs. They live apart
 * from the tabs so the lazy tab loader in LootSettingsContent can show the
 * same skeleton the tab shows while its data loads: the placeholder never
 * swaps for a different one.
 *
 * Static words (stat labels, field labels, column headers) are drawn for real,
 * so only the values are bones and nothing moves when the data arrives.
 */

/** A stat tile value: text-2xl is 20px on a 1.2 line, so a 24px line box. */
export function StatValueSkeleton() {
  return (
    <div className="flex h-6 items-center">
      <Skeleton className="h-4 w-12" />
    </div>
  )
}

// ─── Donations ─────────────────────────────────────────────

const DONATION_STAT_LABELS = ['Total donations', 'Points in view', 'This week']

/** The three donation stat tiles with their real labels and bone values. */
export function DonationStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {DONATION_STAT_LABELS.map((label, i) => (
        <Card key={label} className={i === 2 ? 'p-4 col-span-2 sm:col-span-1' : 'p-4'}>
          <Text size="sm" color="muted">{label}</Text>
          <StatValueSkeleton />
        </Card>
      ))}
    </div>
  )
}

const DONATION_COLUMNS: { label: string; align: 'left' | 'right'; bone: string }[] = [
  { label: 'Date', align: 'left', bone: 'w-20' },
  { label: 'Character', align: 'left', bone: 'w-24' },
  { label: 'Kind', align: 'left', bone: 'w-16' },
  { label: 'Amount', align: 'left', bone: 'w-12' },
  { label: 'Points', align: 'right', bone: 'w-10 ml-auto' },
  { label: 'Note', align: 'left', bone: 'w-32' },
]

/**
 * The donation list while it loads: phone cards and the desktop table, same
 * padding and row heights as the real rows (the row height comes from the
 * small ghost buttons in the actions cell).
 */
export function DonationsTableSkeleton() {
  return (
    <LoadingRegion label="Loading donations">
      <DonationsTableBones />
    </LoadingRegion>
  )
}

/** The donation table bones without a status wrapper, for use inside a region. */
function DonationsTableBones({ rows = 5 }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      <div className="sm:hidden divide-y divide-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <SkeletonText className="text-base w-28" />
              <SkeletonText className="text-sm w-10" />
            </div>
            <SkeletonText className="text-12 w-40" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-9 w-14 rounded-pill-sm" />
              <Skeleton className="h-9 w-20 rounded-pill-sm" />
              <Skeleton className="h-9 w-16 rounded-pill-sm" />
            </div>
          </div>
        ))}
      </div>

      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full min-w-[800px]">
          <thead>
            <tr className="bg-muted border-b border-border">
              {DONATION_COLUMNS.map(col => (
                <th
                  key={col.label}
                  className={`px-4 py-3 ${col.align === 'right' ? 'text-right' : 'text-left'} text-sm font-semibold text-muted-foreground bg-muted`}
                >
                  {col.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right text-sm font-semibold text-muted-foreground bg-muted">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i}>
                {DONATION_COLUMNS.map(col => (
                  <td key={col.label} className="px-4 py-3">
                    <SkeletonText className="text-sm" lineClassName={col.bone} />
                  </td>
                ))}
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Skeleton className="h-9 w-12 rounded-pill-sm" />
                    <Skeleton className="h-9 w-20 rounded-pill-sm" />
                    <Skeleton className="h-9 w-12 rounded-pill-sm" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** The whole Donations tab before its settings and first page arrive. */
export function DonationsTabSkeleton() {
  return (
    <LoadingRegion label="Loading donations" className="space-y-6">
      <DonationStatsSkeleton />

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label className="mb-2">Search player</Label>
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <div>
            <Label className="mb-2">Kind</Label>
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="mb-2">From</Label>
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
            <div>
              <Label className="mb-2">To</Label>
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
          </div>
          <div className="flex items-end">
            <Skeleton className="h-11 w-full rounded-pill" />
          </div>
        </div>
      </Card>

      <DonationsTableBones />
    </LoadingRegion>
  )
}

// ─── Priority list ─────────────────────────────────────────

const PRIORITY_STAT_LABELS = ['Total Items', 'With Priorities', 'No Priorities', 'Guild Raiders']
const ITEM_NAME_WIDTHS = ['w-40', 'w-32', 'w-48', 'w-36']

/** Boss cards with their item tables, as the priority list draws them. */
function PriorityBossCards() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="overflow-hidden">
          <div className="h-11 w-full px-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="w-6 h-6 rounded" />
              <SkeletonText className="text-15 w-32" />
            </div>
            <div className="flex items-center gap-3">
              <SkeletonText className="text-12 w-12" />
              <Skeleton className="w-4 h-4 rounded-sm" />
            </div>
          </div>
          <div className="border-t border-border overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead>
                <tr className="bg-background-subtle">
                  <th className="px-5 py-2.5 text-left text-12 font-medium text-foreground-muted">Item</th>
                  <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted w-[100px]">Slot</th>
                  <th className="px-3 py-2.5 text-left text-12 font-medium text-foreground-muted">Priority Summary</th>
                  <th className="px-3 py-2.5 text-center text-12 font-medium text-foreground-muted w-[180px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ITEM_NAME_WIDTHS.map((width, j) => (
                  <tr key={j}>
                    <td className="px-5 py-2.5"><SkeletonText className={`text-13 ${width}`} /></td>
                    <td className="px-3 py-2.5"><SkeletonText className="text-12 w-14" /></td>
                    <td className="px-3 py-2.5"><SkeletonText className="text-12 w-44" /></td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-center">
                        <Skeleton className="h-9 w-24 rounded-pill-sm" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  )
}

/** The boss sections alone, while a phase's items load. */
export function PriorityBossSectionsSkeleton() {
  return (
    <LoadingRegion label="Loading items">
      <PriorityBossCards />
    </LoadingRegion>
  )
}

/** The whole Priority list tab before its tiers and items arrive. */
export function PriorityListTabSkeleton() {
  return (
    <LoadingRegion label="Loading priority list" className="space-y-6">
      {/* Phase picker: a select on phones, pills from sm up */}
      <div>
        <Skeleton className="sm:hidden h-9 w-full rounded-xl" />
        <div className="hidden sm:flex gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-pill-sm" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {PRIORITY_STAT_LABELS.map(label => (
          <Card key={label} className="p-4">
            <p className="text-muted-foreground text-sm">{label}</p>
            <StatValueSkeleton />
          </Card>
        ))}
      </div>

      {/* Search, boss chips, expand and collapse */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="sm:hidden flex gap-2">
          <Card className="flex-1 p-2"><Skeleton className="h-9 w-full rounded-xl" /></Card>
          <Card className="flex-1 p-2"><Skeleton className="h-9 w-full rounded-xl" /></Card>
        </div>
        <Card className="hidden sm:flex flex-shrink-0 p-3 items-center">
          <Skeleton className="h-9 w-[160px] rounded-xl" />
        </Card>
        <Card className="flex-1 min-w-0 p-3 overflow-hidden hidden sm:block">
          <div className="flex gap-2 px-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-pill-sm flex-shrink-0" />
            ))}
          </div>
        </Card>
        <Card className="flex-shrink-0 p-3">
          <div className="flex gap-2 h-full items-center">
            <Skeleton className="h-9 w-24 rounded-pill-sm" />
            <Skeleton className="h-9 w-28 rounded-pill-sm" />
          </div>
        </Card>
      </div>

      <PriorityBossCards />
    </LoadingRegion>
  )
}
