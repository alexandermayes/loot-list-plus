import { Card } from '@/components/ui/card'
import { Skeleton, SkeletonText, LoadingRegion } from '@/components/ui/skeleton'

/**
 * The "Available guilds" list while LootList+ matches your Discord servers:
 * the heading and two guild rows (40px icon, name, realm line, Join button),
 * with the same card padding as the real rows. Used by the Join a guild modal
 * and the welcome screen's Discord picker.
 */
export function DiscordGuildListSkeleton() {
  return (
    <LoadingRegion label="Loading guilds" className="space-y-4">
      <SkeletonText className="font-bold text-16" lineClassName="w-32" />
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="border-border-strong p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="flex-1 min-w-0">
                  <SkeletonText className="font-bold text-14" lineClassName="w-40 max-w-full" />
                  <SkeletonText className="text-12 mt-0.5" lineClassName="w-28 max-w-full" />
                </div>
              </div>
              <Skeleton className="h-9 w-[60px] rounded-pill-sm shrink-0" />
            </div>
          </Card>
        ))}
      </div>
    </LoadingRegion>
  )
}
