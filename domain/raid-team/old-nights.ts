import type { ScheduleHistoryEntry } from './types'

/** A team's raid days now, and the ones it had before. */
export interface TeamNights {
  id: string
  /** The days of the week the team raids now (resolveRaidDays). */
  raidDays: number[]
  history: ScheduleHistoryEntry[] | null | undefined
}

/**
 * The raids on nights a team has since moved away from: off its raid days now,
 * on the ones it had that night. Its own raids and raids with no team.
 *
 * Only count the ones someone is marked on. Raid Tracking adds an empty raid for
 * every night in the history, and the history can hold nights the team never
 * raided: it is saved from guild_settings, which can differ from the expansion's
 * raid days. For the same reason the latest entry is never used. The team's raid
 * days now come from its settings, and a team that follows the guild does not
 * get a new entry when the guild changes its days.
 */
export function findOldNightRaids(
  raids: ReadonlyArray<{ id: string; raid_date: string; raid_team_id?: string | null }>,
  team: TeamNights,
): string[] {
  const [latest, ...earlier] = [...(team.history ?? [])].reverse()
  if (earlier.length === 0 || team.raidDays.length === 0) return []

  return raids.filter(raid => {
    if (raid.raid_team_id != null && raid.raid_team_id !== team.id) return false
    if (raid.raid_date >= latest.effective_from) return false
    const [year, month, date] = raid.raid_date.split('-').map(Number)
    const day = new Date(year, month - 1, date).getDay()
    if (team.raidDays.includes(day)) return false
    return earlier.find(entry => entry.effective_from <= raid.raid_date)?.days.includes(day) ?? false
  }).map(raid => raid.id)
}
