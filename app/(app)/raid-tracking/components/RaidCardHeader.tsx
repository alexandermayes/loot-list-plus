'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  DiscordIcon,
  MoreVerticalIcon,
  PlusSignIcon,
  Upload01Icon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/loading-spinner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { parseDate } from '@/utils/date'
import type { RaidEvent } from './types'

interface RaidCardHeaderProps {
  raid: RaidEvent
  /** Whose raid this is, when the page shows more than one team. */
  teamLabel?: string
  isExpanded: boolean
  isPast: boolean
  today: string
  hasImportedData: boolean
  attendedCount: number
  signupCount: number
  lootCount: number
  canPostDiscord: boolean
  canLinkWcl: boolean
  canRecordLoot: boolean
  isPostingDiscord: boolean
  isLinkingWcl: boolean
  isOpeningImport: boolean
  isOpeningRecordLoot: boolean
  /** The unskip request for this raid day is running. */
  isUnskipping?: boolean
  onToggleExpanded: (raidId: string) => void
  onImport: (raid: RaidEvent, hasImportedData: boolean) => void | Promise<void>
  onRecordLoot: (raid: RaidEvent) => void | Promise<void>
  onPostToDiscord: (raidId: string) => void
  onLinkWcl: (raidId: string) => void
  onSkipDay: (raidId: string, isSkipped: boolean) => void
}

export function RaidCardHeader({
  raid,
  teamLabel,
  isExpanded,
  isPast,
  today,
  hasImportedData,
  attendedCount,
  signupCount,
  lootCount,
  canPostDiscord,
  canLinkWcl,
  canRecordLoot,
  isPostingDiscord,
  isLinkingWcl,
  isOpeningImport,
  isOpeningRecordLoot,
  isUnskipping = false,
  onToggleExpanded,
  onImport,
  onRecordLoot,
  onPostToDiscord,
  onLinkWcl,
  onSkipDay,
}: RaidCardHeaderProps) {
  return (
    <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
      <div className="flex items-center gap-3 sm:gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onToggleExpanded(raid.id)}
          // Two teams' raids can share a date, so the date alone does not say which.
          aria-label={`${isExpanded ? 'Hide' : 'Show'} raiders${teamLabel ? ` for ${teamLabel}` : ''}`}
          aria-expanded={isExpanded}
          className="text-foreground hover:text-accent transition-colors h-auto w-auto p-0"
        >
          {isExpanded ? (
            <HugeiconsIcon icon={ArrowUp01Icon} size={20} />
          ) : (
            <HugeiconsIcon icon={ArrowDown01Icon} size={20} />
          )}
        </Button>
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3
              className={`text-18 font-bold ${
                raid.is_skipped ? 'line-through opacity-50' : 'text-foreground'
              }`}
            >
              {/* The date opens the day too: the chevron alone was a small
                  target and easy to miss on a raid night. */}
              <button
                type="button"
                onClick={() => onToggleExpanded(raid.id)}
                className="text-left rounded hover:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {parseDate(raid.raid_date).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </button>
            </h3>
            {teamLabel && (
              <Badge variant="outline" className="max-w-48" title={teamLabel}>
                <span className="truncate">{teamLabel}</span>
              </Badge>
            )}
            {raid.is_skipped && (
              <Badge variant="destructive-subtle">Skipped: {raid.skip_reason}</Badge>
            )}
            {raid.is_bonus && !raid.is_skipped && (
              <Badge variant="accent-subtle">Bonus</Badge>
            )}
            {!isPast && !raid.is_skipped && raid.raid_date === today && (
              <Badge variant="accent">Today</Badge>
            )}
            {hasImportedData && !raid.is_skipped && (
              <Badge variant="success-subtle">Imported</Badge>
            )}
          </div>
          {!raid.is_skipped && (
            <p className="text-foreground-muted text-13 mt-1">
              {attendedCount} attended • {signupCount} signed up
              {lootCount > 0 && (
                <span className="text-quality-epic"> • {lootCount} loot</span>
              )}
              {raid.wcl_report_code && (
                <span>
                  {' '}
                  •{' '}
                  <a
                    href={`https://classic.warcraftlogs.com/reports/${raid.wcl_report_code}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-wcl hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    WCL Report
                  </a>
                </span>
              )}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:flex-shrink-0">
        {!raid.is_skipped && canRecordLoot && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onRecordLoot(raid)}
            loading={isOpeningRecordLoot}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={16} />
            <span className="hidden sm:inline">Record loot</span>
            <span className="sm:hidden">Loot</span>
          </Button>
        )}
        {!raid.is_skipped && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onImport(raid, hasImportedData)}
            loading={isOpeningImport}
            className={
              hasImportedData ? 'border-success/50 text-success hover:bg-success/20' : ''
            }
          >
            <HugeiconsIcon icon={Upload01Icon} size={16} />
            <span className="hidden sm:inline">
              {hasImportedData ? 'Edit import' : 'Import data'}
            </span>
            <span className="sm:hidden">{hasImportedData ? 'Edit' : 'Import'}</span>
          </Button>
        )}
        {!raid.is_skipped && hasImportedData && canPostDiscord && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPostToDiscord(raid.id)}
            loading={isPostingDiscord}
            className="border-brand-discord/50 text-brand-discord hover:bg-brand-discord/10"
          >
            <HugeiconsIcon icon={DiscordIcon} size={16} />
            <span className="hidden sm:inline">Post to Discord</span>
            <span className="sm:hidden">Discord</span>
          </Button>
        )}
        {raid.is_skipped ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onSkipDay(raid.id, raid.is_skipped)}
            loading={isUnskipping}
            className="bg-destructive/30 hover:bg-destructive/40"
          >
            Unskip
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                aria-label="More raid actions"
                className="px-2"
              >
                <HugeiconsIcon icon={MoreVerticalIcon} size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {hasImportedData && canLinkWcl && (
                <DropdownMenuItem
                  onClick={() => onLinkWcl(raid.id)}
                  disabled={isLinkingWcl}
                  aria-busy={isLinkingWcl || undefined}
                  className="gap-2"
                >
                  {isLinkingWcl && <Spinner size="sm" />}
                  Link WCL
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => onSkipDay(raid.id, false)}
                className="text-destructive focus:text-destructive"
              >
                Skip day
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}
