import Image from 'next/image'
import { Skeleton, SkeletonText } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/typography'
import { cn } from '@/lib/utils'

/**
 * Sidebar placeholders. Each one copies the padding, border, radius and line
 * heights of the control it stands in for, so the sidebar does not move when
 * the guild, character and profile arrive.
 */

/**
 * The guild, character or profile card while it loads: a 20px mark, two
 * lines (13px name, 11px detail) and the 20px chevron or settings icon at the
 * end, inside the same bordered card.
 */
export function SidebarCardSkeleton({
  mark = 'round',
  className,
}: {
  /** Guild icons are square with a 4px radius; characters and avatars are round */
  mark?: 'square' | 'round'
  className?: string
}) {
  return (
    <div
      className={cn(
        'w-full bg-background-elevated border border-muted rounded-xl px-3.5 py-2 flex items-center gap-3',
        className,
      )}
    >
      <Skeleton className={cn('w-5 h-5 shrink-0', mark === 'square' ? 'rounded-[4px]' : 'rounded-full')} />
      <div className="flex-1 min-w-0">
        <SkeletonText className="text-13" lineClassName="w-24" />
        <SkeletonText className="text-11" lineClassName="w-16" />
      </div>
      <Skeleton className="w-5 h-5 shrink-0 rounded-md" />
    </div>
  )
}

/** One nav row: a 20px icon and its label, in the row's own 40px pill. */
function SidebarNavRowSkeleton({ labelWidth, className }: { labelWidth: string; className?: string }) {
  return (
    <div className={cn('w-full px-3.5 flex items-center gap-3 rounded-pill-sm', className)}>
      <Skeleton className="w-5 h-5 shrink-0 rounded-md" />
      <SkeletonText className="text-13" lineClassName={labelWidth} />
    </div>
  )
}

// Label widths of Overview, Master Sheet, Loot Lists, Attendance and Reserve.
const NAV_LABEL_WIDTHS = ['w-[58px]', 'w-[84px]', 'w-[64px]', 'w-[72px]', 'w-[52px]']
// Help, Updates, Give feedback, Join Discord.
const FOOTER_LABEL_WIDTHS = ['w-[30px]', 'w-[52px]', 'w-[84px]', 'w-[80px]']

/**
 * The desktop sidebar while the guild loads. It keeps the real logo and the
 * section labels, which never change, and draws bones only where guild data
 * goes.
 */
export function SidebarShellSkeleton({ width }: { width: number }) {
  return (
    <aside
      className="fixed left-0 top-0 h-screen bg-background-subtle flex flex-col z-50"
      style={{ width }}
    >
      <div className="absolute right-0 top-0 bottom-0 w-px bg-border" aria-hidden="true" />

      <div className="absolute top-0 left-0 right-0 flex flex-col items-start justify-center z-10 px-[10px] py-[36px]">
        <div className="px-[12px] flex items-center">
          <Image
            src="/logo.svg"
            alt="LootList+"
            width={102}
            height={16}
            className="logo-adaptive h-4 w-auto"
            priority
          />
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-6 min-h-0 overflow-hidden px-2.5 pt-[88px] pb-[265px]">
        <div className="flex flex-col gap-[4px]">
          <div className="px-3">
            <Text size="sm" weight="semibold" color="secondary">Guild</Text>
          </div>
          <SidebarCardSkeleton mark="square" />
        </div>

        <div className="flex flex-col gap-[4px]">
          <div className="px-3">
            <Text size="sm" weight="semibold" color="secondary">Character</Text>
          </div>
          <SidebarCardSkeleton />
        </div>

        <div className="flex flex-col gap-[8px]">
          {NAV_LABEL_WIDTHS.map((labelWidth) => (
            <SidebarNavRowSkeleton key={labelWidth} labelWidth={labelWidth} className="h-10" />
          ))}
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 flex flex-col z-10 bg-background-subtle border-t border-border p-[10px]">
        {FOOTER_LABEL_WIDTHS.map((labelWidth) => (
          <SidebarNavRowSkeleton key={labelWidth} labelWidth={labelWidth} className="h-9" />
        ))}
        <SidebarCardSkeleton className="mt-2" />
      </div>
    </aside>
  )
}

/**
 * The mobile header while the guild loads: the real logo, with bones for the
 * menu button and the four header links.
 */
export function MobileHeaderSkeleton() {
  return (
    <header className="fixed top-0 left-0 right-0 h-14 bg-background-elevated border-b border-border z-30 flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-full" />
        <Image
          src="/logo.svg"
          alt="LootList+"
          width={102}
          height={16}
          className="logo-adaptive h-4 w-auto"
          priority
        />
      </div>
      <div className="flex items-center gap-1">
        <Skeleton className="w-9 h-9 rounded-full" />
        <Skeleton className="w-9 h-9 rounded-full" />
        <Skeleton className="w-9 h-9 rounded-full" />
        <Skeleton className="w-10 h-10 rounded-full" />
      </div>
    </header>
  )
}
