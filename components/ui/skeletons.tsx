import * as React from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Heading, Text } from '@/components/ui/typography'
import { PageEmblem, type PageEmblemName } from '@/components/ui/page-emblem'
import { ArtStage, PaintedArt } from '@/components/ui/painted-art'
import { Skeleton, SkeletonText, LoadingRegion } from '@/components/ui/skeleton'

// One bone for the whole app: the page and region skeletons below are built
// from it, and call sites that import Skeleton from here get the same one.
export { Skeleton, SkeletonText, LoadingRegion }

/*
 * How this file is organised
 *
 * - `<Name>PageSkeleton` is a whole screen. Its root is a LoadingRegion that
 *   names the page, it carries the page's own padding, and where the title is
 *   fixed text it renders the real Heading and emblem, so the title is there
 *   at once and never moves. The route's loading.tsx and the page's own
 *   loading branch render the same one.
 * - A region skeleton (`<Name>Skeleton`, `<Name>ContentSkeleton`) is the part
 *   below a page header. It is plain bones; a page that shows one on its own
 *   wraps it in a LoadingRegion, or passes `label` where the skeleton takes one.
 *
 * Counts, padding and radii track the real layouts. Button bones use the
 * Button sizes: sm `h-9 rounded-pill-sm`, default `h-11 rounded-pill`, lg
 * `h-12 rounded-pill-lg`. Cards are `rounded-xl`.
 */

/** The padding every app screen uses */
const PAGE_PADDING = 'p-4 sm:p-6 lg:p-8'

/**
 * A region skeleton's root: a LoadingRegion when it stands alone (a label is
 * given), a plain wrapper when a page skeleton already announces the screen.
 */
function Bones({ label, className, children }: { label?: string; className?: string; children: React.ReactNode }) {
  if (label) {
    return <LoadingRegion label={label} className={className}>{children}</LoadingRegion>
  }
  return <div className={className}>{children}</div>
}

/**
 * A page title whose words are not known yet ("Hey, Arthas"): the page's
 * emblem and one bone, in exactly the h1's line box (text-5xl, leading-tight).
 */
export function SkeletonPageTitle({ emblem, className }: { emblem?: PageEmblemName; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('flex h-[1.25em] items-center text-5xl', className)}>
      {emblem && <PageEmblem name={emblem} className="shrink-0" />}
      <Skeleton className="h-[0.7em] w-full max-w-sm rounded-sm" />
    </div>
  )
}

/** The fixed title block most pages open with: real Heading and subtitle */
function PageTitle({ emblem, title, subtitle }: { emblem?: PageEmblemName; title: string; subtitle?: string }) {
  return (
    <div>
      <Heading level={1} emblem={emblem}>{title}</Heading>
      {subtitle && <p className="text-muted-foreground mt-1 text-base">{subtitle}</p>}
    </div>
  )
}

// =============================================================================
// GENERIC
// =============================================================================

/**
 * The neutral fallback for a route without its own loading.tsx, and for a
 * screen whose shape is not known yet. It names nothing and looks like no
 * page in particular, so it never shows the wrong page.
 */
export function AppPageSkeleton({ label = 'Loading page' }: { label?: string }) {
  return (
    <LoadingRegion label={label} className={cn(PAGE_PADDING, 'space-y-6')}>
      <div>
        <div className="flex h-[1.25em] items-center text-5xl">
          <Skeleton className="h-[0.7em] w-64 max-w-full rounded-sm" />
        </div>
        <SkeletonText className="mt-1 w-72 max-w-full text-base" />
      </div>
      <PageBodySkeleton />
    </LoadingRegion>
  )
}

/** The neutral body of AppPageSkeleton, for a guard that knows the header but not the page */
export function PageBodySkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}

// =============================================================================
// SHARED REGIONS
// =============================================================================

/**
 * Need picker skeleton: the title block and five row shapes.
 *
 * The five is coupled to the picker, which always lists exactly five needs
 * (NEED_PICK_COUNT), so the skeleton reserves the same height and nothing
 * jumps when the rows arrive (DESIGN.md skeleton rule). The footer is left out
 * on purpose: it appears only once the list is in.
 */
export function NeedPickerSkeleton() {
  return (
    <section data-testid="need-picker-skeleton" aria-hidden="true" className="mx-auto w-full max-w-xl">
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="mt-2 h-5 w-1/2" />
      <div className="mt-2 flex items-center gap-2">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-11 w-32 rounded-pill" />
      </div>
      <div className="mt-4 space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i} data-testid="need-picker-skeleton-row" className="p-4 sm:p-6">
            <div className="flex min-h-14 items-center gap-2">
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <Skeleton className="h-6 w-6 shrink-0" />
              <Skeleton className="h-5 flex-1" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-11 w-28 rounded-pill" />
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}

/**
 * Item list skeleton for Dashboard loot priority items
 */
export function ItemListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card
          variant="nested"
          key={i}
          className="p-4"
        >
          <div className="flex items-center gap-4">
            <Skeleton className="w-10 h-10 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-12" />
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

/**
 * Loot card skeleton for Dashboard "Next in Line" and "Recently Received" sections
 */
export function LootCardSkeleton() {
  return (
    <Card className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <Skeleton className="w-8 h-8 rounded" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
      <ItemListSkeleton count={3} />
    </Card>
  )
}

/**
 * Submission card skeleton for Pending Submissions and Loot Submissions pages
 */
export function SubmissionCardSkeleton() {
  return (
    <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Skeleton className="h-[19px] w-24" />
        <Skeleton className="h-[13px] w-16" />
        <Skeleton className="h-5 w-[68px] rounded-full" />
        <Skeleton className="h-[13px] w-40 hidden sm:block" />
      </div>
      <div className="flex gap-2 flex-shrink-0">
        <Skeleton className="h-8 w-[52px] rounded-pill-sm" />
        <Skeleton className="h-8 w-8 rounded-pill-sm" />
      </div>
    </Card>
  )
}

/**
 * Phase tabs skeleton for pages with raid tier selection
 */
export function TierTabsSkeleton() {
  return (
    <div className="flex items-center gap-3">
      {/* Matches phase tab buttons: h-11 (default Button size) with pill shape */}
      <div className="hidden sm:flex gap-2 flex-1 min-w-0">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-32 rounded-pill-sm flex-shrink-0" />
        ))}
      </div>
      {/* Mobile: one small rounded select */}
      <div className="sm:hidden flex-1">
        <Skeleton className="h-9 w-full rounded-xl" />
      </div>
    </div>
  )
}

/**
 * Generic table skeleton
 */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border bg-background-subtle">
        <div className="flex items-center gap-4">
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-20" />
          ))}
        </div>
      </div>
      {/* Rows */}
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="px-4 py-3">
            <div className="flex items-center gap-4">
              {Array.from({ length: cols }).map((_, colIndex) => (
                <Skeleton
                  key={colIndex}
                  className={cn(
                    'h-4',
                    colIndex === 0 ? 'w-32' : 'w-16'
                  )}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

// =============================================================================
// OVERVIEW
// =============================================================================

/**
 * Overview page skeleton. The greeting names the character, so the title is a
 * bone beside the real emblem; the data sections below are DashboardDataSkeleton.
 */
export function DashboardContentSkeleton() {
  return (
    <LoadingRegion label="Loading your dashboard" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <div>
        <SkeletonPageTitle emblem="campfire-pot" />
        <SkeletonText className="mt-1 w-[42%] max-w-md text-base" />
        {/* Team and phase pills: h-7 */}
        <div className="flex items-center gap-2 flex-wrap mt-4">
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-7 w-64 rounded-full" />
          <Skeleton className="h-7 w-64 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-full" />
        </div>
      </div>

      <DashboardDataSkeleton />
    </LoadingRegion>
  )
}

/**
 * Skeleton for dashboard data sections below the hero (insights + loot grids).
 * Used when the hero renders from GuildContext while dashboard data is still
 * loading. Pass `label` when it stands alone.
 */
export function DashboardDataSkeleton({ label }: { label?: string }) {
  return (
    <Bones label={label} className="space-y-6">
      {/* Insights Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <Skeleton className="w-5 h-5 rounded" />
              <Skeleton className="h-4 w-28" />
            </div>
            <div className="space-y-2.5">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
          </Card>
        ))}
      </div>

      {/* Loot Priority and Received Items Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LootCardSkeleton />
        <LootCardSkeleton />
      </div>
    </Bones>
  )
}

// =============================================================================
// PROFILE
// =============================================================================

/**
 * The Account tab while preferences load: the Discord notifications card
 * (three rows, two switches and an "Always on" note) and the Battle.net card.
 */
export function ProfileAccountSkeleton({ label }: { label?: string }) {
  return (
    <Bones label={label} className="space-y-6">
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          {/* Heading level 4: text-xl at 1.2 */}
          <Skeleton className="h-[22px] w-48" />
          <SkeletonText className="mt-1 w-72 max-w-full text-13" />
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          {[
            ['w-40', 'w-80'],
            ['w-36', 'w-96'],
            ['w-40', 'w-80'],
          ].map(([title, body], i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <SkeletonText className={cn('text-14 max-w-full', title)} />
                <SkeletonText className={cn('text-13 max-w-full', body)} />
              </div>
              {i < 2
                ? <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
                : <SkeletonText className="w-14 shrink-0 text-12" />}
            </div>
          ))}
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <Skeleton className="h-[22px] w-40" />
          <SkeletonText className="mt-1 w-80 max-w-full text-13" />
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <SkeletonText className="w-96 max-w-full text-13" />
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-[13px] w-11 shrink-0" />
              <Skeleton className="h-9 w-24 rounded-xl" />
            </div>
            <Skeleton className="h-9 w-full sm:w-[172px] rounded-pill-sm" />
          </div>
        </div>
      </Card>
    </Bones>
  )
}

/**
 * Profile page skeleton: the header card the server renders (avatar, name,
 * member since), the three tabs, then the Account tab.
 */
export function ProfilePageSkeleton() {
  return (
    <LoadingRegion label="Loading your profile" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
          <Skeleton className="w-16 h-16 sm:w-20 sm:h-20 rounded-full shrink-0" />
          <div className="flex-1 min-w-0">
            {/* Heading level 2 at text-xl sm:text-3xl, line height 1.2 */}
            <div className="flex h-[1.2em] items-center text-xl sm:text-3xl">
              <Skeleton className="h-[0.7em] w-48 rounded-sm" />
            </div>
            <SkeletonText className="mt-1 w-44 text-13" />
          </div>
        </div>
      </Card>

      {/* Tabs: Account, Preferences, My guilds (default Button height) */}
      <div className="flex items-center gap-2 overflow-x-hidden pb-1">
        <Skeleton className="h-11 w-[116px] shrink-0 rounded-pill-sm" />
        <Skeleton className="h-11 w-[140px] shrink-0 rounded-pill-sm" />
        <Skeleton className="h-11 w-[124px] shrink-0 rounded-pill-sm" />
      </div>

      <ProfileAccountSkeleton />
    </LoadingRegion>
  )
}

// =============================================================================
// ATTENDANCE
// =============================================================================

/**
 * Attendance below the header: your three stat cards, your raids and the
 * guild attendance table. Pass `label` when it stands alone.
 */
export function AttendanceContentSkeleton({ label }: { label?: string }) {
  return (
    <Bones label={label} className="space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <SkeletonText className="w-24 text-14" />
          <SkeletonText className="w-28 text-13" />
        </div>
        <div className="grid grid-cols-3 gap-3 sm:gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="p-3 sm:p-6">
              <SkeletonText className="mb-1 w-3/4 text-xs sm:text-sm" />
              <Skeleton className="h-7 sm:h-[42px] w-16 sm:w-24" />
              <SkeletonText className="mt-2 w-1/2 text-xs sm:text-sm" />
            </Card>
          ))}
        </div>
      </div>

      {/* Your raids: a collapsed card, min-h-11 */}
      <Card className="flex min-h-11 items-center justify-between gap-3 px-4 py-3">
        <SkeletonText className="w-40 text-14" />
        <Skeleton className="h-4 w-4 shrink-0" />
      </Card>

      {/* Guild attendance */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <SkeletonText className="w-32 text-base" />
            <SkeletonText className="mt-0.5 w-28 text-12" />
          </div>
          <div className="flex items-center gap-2">
            <SkeletonText className="w-8 text-12" />
            <Skeleton className="h-9 w-[76px] rounded-pill-sm" />
            <Skeleton className="h-9 w-[72px] rounded-pill-sm" />
          </div>
        </div>
        <div className="bg-background-subtle px-3 py-2 space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
              <Skeleton className="h-[18px] w-20 sm:w-28 shrink-0" />
              <Skeleton className="hidden sm:block h-[18px] w-16 shrink-0" />
              <Skeleton className="h-[18px] w-10 shrink-0" />
              <Skeleton className="h-[18px] flex-1" />
            </div>
          ))}
        </div>
      </Card>
    </Bones>
  )
}

/** Attendance page skeleton */
export function AttendancePageSkeleton() {
  return (
    <LoadingRegion label="Loading attendance" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
        <PageTitle emblem="bell" title="Attendance" subtitle="Who raided, and how much attendance credit they have" />
      </div>
      <AttendanceContentSkeleton />
    </LoadingRegion>
  )
}

// =============================================================================
// AUDIT LOG
// =============================================================================

/**
 * Audit log below the header: the three stat cards and the activity feed
 * (a date header and its entries). Pass `label` when it stands alone.
 */
export function AuditLogContentSkeleton({ label }: { label?: string }) {
  return (
    <Bones label={label} className="space-y-6">
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="w-9 h-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-[22px] w-8" />
              <SkeletonText className="w-16 max-w-full text-xs" />
            </div>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-2 bg-background-subtle/50">
          <SkeletonText className="w-16 text-11" />
          <div className="flex-1 h-px bg-border" />
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 px-5 py-3.5">
            <Skeleton className="mt-0.5 w-8 h-8 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <SkeletonText className="w-64 max-w-full text-13" />
              <SkeletonText className="mt-0.5 w-40 max-w-full text-xs" />
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Skeleton className="h-5 w-20 rounded-full" />
              <SkeletonText className="w-[60px] text-xs" />
            </div>
          </div>
        ))}
      </Card>
    </Bones>
  )
}

/** Audit log page skeleton */
export function AuditLogPageSkeleton() {
  return (
    <LoadingRegion label="Loading the audit log" className={cn(PAGE_PADDING, 'space-y-6')}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-shrink-0">
          <Heading level={2} emblem="logbook">Audit log</Heading>
          <Text size="sm" color="muted" className="mt-1">
            Every change officers make in your guild.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-11 w-full sm:w-auto sm:flex-1 sm:min-w-56 rounded-pill" />
          <Skeleton className="h-11 w-36 rounded-pill" />
          <Skeleton className="h-11 w-32 rounded-pill" />
        </div>
      </div>
      <AuditLogContentSkeleton />
    </LoadingRegion>
  )
}

// =============================================================================
// SUBMISSIONS
// =============================================================================

/**
 * Submissions list skeleton
 */
export function SubmissionsListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <SubmissionCardSkeleton key={i} />
      ))}
    </div>
  )
}

/**
 * The phase bar on Loot Submissions: "All phases" and three phases, small
 * buttons, in the bar's reserved 46px.
 */
export function LootSubmissionsPhaseBarSkeleton() {
  return (
    <div className="px-4 sm:px-6 lg:px-8 py-1.5 min-h-[46px]">
      <div className="flex items-center gap-2 overflow-hidden pb-1">
        <Skeleton className="h-9 w-[100px] shrink-0 rounded-pill-sm" />
        <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
        <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
        <Skeleton className="h-9 w-20 shrink-0 rounded-pill-sm" />
      </div>
    </div>
  )
}

/**
 * Loot Submissions below the phase bar: the status filters, search and bulk
 * actions, then the list. Pass `label` when it stands alone.
 */
export function LootSubmissionsBodySkeleton({ label, count = 5 }: { label?: string; count?: number }) {
  return (
    <Bones label={label} className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-3 w-full sm:w-auto">
          <div className="flex gap-2">
            <Skeleton className="h-9 w-[46px] rounded-pill-sm" />
            <Skeleton className="h-9 w-[76px] rounded-pill-sm" />
            <Skeleton className="h-9 w-[86px] rounded-pill-sm" />
            <Skeleton className="h-9 w-[80px] rounded-pill-sm" />
          </div>
          <Skeleton className="h-9 w-full sm:w-52 rounded-pill-sm" />
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <Skeleton className="h-9 w-[108px] rounded-pill-sm" />
          <Skeleton className="h-9 w-[82px] rounded-pill-sm" />
        </div>
      </div>
      <SubmissionsListSkeleton count={count} />
    </Bones>
  )
}

/** Loot Submissions page skeleton */
export function LootSubmissionsPageSkeleton() {
  return (
    <LoadingRegion label="Loading loot submissions" className="font-poppins">
      <div className="p-4 sm:p-6 lg:p-8 pb-1.5 flex items-start justify-between gap-4">
        <PageTitle emblem="sealed-scrolls" title="Loot Submissions" subtitle="Review and manage character loot submissions" />
      </div>
      <LootSubmissionsPhaseBarSkeleton />
      <div className="px-4 sm:px-6 lg:px-8 pt-1.5 pb-6 space-y-6">
        <LootSubmissionsBodySkeleton />
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// GUILD SETTINGS
// =============================================================================

/**
 * Settings card skeleton for Guild Settings page
 */
export function SettingsCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="p-6 border-b border-border">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-56 mt-2" />
      </div>
      <div className="p-6 space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-9 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-9 rounded-xl" />
            <Skeleton className="h-9 rounded-xl" />
          </div>
        </div>
      </div>
    </Card>
  )
}

/**
 * Guild Settings below the header: eight cards for the page's eight
 * top-level sections.
 */
export function GuildSettingsContentSkeleton() {
  return (
    <div data-testid="guild-settings-skeleton" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {Array.from({ length: 8 }).map((_, i) => (
        <SettingsCardSkeleton key={i} />
      ))}
    </div>
  )
}

/** Guild Settings page skeleton */
export function GuildSettingsPageSkeleton() {
  return (
    <LoadingRegion label="Loading guild settings" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <PageTitle emblem="guild-crest" title="Guild settings" subtitle="Guild details, members, roles and Discord" />
      <GuildSettingsContentSkeleton />
    </LoadingRegion>
  )
}

// =============================================================================
// LOOT LIST
// =============================================================================

/**
 * Loot List bracket section skeleton
 */
export function LootListBracketSkeleton() {
  return (
    <Card className="overflow-hidden">
      {/* Bracket header */}
      <div className="bg-muted/30 px-4 py-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-3 w-48 mt-1" />
      </div>
      {/* Bracket rows */}
      <div className="divide-y divide-border">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-3 py-2.5">
            <Skeleton className="h-6 w-10 rounded" />
            <Skeleton className="h-10 w-64 rounded-pill" />
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-10 w-64 rounded-pill" />
            <Skeleton className="h-4 w-24 rounded" />
          </div>
        ))}
      </div>
    </Card>
  )
}

/**
 * Loot List content skeleton: four brackets
 */
export function LootListContentSkeleton() {
  return (
    <div className="space-y-6">
      <LootListBracketSkeleton />
      <LootListBracketSkeleton />
      <LootListBracketSkeleton />
      <LootListBracketSkeleton />
    </div>
  )
}

/**
 * The submission status banner under the phase tabs, while the list loads:
 * raid icon, status and two actions.
 */
export function LootListStatusBannerSkeleton() {
  return (
    <div className="px-4 sm:px-6 lg:px-8 pb-2">
      {/* The banner's own box: raid icon, phase and status, then the count and actions */}
      <div className="rounded-xl p-4 sm:p-6 border border-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 shrink-0 rounded-lg" />
            <div>
              <SkeletonText className="text-lg w-48" />
              <SkeletonText className="text-sm w-32 mt-0.5" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex min-h-6 w-full items-center sm:w-auto">
              <SkeletonText className="text-sm w-24" />
            </div>
            <Skeleton className="h-10 w-10 rounded-full" />
            <Skeleton className="h-11 w-28 rounded-pill" />
            <Skeleton className="h-11 w-40 rounded-pill" />
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Loot List page skeleton. The title always starts "Loot Lists"; the
 * character's name joins it once known.
 */
export function LootListPageSkeleton() {
  return (
    <LoadingRegion label="Loading your loot list" className="font-poppins">
      <div className="p-4 sm:p-6 lg:p-8 pb-1.5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <Heading level={1} emblem="quill">Loot Lists</Heading>
            <SkeletonText className="mt-1 w-80 max-w-full text-base" />
          </div>
          {/* How to rank */}
          <Skeleton className="h-11 w-[84px] sm:w-[136px] rounded-pill" />
        </div>
      </div>
      <div className="px-4 sm:px-6 lg:px-8 py-1.5">
        <TierTabsSkeleton />
      </div>
      <LootListStatusBannerSkeleton />
      <div className="px-4 sm:px-6 lg:px-8 pt-1.5 pb-6">
        <LootListContentSkeleton />
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// MASTER SHEET (LOOT RANKINGS)
// =============================================================================

/**
 * Master Sheet boss section skeleton
 */
export function MasterSheetBossSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      {/* Boss header - matches BossSection: px-5 py-3 with 24x24 icon */}
      <div className="flex items-center justify-between px-5 py-3">
        <div className="flex items-center gap-3">
          <Skeleton className="w-6 h-6 rounded" />
          <Skeleton className="h-[15px] w-36" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-4 rounded" />
        </div>
      </div>
      {/* Rankings table header */}
      <div className="border-t border-border bg-background-subtle px-5 py-2.5">
        <div className="flex items-center gap-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-12" />
          {Array.from({ length: 5 }).map((_, j) => (
            <Skeleton key={j} className="h-3 w-8" />
          ))}
        </div>
      </div>
      {/* Rankings rows */}
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-2.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-16" />
            <div className="flex gap-4 ml-auto">
              {Array.from({ length: 5 }).map((_, j) => (
                <Skeleton key={j} className="h-8 w-20 rounded" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

/**
 * Master Sheet content skeleton: four boss sections, about a raid tier's height
 */
export function MasterSheetContentSkeleton() {
  return (
    <div className="space-y-6">
      <MasterSheetBossSkeleton rows={5} />
      <MasterSheetBossSkeleton rows={4} />
      <MasterSheetBossSkeleton rows={3} />
      <MasterSheetBossSkeleton rows={4} />
    </div>
  )
}

/**
 * The boss quick-nav under the phase tabs: chips on desktop, a jump select and
 * two small buttons on a phone. Sticky like the real bar.
 */
export function MasterSheetBossNavSkeleton() {
  return (
    <div className="sticky top-[112px] sm:top-[56px] z-20 px-4 sm:px-6 lg:px-8 py-2.5 bg-background">
      <div className="hidden sm:flex gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 rounded-pill-sm flex-shrink-0" />
        ))}
      </div>
      <div className="sm:hidden flex gap-2">
        <Skeleton className="h-9 flex-1 rounded-xl" />
        <Skeleton className="h-9 w-20 rounded-pill-sm" />
        <Skeleton className="h-9 w-[88px] rounded-pill-sm" />
      </div>
    </div>
  )
}

/** Loot Rankings page skeleton */
export function MasterSheetPageSkeleton() {
  return (
    <LoadingRegion label="Loading loot rankings" className="font-poppins">
      <div className="p-4 sm:p-6 lg:p-8 pb-1.5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <PageTitle emblem="trophy" title="Loot Rankings" subtitle="All ranked players for each item" />
          <div className="flex flex-wrap items-center gap-2">
            {/* How scores work */}
            <Skeleton className="h-11 flex-1 sm:flex-none sm:w-44 rounded-pill" />
          </div>
        </div>
      </div>
      <div className="sticky top-14 sm:top-0 z-20 px-4 sm:px-6 lg:px-8 py-2.5 bg-background">
        <TierTabsSkeleton />
      </div>
      <MasterSheetBossNavSkeleton />
      <div className="px-4 sm:px-6 lg:px-8 pt-1.5 pb-6 space-y-6">
        <MasterSheetContentSkeleton />
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// CHARACTERS
// =============================================================================

/** One CharacterCard: avatar, name, class line, guild count */
function CharacterCardBones() {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="w-12 h-12 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <SkeletonText className="w-32 text-base" />
          <SkeletonText className="mt-1 w-40 text-13" />
          <SkeletonText className="mt-1 w-20 text-12" />
        </div>
      </div>
    </Card>
  )
}

/** My characters page skeleton */
export function ManageCharactersPageSkeleton() {
  return (
    <LoadingRegion label="Loading your characters" className={cn(PAGE_PADDING, 'space-y-6')}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageTitle emblem="helmet" title="My characters" subtitle="Your characters and the guilds they're in" />
        {/* Create character */}
        <Skeleton className="h-11 w-full sm:w-[176px] rounded-pill" />
      </div>
      <div className="space-y-4">
        <div>
          {/* "Main characters", Heading level 4 */}
          <Skeleton className="mb-4 mx-2 h-[22px] w-40" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CharacterCardBones />
            <CharacterCardBones />
          </div>
        </div>
      </div>
      <Card className="p-6">
        <SkeletonText className="mb-3 w-56 text-16" />
        <div className="space-y-2">
          {['w-72', 'w-60', 'w-80', 'w-72', 'w-96'].map((w, i) => (
            <SkeletonText key={i} className={cn('max-w-full text-14', w)} />
          ))}
        </div>
      </Card>
    </LoadingRegion>
  )
}

/** A form field: a large label and a default input */
function FieldBones({ label }: { label: string }) {
  return (
    <div>
      <Skeleton className={cn('mb-2 h-3.5', label)} />
      <Skeleton className="h-11 w-full rounded-pill" />
    </div>
  )
}

/** Edit character page skeleton */
export function EditCharacterPageSkeleton() {
  return (
    <LoadingRegion label="Loading character" className={PAGE_PADDING}>
      <div className="max-w-2xl mx-auto">
        <div className="mb-8">
          {/* Back to characters: a ghost button with no side padding, so only its words show */}
          <div className="mb-4 flex h-11 items-center">
            <Skeleton className="h-4 w-36" />
          </div>
          <PageTitle emblem="anvil" title="Edit character" subtitle="Update character details and settings" />
        </div>

        <Card className="p-6 mb-6">
          <div className="space-y-6">
            <FieldBones label="w-32" />
            <FieldBones label="w-16" />
            <FieldBones label="w-44" />
            <div>
              <div className="flex items-center justify-between mb-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-9 w-[116px] rounded-pill-sm" />
              </div>
              <SkeletonText lines={2} className="text-12" />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 mt-8">
            <Skeleton className="h-12 w-full sm:w-[164px] rounded-pill-lg" />
            <Skeleton className="h-12 w-full sm:w-[124px] rounded-pill-lg" />
          </div>
        </Card>

        <div className="bg-background-elevated border border-destructive/30 rounded-xl p-6">
          <Heading level={4} className="text-destructive mb-2">Danger zone</Heading>
          <SkeletonText lines={2} className="mb-4 text-14" />
          <Skeleton className="h-11 w-44 rounded-pill" />
        </div>
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// RAID TEAMS
// =============================================================================

/** Raid Teams page skeleton: header and two team cards */
export function RaidTeamsPageSkeleton() {
  return (
    <LoadingRegion label="Loading raid teams" className={cn(PAGE_PADDING, 'space-y-6')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Heading level={1} emblem="banners">Raid Teams</Heading>
          <Text color="muted" className="mt-1">Create teams and choose who raids on each one</Text>
        </div>
        {/* Create team */}
        <Skeleton className="h-11 w-[124px] shrink-0 rounded-pill" />
      </div>
      <div className="space-y-4">
        {[6, 4].map((members, i) => (
          <Card key={i} className="p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex min-w-0 items-center gap-3">
                <Skeleton className="w-3 h-3 shrink-0 rounded-full" />
                <SkeletonText className="w-28 text-md" />
                <SkeletonText className="hidden sm:block w-20 text-sm" />
                <SkeletonText className="hidden sm:block w-28 text-sm" />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Skeleton className="h-9 w-10 sm:w-[88px] rounded-pill-sm" />
                <Skeleton className="h-9 w-10 sm:w-[104px] rounded-pill-sm" />
                <Skeleton className="h-9 w-10 rounded-pill-sm" />
                <Skeleton className="h-9 w-10 rounded-pill-sm" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: members }).map((_, j) => (
                <Skeleton key={j} className="h-6 w-20 rounded-md" />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// RAID TRACKING
// =============================================================================

/**
 * Raid tracking page skeleton
 * Matches: flex-col sm:flex-row header with the real title + the bonus day
 * button and SegmentedControl, status legend row, week accordion headers, and
 * raid day cards.
 */
export function RaidTrackingPageSkeleton() {
  return (
    <LoadingRegion label="Loading raid tracking" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <PageTitle emblem="dragon-trophy" title="Raid Tracking" subtitle="Track attendance and record loot for each raid day" />
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Add bonus raid day */}
          <Skeleton className="h-11 w-[132px] sm:w-[184px] self-start rounded-pill" />
          {/* SegmentedControl: Tracking / Loot history */}
          <Skeleton className="h-11 w-56 self-start rounded-pill-sm" />
        </div>
      </div>

      {/* Legend row - matches status legend with 5 colored squares + labels (always;
          the skeleton renders before guildSettings loads, so it never speculates the
          conditional 6th "Signed Up" indicator gated on guildSettings?.use_signups) */}
      <div className="flex items-center gap-3 sm:gap-4">
        <Skeleton className="h-4 w-12" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-1">
            <Skeleton className="w-5 h-5 rounded" />
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>

      {/* Week accordion sections */}
      <div className="space-y-6">
        {/* First week - expanded with raid day cards */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-6 h-6 rounded flex-shrink-0" />
            <Skeleton className="h-[24px] w-72" />
            <div className="flex-1 h-[1px] bg-foreground/10" />
          </div>

          {/* Raid day cards (2 per week) */}
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-3 sm:gap-4">
                  <Skeleton className="w-5 h-5 rounded flex-shrink-0" />
                  <div>
                    <Skeleton className="h-[18px] w-56" />
                    <Skeleton className="h-4 w-40 mt-1" />
                  </div>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <Skeleton className="h-9 w-28 rounded-pill-sm" />
                  <Skeleton className="h-9 w-20 rounded-pill-sm" />
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Second collapsed week */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-6 h-6 rounded flex-shrink-0" />
            <Skeleton className="h-[24px] w-64" />
            <div className="flex-1 h-[1px] bg-foreground/10" />
          </div>
        </div>

        {/* Third collapsed week */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-6 h-6 rounded flex-shrink-0" />
            <Skeleton className="h-[24px] w-60" />
            <div className="flex-1 h-[1px] bg-foreground/10" />
          </div>
        </div>
      </div>
    </LoadingRegion>
  )
}

/**
 * An opened raid card whose saved attendance is still loading. It takes the
 * card's own raider counts, so the card keeps its height when the marks arrive.
 */
export function RaidMemberListSkeleton({ raiders, others = 0 }: { raiders: number; others?: number }) {
  const rows = (count: number) => Array.from({ length: count }).map((_, i) => (
    <Skeleton key={i} className="h-[38px] w-full rounded-lg" />
  ))
  return (
    <div data-testid="raid-member-list-skeleton" aria-hidden="true" className="border-t border-border px-4 sm:px-6 py-4">
      {raiders > 0 && <Skeleton className="mb-2 ml-auto h-9 w-36 rounded-pill-sm" />}
      <div className="space-y-1">
        {rows(raiders + others > 0 ? raiders : 3)}
        {others > 0 && (
          <>
            <div className="px-3 pt-4 pb-1"><Skeleton className="h-4 w-28" /></div>
            {rows(others)}
          </>
        )}
      </div>
    </div>
  )
}

/** Import raid data page skeleton */
export function RaidImportPageSkeleton() {
  return (
    <LoadingRegion label="Loading import" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <PageTitle emblem="scroll-crate" title="Import raid data" subtitle="Import raid tracking data from CSV files" />
      <Card className="p-6">
        <h2 className="text-24 font-semibold text-foreground mb-4">Import data from CSV</h2>
        <div className="space-y-4">
          <div>
            <Skeleton className="mb-2 h-[13px] w-24" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <div>
            <Skeleton className="mb-2 h-[13px] w-16" />
            <Skeleton className="h-[46px] w-full rounded-pill" />
          </div>
          <div className="bg-background-elevated rounded-xl p-4 space-y-2">
            <SkeletonText className="w-40 text-14" />
            <SkeletonText className="w-96 max-w-full text-13" />
            <SkeletonText className="w-20 text-13" />
            <Skeleton className="h-14 w-full rounded" />
          </div>
          <Skeleton className="h-11 w-full rounded-pill" />
        </div>
      </Card>
    </LoadingRegion>
  )
}

// =============================================================================
// LOOT MANAGEMENT
// =============================================================================

/** Loot Management's controls: the Items / Priorities / Donations tabs, Import and Loot settings */
function LootManagementControlsBones() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Skeleton className="h-11 w-[284px] rounded-pill-sm" />
      <Skeleton className="h-11 w-[108px] rounded-pill" />
      <Skeleton className="h-11 w-[150px] rounded-pill" />
    </div>
  )
}

/** Loot Management's Items tab below the header: five stat cards, six filters, item rows */
function LootItemsTabBones() {
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i} className="p-4">
            <SkeletonText className="w-20 text-sm" />
            <Skeleton className="mt-1 h-6 w-12" />
          </Card>
        ))}
      </div>

      {/* Filters: six small pill fields */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="mb-2 h-3 w-20" />
              <Skeleton className="h-9 w-full rounded-pill" />
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0">
            <Skeleton className="w-8 h-8 rounded shrink-0" />
            <Skeleton className="h-4 w-48 flex-1" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        ))}
      </Card>
    </>
  )
}

/**
 * Loot Management below its title, on the Items tab: the controls, stat cards,
 * filters and item rows. LootSettingsContent shows it under its own heading.
 * For the whole page (padding and title included) use LootManagementPageSkeleton.
 */
export function LootSettingsPageSkeleton() {
  return (
    <LoadingRegion label="Loading loot management" className="space-y-6">
      <LootManagementControlsBones />
      <LootItemsTabBones />
    </LoadingRegion>
  )
}

/** Loot Management page skeleton, on the Items tab (the default) */
export function LootManagementPageSkeleton() {
  return (
    <LoadingRegion label="Loading loot management" className={cn(PAGE_PADDING, 'space-y-6 font-poppins')}>
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
        <PageTitle emblem="loot-chest" title="Loot Management" subtitle="Loot items and how each one is classified" />
        <LootManagementControlsBones />
      </div>
      <LootItemsTabBones />
    </LoadingRegion>
  )
}

/** Import from spreadsheet page skeleton, on the upload step */
export function SheetImportPageSkeleton() {
  return (
    <LoadingRegion label="Loading import" className={cn(PAGE_PADDING, 'space-y-6 font-poppins max-w-4xl')}>
      <div>
        <Heading level={1} emblem="abacus">Import from spreadsheet</Heading>
        <Text color="secondary" className="mt-1">
          Bring your guild&apos;s loot settings over from the Master Sheet spreadsheet.
        </Text>
      </div>
      <div className="space-y-6">
        <Card className="px-4 sm:px-6 pt-6 pb-4 sm:pb-6">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Skeleton className="h-[18px] w-[18px] rounded" />
              <SkeletonText className="w-24 text-md" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-[18px] w-[18px] rounded" />
              <SkeletonText className="w-44 text-md" />
            </div>
          </div>
        </Card>
        <Card>
          <div className="p-4 sm:p-6 space-y-1.5">
            <Skeleton className="h-6 w-56" />
            <SkeletonText lines={2} className="text-base" />
          </div>
          <div className="px-4 sm:px-6 pb-4 sm:pb-6 space-y-3">
            <Skeleton className="h-[166px] w-full rounded-3xl" />
            <SkeletonText className="w-28 text-sm" />
            <Skeleton className="h-7 w-56 rounded-full" />
          </div>
        </Card>
        <div className="flex gap-3">
          <Skeleton className="h-11 w-[104px] rounded-pill" />
          <Skeleton className="h-11 w-[140px] rounded-pill" />
        </div>
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// EXPANSIONS
// =============================================================================

/** One phase card: header, deadline field and two raid rows */
function PhaseCardBones() {
  return (
    <Card className="overflow-hidden flex flex-col">
      <div className="flex items-center justify-between p-3 border-b border-border">
        <SkeletonText className="w-20 text-15" />
        <Skeleton className="h-[22px] w-20 rounded-full" />
      </div>
      <div className="p-3 space-y-3 flex-1">
        <div>
          <Skeleton className="mb-1.5 h-[11px] w-32" />
          <Skeleton className="h-9 w-full rounded-xl" />
        </div>
        <div className="space-y-1.5">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="p-2.5 rounded-lg bg-background-subtle">
              <div className="flex items-center gap-3">
                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <Skeleton className="w-6 h-6 shrink-0 rounded" />
                  <SkeletonText className="w-16 text-13" />
                </div>
                <Skeleton className="h-5 w-[72px] shrink-0 rounded-full" />
                <Skeleton className="h-5 w-[80px] shrink-0 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

/**
 * Expansion page skeleton: back button, the expansion banner, the current
 * phase and merging cards, and the phase cards.
 */
export function ExpansionPageSkeleton() {
  return (
    <LoadingRegion label="Loading expansion" className={cn(PAGE_PADDING, 'space-y-6')}>
      {/* Back */}
      <Skeleton className="h-11 w-[92px] rounded-pill" />

      {/* Banner */}
      <Card className="p-6 lg:py-12">
        <div className="flex items-start gap-4">
          <Skeleton className="w-16 h-16 shrink-0 rounded-lg" />
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex h-[1.2em] items-center text-2xl">
              <Skeleton className="h-[0.7em] w-56 max-w-full rounded-sm" />
            </div>
            <SkeletonText className="w-52 max-w-full text-sm" />
          </div>
        </div>
      </Card>

      {/* Current phase + merging */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="mb-2 h-[22px] w-36" />
            <SkeletonText lines={2} className="mb-4 text-sm" />
            {/* Phase buttons; merge groups are small rounded chips */}
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 4 }).map((_, j) => (
                <Skeleton key={j} className={i === 0 ? 'h-9 w-[92px] rounded-pill-sm' : 'h-9 w-14 rounded-lg'} />
              ))}
            </div>
          </Card>
        ))}
      </div>

      {/* Phase cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <PhaseCardBones />
        <PhaseCardBones />
        <PhaseCardBones />
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// HELP
// =============================================================================

/** Help center page skeleton */
export function HelpPageSkeleton({ categories = 5, popular = 5 }: { categories?: number; popular?: number }) {
  return (
    <LoadingRegion label="Loading the help center" className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="text-center mb-10">
        <ArtStage className="mx-auto mb-2 h-[min(200px,26vh)] max-w-xl">
          <PaintedArt name="tome" priority className="h-[92%] w-auto max-w-full" />
        </ArtStage>
        <Heading level={1} className="mb-3">
          How can we help?
        </Heading>
        <Text color="secondary" size="lg" className="max-w-xl mx-auto">
          Search the help articles, or start with a popular one
        </Text>
      </div>

      {/* Search */}
      <div className="max-w-xl mx-auto mb-10">
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>

      {/* Tip */}
      <SkeletonText className="mx-auto -mt-6 mb-10 w-72 max-w-full text-12" />

      {/* Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
        {Array.from({ length: categories }).map((_, i) => (
          <Card key={i} className="p-6">
            <div className="flex items-start gap-4">
              <Skeleton className="w-12 h-12 shrink-0 rounded-lg" />
              <div className="flex-1 min-w-0">
                <SkeletonText className="w-40 text-lg" />
                <SkeletonText className="mt-1 w-full text-sm" />
                <SkeletonText className="mt-3 w-20 text-xs" />
              </div>
              <Skeleton className="h-5 w-5 shrink-0" />
            </div>
          </Card>
        ))}
      </div>

      {/* Popular articles */}
      <Heading level={3} className="mb-4">
        Popular articles
      </Heading>
      <div className="grid gap-3">
        {Array.from({ length: popular }).map((_, i) => (
          <Card key={i} className="p-4">
            <SkeletonText className="mb-1 w-24 text-xs" />
            <SkeletonText className="w-64 max-w-full text-base" />
            <SkeletonText className="mt-1 w-full text-sm" />
          </Card>
        ))}
      </div>
    </LoadingRegion>
  )
}

/**
 * Help article page skeleton: the sidebar of categories (desktop), the
 * breadcrumb, and an article. `sidebarGroups` is the article count of each
 * help category, so the sidebar is the real sidebar's height.
 */
export function HelpArticlePageSkeleton({ sidebarGroups = [6, 6, 6, 6, 6] }: { sidebarGroups?: number[] }) {
  return (
    <LoadingRegion label="Loading article" className="p-4 sm:p-6 lg:px-8 lg:py-0 flex flex-col lg:flex-row">
      <div className="hidden lg:block">
        <div className="w-64 flex-shrink-0 pr-8 border-r border-border self-start sticky top-0 max-h-screen overflow-hidden py-4 sm:py-6 lg:py-8">
          {sidebarGroups.map((articles, i) => (
            <div key={i} className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Skeleton className="h-4 w-4 shrink-0" />
                <SkeletonText className="w-32 text-sm" />
              </div>
              <div className="space-y-1 ml-6">
                {Array.from({ length: articles }).map((_, j) => (
                  <div key={j} className="px-2 py-1.5">
                    <SkeletonText className={cn('text-sm', j % 3 === 0 ? 'w-36' : j % 3 === 1 ? 'w-28' : 'w-32')} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 lg:pl-8 lg:py-8 max-w-3xl">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 mb-6">
          <SkeletonText className="w-20 text-sm" />
          <SkeletonText className="w-28 text-sm" />
          <SkeletonText className="w-40 text-sm" />
        </div>

        {/* Article: title, a paragraph, a section, a list */}
        <div className="mb-4 flex h-[1.2em] items-center text-3xl">
          <Skeleton className="h-[0.7em] w-2/3 rounded-sm" />
        </div>
        <SkeletonText lines={3} className="mb-4 text-base" />
        <div className="mt-6 mb-3 flex h-[1.2em] items-center text-xl">
          <Skeleton className="h-[0.7em] w-1/3 rounded-sm" />
        </div>
        <SkeletonText lines={4} className="mb-4 text-base" />
        <div className="space-y-1 pl-4">
          <SkeletonText className="w-3/4 text-base" />
          <SkeletonText className="w-2/3 text-base" />
          <SkeletonText className="w-1/2 text-base" />
        </div>
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// UPDATES
// =============================================================================

/** Updates page skeleton: the horn, the title and four timeline entries */
export function UpdatesPageSkeleton() {
  return (
    <LoadingRegion label="Loading updates" className={PAGE_PADDING}>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 sm:gap-4 mb-8">
          <PaintedArt name="horn" priority sizes="160px" className="h-24 w-auto shrink-0 sm:h-36" />
          <div>
            <Heading level={1}>Updates</Heading>
            <Text color="muted" size="sm">What&apos;s new in LootList+</Text>
          </div>
        </div>

        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="relative pl-8 pb-8 last:pb-0">
            <div className="absolute left-[7px] top-2 bottom-0 w-px bg-border" />
            <div className="absolute left-0 top-1.5 w-[15px] h-[15px] rounded-full bg-background-elevated border-2 border-accent" />

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-background-subtle">
                <SkeletonText className="w-28 text-sm" />
                <Skeleton className="h-[22px] w-14 rounded" />
              </div>
              <div className="px-5 divide-y divide-border">
                {Array.from({ length: 3 }).map((_, j) => (
                  <div key={j} className="flex gap-3 py-3">
                    <div className="flex min-w-[90px] items-center gap-1.5">
                      <Skeleton className="h-3.5 w-3.5 shrink-0" />
                      <SkeletonText className="w-14 text-xs" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <SkeletonText className="w-3/4 text-sm" />
                      <SkeletonText className="mt-0.5 w-full text-sm" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        ))}
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// RESERVE
// =============================================================================

/** The reserve run list: unified cards with a title, badge and meta line */
export function ReserveRunListSkeleton({ label, count = 3 }: { label?: string; count?: number }) {
  return (
    <Bones label={label} className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} variant="unified">
          <div className="flex items-center gap-4">
            <Skeleton className="hidden sm:block w-12 h-12 shrink-0 rounded-lg" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-1.5">
                <SkeletonText className="w-48 max-w-full text-md" />
                <Skeleton className="h-[22px] w-14 shrink-0 rounded-full" />
              </div>
              <SkeletonText className="w-72 max-w-full text-12" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-9 w-[50px] rounded-pill-sm" />
              <Skeleton className="hidden sm:block h-9 w-[168px] rounded-pill-sm" />
            </div>
          </div>
        </Card>
      ))}
    </Bones>
  )
}

/** Reserve page skeleton */
export function ReservePageSkeleton() {
  return (
    <LoadingRegion label="Loading reserve runs" className={PAGE_PADDING}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <Heading level={1} emblem="ribbon-sword">Reserve</Heading>
          <Text color="muted" size="sm">Fast soft reserves for raids</Text>
        </div>
        {/* Create run */}
        <Skeleton className="h-11 w-full sm:w-[132px] rounded-pill" />
      </div>
      {/* Filters: all, open, locked, completed */}
      <div className="flex flex-wrap gap-2 mb-6">
        <Skeleton className="h-9 w-[52px] rounded-pill-sm" />
        <Skeleton className="h-9 w-[66px] rounded-pill-sm" />
        <Skeleton className="h-9 w-[76px] rounded-pill-sm" />
        <Skeleton className="h-9 w-[104px] rounded-pill-sm" />
      </div>
      <ReserveRunListSkeleton />
    </LoadingRegion>
  )
}

/**
 * Reserve run page skeleton: back button, the run header with an officer's
 * actions, the share link, the rules and the participants.
 */
export function ReserveRunPageSkeleton() {
  return (
    <LoadingRegion label="Loading reserve run" className={cn(PAGE_PADDING, 'space-y-6')}>
      {/* All runs */}
      <Skeleton className="h-9 w-[104px] rounded-pill-sm" />

      <Card variant="unified">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Skeleton className="hidden sm:block w-12 h-12 shrink-0 rounded-lg" />
            <div>
              <div className="flex items-center gap-3 mb-2">
                {/* Heading level 2: text-3xl at 1.2 */}
                <div className="flex h-[1.2em] items-center text-3xl">
                  <Skeleton className="h-[0.7em] w-56 rounded-sm" />
                </div>
                <Skeleton className="h-[22px] w-14 shrink-0 rounded-full" />
              </div>
              <SkeletonText className="w-80 max-w-full text-13" />
            </div>
          </div>
          <div className="flex flex-col items-stretch gap-2 flex-shrink-0 w-full sm:w-auto">
            <Skeleton className="h-9 w-full sm:w-[120px] rounded-pill-sm" />
            <Skeleton className="h-9 w-full sm:w-[120px] rounded-pill-sm" />
          </div>
        </div>
      </Card>

      {/* Share link */}
      <Card variant="unified">
        <SkeletonText className="mb-3 w-20 text-sm" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-11 flex-1 min-w-0 rounded-xl" />
          <Skeleton className="h-11 w-[124px] shrink-0 rounded-pill" />
          <Skeleton className="h-11 w-[184px] shrink-0 rounded-pill" />
        </div>
      </Card>

      {/* Rules */}
      <Card variant="unified">
        <div className="flex items-center justify-between mb-3">
          <SkeletonText className="w-12 text-sm" />
          <Skeleton className="h-9 w-[104px] rounded-pill-sm" />
        </div>
        <SkeletonText className="w-96 max-w-full text-13" />
      </Card>

      {/* Participants */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-border space-y-3">
          <SkeletonText className="w-28 text-sm" />
          <div className="flex flex-col sm:flex-row gap-2">
            <Skeleton className="h-11 flex-1 rounded-xl" />
            <Skeleton className="h-11 w-full sm:w-44 rounded-xl" />
          </div>
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-2 min-w-[140px]">
                <SkeletonText className="w-24 text-14" />
                <SkeletonText className="w-12 text-11" />
              </div>
              <div className="flex flex-wrap gap-1.5 flex-1">
                <Skeleton className="h-[22px] w-32 rounded" />
                <Skeleton className="h-[22px] w-28 rounded" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </LoadingRegion>
  )
}

/** A reserve run's audit log rows while they load */
export function ReserveAuditLogSkeleton() {
  return (
    <LoadingRegion label="Loading audit log" className="divide-y divide-border">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="px-5 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <SkeletonText className="w-20 text-12" />
              <SkeletonText className="w-24 text-12" />
            </div>
            <SkeletonText className="w-24 shrink-0 text-12" />
          </div>
          <SkeletonText className="mt-0.5 w-56 max-w-full text-xs" />
        </div>
      ))}
    </LoadingRegion>
  )
}

/**
 * The public reserve page (/reserve/join): the pinned LootList+ Reserve bar,
 * the run card with its painting, and the sign-up form.
 */
export function ReserveJoinPageSkeleton() {
  return (
    <LoadingRegion label="Loading reserve run" className="min-h-screen bg-background">
      <div className="sticky top-0 z-40 border-b border-border bg-background-elevated/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/images/landing/logo-landing.svg"
              alt=""
              width={88}
              height={14}
              className="logo-adaptive h-3.5 w-auto"
              priority
            />
            <span className="text-muted-foreground/60 text-14 font-light" aria-hidden="true">|</span>
            <span className="text-14 font-semibold text-muted-foreground">Reserve</span>
          </div>
          {/* Log in, or your name */}
          <Skeleton className="h-9 w-[84px] rounded-pill-sm" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
        <Card variant="unified">
          <div className="flex flex-col-reverse gap-4 md:flex-row md:items-center md:justify-between md:gap-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-4">
                <Skeleton className="w-14 h-14 shrink-0 rounded-lg" />
                <div className="flex-1 min-w-0">
                  <SkeletonText className="mb-1 w-28 text-xs" />
                  <div className="mb-2 flex h-[1.2em] items-center text-3xl">
                    <Skeleton className="h-[0.7em] w-64 max-w-full rounded-sm" />
                  </div>
                </div>
              </div>
              <SkeletonText className="mb-3 mt-3 w-72 max-w-full text-13" />
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-[22px] w-24 rounded-full" />
                <SkeletonText className="w-28 text-12" />
              </div>
            </div>
            <PaintedArt
              name="meetup"
              priority
              sizes="240px"
              className="mx-auto h-[132px] w-auto shrink-0 md:-my-2 md:mx-0 md:block md:h-[160px]"
            />
          </div>
        </Card>

        <Card variant="unified">
          {/* Heading level 3: text-2xl at 1.2 */}
          <div className="mb-4 flex h-[1.2em] items-center text-2xl">
            <Skeleton className="h-[0.7em] w-56 rounded-sm" />
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {['w-28', 'w-10'].map((w, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className={cn('h-[13px]', w)} />
                  <Skeleton className="h-11 w-full rounded-xl" />
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-[13px] w-10" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-[13px] w-32" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
            <Skeleton className="h-11 w-full rounded-pill" />
          </div>
        </Card>
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// ADMIN
// =============================================================================

/** The WoW Addon page skeleton */
export function AddonPageSkeleton() {
  return (
    <LoadingRegion label="Loading the addon page" className="p-8 space-y-6">
      <div>
        <Heading level={1} emblem="clockwork">WoW Addon</Heading>
        <Text color="secondary" className="mt-1">
          The addon shows who should get each drop and records loot and attendance while you raid.
        </Text>
      </div>
      <Card className="p-4">
        <div className="flex gap-3">
          <Skeleton className="mt-0.5 h-5 w-5 shrink-0" />
          <SkeletonText className="w-full max-w-xl text-sm" />
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i}>
            <div className="p-4 sm:p-6 space-y-1.5">
              <Skeleton className="h-6 w-40" />
              <SkeletonText className="w-64 max-w-full text-base" />
            </div>
            <div className="px-4 sm:px-6 pb-4 sm:pb-6 space-y-4">
              <div className="space-y-1">
                <SkeletonText className="w-40 text-sm" />
                <SkeletonText className="w-64 max-w-full text-sm" />
                <SkeletonText className="w-48 text-sm" />
              </div>
              <Skeleton className="h-11 w-full rounded-pill" />
            </div>
          </Card>
        ))}
      </div>
      <SkeletonText className="w-full max-w-2xl text-sm" />
    </LoadingRegion>
  )
}

/** One analytics stat card: label, number and a note */
function AnalyticsStatBones() {
  return (
    <Card className="px-4 sm:px-6 pt-5 pb-4">
      <SkeletonText className="mb-1 w-20 text-sm" />
      <Skeleton className="h-6 w-14" />
      <SkeletonText className="mt-1 w-24 text-xs" />
    </Card>
  )
}

/** One analytics card: a title and a few bar rows */
function AnalyticsCardBones({ rows = 4 }: { rows?: number }) {
  return (
    <Card>
      {/* CardTitle: text-2xl, leading-none */}
      <div className="p-4 sm:p-6">
        <Skeleton className="h-6 w-44" />
      </div>
      <div className="px-4 sm:px-6 pb-4 sm:pb-6 space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <SkeletonText className="w-32 shrink-0 text-sm" />
            <Skeleton className="h-5 flex-1 rounded-md" />
            <SkeletonText className="w-16 shrink-0 text-sm" />
          </div>
        ))}
      </div>
    </Card>
  )
}

/**
 * A Platform analytics tab (Blog, Funnel, Traffic, Revenue) while its data
 * loads: optional stat cards, then cards of bar rows.
 */
export function AnalyticsSectionSkeleton({ label, stats = 0, cards = 2, rows = 5 }: { label: string; stats?: number; cards?: number; rows?: number }) {
  return (
    <LoadingRegion label={label} className="space-y-6">
      {stats > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: stats }).map((_, i) => <AnalyticsStatBones key={i} />)}
        </div>
      )}
      {Array.from({ length: cards }).map((_, i) => <AnalyticsCardBones key={i} rows={rows} />)}
    </LoadingRegion>
  )
}

/** Platform analytics page skeleton, on the Guilds tab */
export function AnalyticsPageSkeleton() {
  return (
    <LoadingRegion label="Loading platform analytics" className="p-8 max-w-7xl mx-auto space-y-8">
      <div>
        <Heading level={1} emblem="crystal-ball">Platform analytics</Heading>
        <Text color="secondary">Usage metrics across all guilds</Text>
      </div>

      {/* Tabs: Guilds, Blog, Funnel, Traffic, Revenue */}
      <div className="flex gap-1 border-b border-border">
        {['w-[74px]', 'w-[62px]', 'w-[76px]', 'w-[78px]', 'w-[86px]'].map((w, i) => (
          <div key={i} className={cn('flex h-[38px] items-center px-4', w)}>
            <SkeletonText className="text-sm" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => <AnalyticsStatBones key={i} />)}
      </div>

      {/* Weekly activity */}
      <Card>
        <div className="p-4 sm:p-6">
          <Skeleton className="h-6 w-56" />
        </div>
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <SkeletonText className="mb-2 w-24 text-sm" />
              <Skeleton className="h-16 w-full rounded-md" />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnalyticsCardBones rows={6} />
        <AnalyticsCardBones rows={4} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnalyticsCardBones rows={5} />
        <AnalyticsCardBones rows={4} />
      </div>
    </LoadingRegion>
  )
}

// =============================================================================
// OUTSIDE THE APP SHELL
// =============================================================================

/**
 * The companion app's guild picker while it checks who you are and lists your
 * officer guilds: the centred card, its intro, two guild buttons, fine print.
 */
export function CompanionAuthorizePageSkeleton() {
  return (
    <LoadingRegion label="Loading your guilds" className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <div className="p-4 sm:p-6">
          <div className="flex h-[1.25em] items-center text-5xl">
            <Skeleton className="h-[0.7em] w-3/4 rounded-sm" />
          </div>
        </div>
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 flex flex-col gap-4">
          <SkeletonText lines={3} className="text-base" />
          <SkeletonText className="w-44 text-sm" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-[62px] w-full rounded-pill" />
            <Skeleton className="h-[62px] w-full rounded-pill" />
          </div>
          <SkeletonText lines={2} className="text-sm" />
        </div>
      </Card>
    </LoadingRegion>
  )
}
