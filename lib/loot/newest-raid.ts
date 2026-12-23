/** The raid the Master Sheet saves an award to. */
export interface AwardRaid {
  id: string
  /**
   * True with "All teams" selected: the newest raid of any team, which nobody
   * picked. The raider awarded may have been at another one that night, so the
   * server decides for a raider on several teams (GH #619).
   */
  guessed: boolean
}

interface DatedRaid {
  id: string
  raid_date: string
  raid_team_id: string | null
  is_bonus: boolean
}

/**
 * The newest of the raids a sheet counts. Several can share a date, and the
 * database returns those in any order, so the rest of the choice is fixed: the
 * selected team's own raid before one for every team, a scheduled raid before a
 * bonus one, then the lowest id.
 */
export function newestRaid<T extends DatedRaid>(raids: readonly T[], teamId: string | null): T | undefined {
  const notOwn = (raid: T) => (teamId !== null && raid.raid_team_id !== teamId ? 1 : 0)
  return [...raids].sort((a, b) =>
    b.raid_date.localeCompare(a.raid_date)
    || notOwn(a) - notOwn(b)
    || Number(a.is_bonus) - Number(b.is_bonus)
    || a.id.localeCompare(b.id))[0]
}
