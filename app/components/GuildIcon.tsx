'use client'

import { useState, type ReactNode } from 'react'
import Image from 'next/image'

// One refresh per dead logo per page load, shared by every place that shows it.
const refreshes = new Map<string, Promise<string | null>>()

function refreshGuildIcon(guildId: string, deadSrc: string): Promise<string | null> {
  const key = `${guildId}|${deadSrc}`
  const pending = refreshes.get(key)
  if (pending) return pending

  const refresh = fetch('/api/guilds/refresh-icon', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guild_id: guildId }),
  })
    .then(async (response) => {
      if (!response.ok) return null
      const { icon_url: iconUrl } = await response.json()
      return typeof iconUrl === 'string' && iconUrl !== deadSrc ? iconUrl : null
    })
    .catch(() => null)
  refreshes.set(key, refresh)
  return refresh
}

interface GuildIconProps {
  guildId: string
  src: string | null | undefined
  alt: string
  /** Rendered width and height in pixels. */
  size: number
  className?: string
  /** Shown when the guild has no logo, or its logo cannot be loaded. */
  fallback: ReactNode
}

/**
 * A guild's saved Discord logo. The saved URL goes dead when the Discord server
 * changes its icon, so a failed load asks the server for the current one and
 * shows the fallback unless that works.
 */
export function GuildIcon({ guildId, src, alt, size, className, fallback }: GuildIconProps) {
  const [dead, setDead] = useState<{ src: string; replacement: string | null } | null>(null)

  // Keyed to the URL that failed, so a new saved logo gets its own try.
  const shown = src && dead?.src === src ? dead.replacement : src
  if (!src || !shown) return <>{fallback}</>

  const handleError = () => {
    setDead({ src, replacement: null })
    if (shown !== src) return
    void refreshGuildIcon(guildId, src).then((replacement) => {
      if (replacement) setDead({ src, replacement })
    })
  }

  return (
    <Image
      key={shown}
      src={shown}
      alt={alt}
      width={size}
      height={size}
      className={className}
      onError={handleError}
    />
  )
}
