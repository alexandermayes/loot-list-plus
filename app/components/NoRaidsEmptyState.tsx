import { EmptyState } from '@/components/ui/empty-state'
import { Castle01Icon } from '@hugeicons/core-free-icons'
import type { GameVersion } from '@/domain/expansion/game'

/**
 * Shown when the guild has no raid tier turned on. Generic on purpose for
 * Classic guilds; it names no expansion. A Forever guild has no "expansion" of
 * its own to name (D-03). Its raids are all open, so an empty page there means
 * an officer turned them off, and the wording says how to get them back.
 */
const COPY = {
  classic: {
    title: 'No raids yet',
    description: 'This expansion has no raids open yet. Loot lists and rankings show up here once raids open.',
  },
  forever: {
    title: 'No raids turned on',
    description: 'Loot lists and rankings show up here once an officer turns on a raid in Guild Settings.',
  },
} satisfies Record<GameVersion, { title: string; description: string }>

interface NoRaidsEmptyStateProps {
  size?: 'compact' | 'default' | 'lg'
  className?: string
  game?: GameVersion
}

export function NoRaidsEmptyState({ size = 'default', className, game = 'classic' }: NoRaidsEmptyStateProps) {
  return (
    <EmptyState
      icon={Castle01Icon}
      {...COPY[game]}
      variant="card"
      size={size}
      className={className}
    />
  )
}
