'use client'

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { selectVariants } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { countOf } from '@/lib/count-of'

interface Team { id: string; name: string }

/** The teams one character is on. Each tick saves on its own, and the menu stays open for the next one. */
export function TeamPicker({ characterName, teams, teamIds, saving, onToggle, className }: {
  characterName: string
  teams: readonly Team[]
  teamIds: readonly string[]
  saving: boolean
  onToggle: (team: Team, onTeam: boolean) => void
  className?: string
}) {
  const on = teams.filter(team => teamIds.includes(team.id))
  const label = on.length === 0 ? 'No team' : on.length === 1 ? on[0].name : countOf(on.length, 'team')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Teams for ${characterName}: ${on.map(team => team.name).join(', ') || 'none'}`}
        className={cn(selectVariants({ size: 'sm' }), 'items-center text-left', className)}
      >
        <span className="truncate">{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="max-h-72 max-w-[min(18rem,calc(100vw-2rem))] overflow-y-auto">
        {teams.map(team => {
          const onTeam = teamIds.includes(team.id)
          return (
            <DropdownMenuCheckboxItem
              key={team.id}
              checked={onTeam}
              disabled={saving}
              onCheckedChange={checked => onToggle(team, checked)}
              onSelect={event => event.preventDefault()}
              className="min-h-9 text-13"
            >
              <span className="min-w-0 break-words">{team.name}</span>
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
