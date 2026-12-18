'use client'

import { memo } from 'react'
import { RaidCardHeader } from './RaidCardHeader'
import { RaidMemberList } from './RaidMemberList'
import type { CellState } from './cell-state'
import type {
  AttendanceStatus,
  Member,
  RaidEvent,
  RaidLootEntry,
  UnlinkedAttendee,
} from './types'
import { Card } from '@/components/ui/card'

interface RaidCardProps {
  raid: RaidEvent
  isExpanded: boolean
  isPast: boolean
  today: string
  hasImportedData: boolean
  attendedCount: number
  signupCount: number
  lootCount: number
  members: Member[]
  attendanceMap: Record<string, AttendanceStatus> | undefined
  attendanceFailed?: boolean
  onRetryAttendance?: (raidId: string) => void
  loot: RaidLootEntry[] | undefined
  unlinkedAttendees: UnlinkedAttendee[] | undefined
  useSignups: boolean
  canPostDiscord: boolean
  canLinkWcl: boolean
  canRecordLoot: boolean
  isPostingDiscord: boolean
  isLinkingWcl: boolean
  isOpeningImport: boolean
  isOpeningRecordLoot: boolean
  onToggleExpanded: (raidId: string) => void
  onImport: (raid: RaidEvent, hasImportedData: boolean) => void | Promise<void>
  onRecordLoot: (raid: RaidEvent) => void | Promise<void>
  onPostToDiscord: (raidId: string) => void
  onLinkWcl: (raidId: string) => void
  onSkipDay: (raidId: string, isSkipped: boolean) => void
  onCycleStatus: (raidId: string, characterId: string, userId: string) => void
  onSetAttendanceStatus: (
    raidId: string,
    characterId: string,
    userId: string,
    state: CellState
  ) => void
  onToggleSignup: (raidId: string, characterId: string, userId: string) => void
  onRemoveFromAttendance: (raidId: string, characterId: string) => void
  onMarkAllAttended: (raidId: string, members: Member[]) => void
  onOpenReassign: (target: {
    raidId: string
    lootEntries: RaidLootEntry[]
    currentMember: Member
  }) => void
  onDeleteLootEntry: (lootId: string, raidId: string) => void
}

function RaidCardInner(props: RaidCardProps) {
  const {
    raid,
    isExpanded,
    isPast,
    today,
    hasImportedData,
    attendedCount,
    signupCount,
    lootCount,
    members,
    attendanceMap,
    attendanceFailed,
    onRetryAttendance,
    loot,
    unlinkedAttendees,
    useSignups,
    canPostDiscord,
    canLinkWcl,
    canRecordLoot,
    isPostingDiscord,
    isLinkingWcl,
    isOpeningImport,
    isOpeningRecordLoot,
    onToggleExpanded,
    onImport,
    onRecordLoot,
    onPostToDiscord,
    onLinkWcl,
    onSkipDay,
    onCycleStatus,
    onSetAttendanceStatus,
    onToggleSignup,
    onRemoveFromAttendance,
    onMarkAllAttended,
    onOpenReassign,
    onDeleteLootEntry,
  } = props

  return (
    <Card className="overflow-hidden">
      <RaidCardHeader
        raid={raid}
        isExpanded={isExpanded}
        isPast={isPast}
        today={today}
        hasImportedData={hasImportedData}
        attendedCount={attendedCount}
        signupCount={signupCount}
        lootCount={lootCount}
        canPostDiscord={canPostDiscord}
        canLinkWcl={canLinkWcl}
        canRecordLoot={canRecordLoot}
        isPostingDiscord={isPostingDiscord}
        isLinkingWcl={isLinkingWcl}
        isOpeningImport={isOpeningImport}
        isOpeningRecordLoot={isOpeningRecordLoot}
        onToggleExpanded={onToggleExpanded}
        onImport={onImport}
        onRecordLoot={onRecordLoot}
        onPostToDiscord={onPostToDiscord}
        onLinkWcl={onLinkWcl}
        onSkipDay={onSkipDay}
      />

      {isExpanded && !raid.is_skipped && (
        <RaidMemberList
          raidId={raid.id}
          members={members}
          attendanceMap={attendanceMap}
          attendanceFailed={attendanceFailed}
          onRetryAttendance={onRetryAttendance}
          loot={loot}
          unlinkedAttendees={unlinkedAttendees}
          useSignups={useSignups}
          onCycleStatus={onCycleStatus}
          onSetAttendanceStatus={onSetAttendanceStatus}
          onToggleSignup={onToggleSignup}
          onRemoveFromAttendance={onRemoveFromAttendance}
          onMarkAllAttended={onMarkAllAttended}
          onOpenReassign={onOpenReassign}
          onDeleteLootEntry={onDeleteLootEntry}
        />
      )}
    </Card>
  )
}

export const RaidCard = memo(RaidCardInner)
