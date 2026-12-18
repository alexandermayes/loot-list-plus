'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { getRoleDisplayName, type Role } from '@/domain/loot/spec-role-mapping'

type Points = Record<string, number | null>
type SpecRow = { id: string; name: string; class: { name: string } | { name: string }[] | null }

interface PrioritySummaryProps {
  priority: { role_priorities: Points; class_priorities: Points; character_priorities: Points }
  /** Names of the raiders listed for this item, by character id. */
  raiderNames: ReadonlyMap<string, string>
}

/** Most points first. The stored values are points added to the Loot Score, not ranks. */
function entries(points: Points): [string, number][] {
  return Object.entries(points ?? {})
    .filter((entry): entry is [string, number] => entry[1] != null && Number(entry[1]) !== 0)
    .sort(([, a], [, b]) => b - a)
}

/** Names what is known and counts the rest. An id never reaches the screen. */
function describe(list: [string, number][], nameOf: (id: string) => string | undefined, noun: string): string {
  const named = list.flatMap(([id, points]) => {
    const name = nameOf(id)
    return name ? [`${name} (${points > 0 ? '+' : ''}${points})`] : []
  })
  const rest = list.length - named.length
  if (rest === 0) return named.join(', ')
  const others = `${rest} ${named.length > 0 ? 'other ' : ''}${noun}${rest === 1 ? '' : 's'}`
  return [...named, others].join(', ')
}

export function PrioritySummary({ priority, raiderNames }: PrioritySummaryProps) {
  const roles = entries(priority.role_priorities)
  const specs = entries(priority.class_priorities)
  const raiders = entries(priority.character_priorities)
  const specIds = specs.map(([id]) => id).join(',')
  const [specNames, setSpecNames] = useState<ReadonlyMap<string, string>>(new Map())

  useEffect(() => {
    if (!specIds) return
    let stale = false
    const load = async () => {
      const { data } = await createClient()
        .from('class_specs')
        .select('id, name, class:wow_classes(name)')
        .in('id', specIds.split(','))
      if (stale || !data) return
      setSpecNames(new Map((data as SpecRow[]).map(spec => {
        const wowClass = Array.isArray(spec.class) ? spec.class[0] : spec.class
        return [spec.id, [spec.name, wowClass?.name].filter(Boolean).join(' ')]
      })))
    }
    // Without the names the line still says how many specs have priority.
    load().catch(() => {})
    return () => { stale = true }
  }, [specIds])

  const lines = [
    { label: 'Role', text: describe(roles, role => getRoleDisplayName(role as Role) || role, 'role') },
    { label: 'Spec', text: describe(specs, id => specNames.get(id), 'spec') },
    { label: 'Raider', text: describe(raiders, id => raiderNames.get(id), 'raider') },
  ].filter(line => line.text)

  if (lines.length === 0) return null

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-12 text-muted-foreground">
      {lines.map(line => (
        <span key={line.label}>
          <span className="text-foreground-secondary font-medium">{line.label}:</span> {line.text}
        </span>
      ))}
    </div>
  )
}
