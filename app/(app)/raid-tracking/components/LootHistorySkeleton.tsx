import { Card } from '@/components/ui/card'
import { LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeletons'

/**
 * Loading shapes for the Loot history tab. The tab's code loads on demand, so
 * the page shows LootHistorySkeleton while it arrives and the tab shows the
 * same one while its first read runs: one placeholder, no swap.
 */

/** The three count cards: label, then a 2xl number. */
export function LootHistoryStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className={`p-4${i === 2 ? ' col-span-2 sm:col-span-1' : ''}`}>
          <SkeletonText className="text-sm w-20" />
          <Skeleton className="h-6 w-12" />
        </Card>
      ))}
    </div>
  )
}

/** The awards: cards on a phone, the seven-column table from sm up. */
export function LootHistoryTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      <div className="sm:hidden divide-y divide-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-[18px] w-40" />
              <SkeletonText className="text-11 w-16 shrink-0" />
            </div>
            <SkeletonText className="text-12 w-44" />
          </div>
        ))}
      </div>
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full min-w-[800px]">
          <thead>
            <tr className="bg-muted border-b border-border">
              {['w-10', 'w-10', 'w-12', 'w-10', 'w-10', 'w-20', 'w-12'].map((width, i) => (
                <th key={i} className="px-4 py-3 text-left text-sm">
                  <SkeletonText className={width} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i}>
                {['w-20', 'w-40', 'w-24', 'w-24', 'w-20', 'w-20', 'w-16'].map((width, j) => (
                  <td key={j} className="px-4 py-3 text-sm">
                    <SkeletonText className={width} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** The whole tab before its first answer: counts, filters, then the awards. */
export function LootHistorySkeleton() {
  return (
    <LoadingRegion label="Loading loot history" className="space-y-6">
      <LootHistoryStatsSkeleton />
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="h-[13px] w-20 mb-2" />
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2 lg:col-span-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="h-[13px] w-10 mb-2" />
                <Skeleton className="h-9 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      </Card>
      <LootHistoryTableSkeleton />
    </LoadingRegion>
  )
}
