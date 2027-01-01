import type { ReactElement } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  GuildSettingsContentSkeleton,
  RaidTrackingPageSkeleton,
  LootListBracketSkeleton,
  NeedPickerSkeleton,
  RaidMemberListSkeleton,
  AppPageSkeleton,
  AttendancePageSkeleton,
  AuditLogPageSkeleton,
  ManageCharactersPageSkeleton,
  EditCharacterPageSkeleton,
  GuildSettingsPageSkeleton,
  HelpPageSkeleton,
  HelpArticlePageSkeleton,
  LootListPageSkeleton,
  LootManagementPageSkeleton,
  LootSettingsPageSkeleton,
  LootSubmissionsPageSkeleton,
  MasterSheetPageSkeleton,
  DashboardContentSkeleton,
  ProfilePageSkeleton,
  RaidTeamsPageSkeleton,
  RaidImportPageSkeleton,
  ReservePageSkeleton,
  ReserveRunPageSkeleton,
  ReserveJoinPageSkeleton,
  UpdatesPageSkeleton,
  ExpansionPageSkeleton,
  SheetImportPageSkeleton,
  AddonPageSkeleton,
  AnalyticsPageSkeleton,
  AnalyticsSectionSkeleton,
  CompanionAuthorizePageSkeleton,
  AttendanceContentSkeleton,
  AuditLogContentSkeleton,
  DashboardDataSkeleton,
  ProfileAccountSkeleton,
  ReserveRunListSkeleton,
  ReserveAuditLogSkeleton,
} from '../skeletons'

describe('skeletons', () => {
  it('GuildSettingsContentSkeleton renders 8 card placeholders, matching the real guild-settings page 8 top-level sections', () => {
    const { container } = render(<GuildSettingsContentSkeleton />)

    expect(container.firstElementChild?.children.length).toBe(8)
  })

  it("RaidTrackingPageSkeleton's legend renders exactly 5 swatch placeholder groups, each pairing one square Skeleton with one label Skeleton", () => {
    const { container } = render(<RaidTrackingPageSkeleton />)

    expect(container.querySelectorAll('.flex.items-center.gap-1').length).toBe(5)
  })

  it("LootListBracketSkeleton's bracket header carries neither former left-border utility class", () => {
    const { container } = render(<LootListBracketSkeleton />)

    expect(container.innerHTML).not.toContain('border-l-4')
    expect(container.innerHTML).not.toContain('border-l-muted')
  })

  it('NeedPickerSkeleton renders exactly five row shapes, one for each pick of the need picker', () => {
    const { container } = render(<NeedPickerSkeleton />)

    expect(container.querySelectorAll('[data-testid="need-picker-skeleton-row"]').length).toBe(5)
  })

  it('RaidMemberListSkeleton renders one row for each raider, and one for each raider from outside the team', () => {
    const { container } = render(<RaidMemberListSkeleton raiders={4} others={2} />)

    expect(container.querySelectorAll('.space-y-1 > .rounded-lg').length).toBe(6)
  })

  // Each page skeleton is a whole screen: one announced region named for the page.
  const pageSkeletons: [string, ReactElement, string][] = [
    ['AppPageSkeleton', <AppPageSkeleton key="app" />, 'Loading page'],
    ['AttendancePageSkeleton', <AttendancePageSkeleton key="attendance" />, 'Loading attendance'],
    ['AuditLogPageSkeleton', <AuditLogPageSkeleton key="audit" />, 'Loading the audit log'],
    ['ManageCharactersPageSkeleton', <ManageCharactersPageSkeleton key="chars" />, 'Loading your characters'],
    ['EditCharacterPageSkeleton', <EditCharacterPageSkeleton key="edit" />, 'Loading character'],
    ['GuildSettingsPageSkeleton', <GuildSettingsPageSkeleton key="guild" />, 'Loading guild settings'],
    ['HelpPageSkeleton', <HelpPageSkeleton key="help" />, 'Loading the help center'],
    ['HelpArticlePageSkeleton', <HelpArticlePageSkeleton key="article" />, 'Loading article'],
    ['LootListPageSkeleton', <LootListPageSkeleton key="loot-list" />, 'Loading your loot list'],
    ['LootManagementPageSkeleton', <LootManagementPageSkeleton key="loot-mgmt" />, 'Loading loot management'],
    ['LootSubmissionsPageSkeleton', <LootSubmissionsPageSkeleton key="subs" />, 'Loading loot submissions'],
    ['MasterSheetPageSkeleton', <MasterSheetPageSkeleton key="sheet" />, 'Loading loot rankings'],
    ['DashboardContentSkeleton', <DashboardContentSkeleton key="dash" />, 'Loading your dashboard'],
    ['ProfilePageSkeleton', <ProfilePageSkeleton key="profile" />, 'Loading your profile'],
    ['RaidTeamsPageSkeleton', <RaidTeamsPageSkeleton key="teams" />, 'Loading raid teams'],
    ['RaidTrackingPageSkeleton', <RaidTrackingPageSkeleton key="tracking" />, 'Loading raid tracking'],
    ['RaidImportPageSkeleton', <RaidImportPageSkeleton key="raid-import" />, 'Loading import'],
    ['ReservePageSkeleton', <ReservePageSkeleton key="reserve" />, 'Loading reserve runs'],
    ['ReserveRunPageSkeleton', <ReserveRunPageSkeleton key="run" />, 'Loading reserve run'],
    ['ReserveJoinPageSkeleton', <ReserveJoinPageSkeleton key="join" />, 'Loading reserve run'],
    ['UpdatesPageSkeleton', <UpdatesPageSkeleton key="updates" />, 'Loading updates'],
    ['ExpansionPageSkeleton', <ExpansionPageSkeleton key="expansion" />, 'Loading expansion'],
    ['SheetImportPageSkeleton', <SheetImportPageSkeleton key="sheet-import" />, 'Loading import'],
    ['AddonPageSkeleton', <AddonPageSkeleton key="addon" />, 'Loading the addon page'],
    ['AnalyticsPageSkeleton', <AnalyticsPageSkeleton key="analytics" />, 'Loading platform analytics'],
    ['CompanionAuthorizePageSkeleton', <CompanionAuthorizePageSkeleton key="companion" />, 'Loading your guilds'],
  ]

  it.each(pageSkeletons)('%s is one status region labelled for its page', (_name, element, label) => {
    const { container } = render(element)

    const regions = screen.getAllByRole('status')
    expect(regions).toHaveLength(1)
    expect(regions[0]).toBe(container.firstElementChild)
    expect(regions[0]).toHaveAttribute('aria-busy', 'true')
    expect(regions[0]).toHaveTextContent(label)
  })

  it('page skeletons show fixed titles as real headings, so the title never swaps', () => {
    render(<AttendancePageSkeleton />)
    expect(screen.getByRole('heading', { level: 1, name: 'Attendance' })).toBeInTheDocument()
  })

  it('page skeletons use the pill radius tokens, never the raw 40px or 52px literals', () => {
    for (const [, element] of pageSkeletons) {
      const { container, unmount } = render(element)
      expect(container.innerHTML).not.toMatch(/rounded-\[(40|52)px\]/)
      unmount()
    }
  })

  it('region skeletons announce themselves only when given a label, so a page skeleton never nests a second region', () => {
    const regions: ReactElement[] = [
      <AttendanceContentSkeleton key="a" />,
      <AuditLogContentSkeleton key="b" />,
      <DashboardDataSkeleton key="c" />,
      <ProfileAccountSkeleton key="d" />,
      <ReserveRunListSkeleton key="e" />,
    ]
    for (const element of regions) {
      const { unmount } = render(element)
      expect(screen.queryByRole('status')).toBeNull()
      unmount()
    }

    render(<ReserveRunListSkeleton label="Loading reserve runs" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading reserve runs')
  })

  it('section skeletons that stand alone announce what they load', () => {
    const { unmount } = render(<AnalyticsSectionSkeleton label="Loading blog data" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading blog data')
    unmount()

    render(<ReserveAuditLogSkeleton />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading audit log')
  })

  it("LootSettingsPageSkeleton is the body under LootSettingsContent's own heading, so it carries no title of its own", () => {
    render(<LootSettingsPageSkeleton />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Loading loot management')
  })

  it('HelpArticlePageSkeleton draws one sidebar row per article in each category', () => {
    const { container } = render(<HelpArticlePageSkeleton sidebarGroups={[3, 2]} />)

    expect(container.querySelectorAll('.ml-6 > .px-2').length).toBe(5)
  })
})
