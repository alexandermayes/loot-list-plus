import { guildToday } from '@/domain/scoring'
import { toDateString } from '@/utils/date'

/** Hours after midnight that belong to the night before, as for the addon's raid nights (lib/addon/raid-night.ts). */
const ROLLOVER_HOURS = 6

/**
 * The raid night (YYYY-MM-DD) an award made now belongs to. An award goes to
 * the newest raid up to this date.
 *
 * It is not `guildToday`: that changes at midnight, mid-raid, and it runs ahead
 * for a guild west of its stored zone. A Pacific guild still on the New York
 * default is on Tuesday there from 21:00 on Monday, so its Monday awards went
 * to Tuesday's raid. The officer's own clock counts too, because the stored
 * zone can also be too far west: an evening in Sydney is before 06:00 in New
 * York. The later of the two nights is right in both cases.
 */
export function awardRaidNight(timeZone: string | null | undefined, now: Date = new Date()): string {
  const beforeRollover = new Date(now.getTime() - ROLLOVER_HOURS * 3_600_000)
  const guildNight = guildToday(timeZone, beforeRollover)
  const officerNight = toDateString(beforeRollover)
  return guildNight > officerNight ? guildNight : officerNight
}

/** The newest raid on or before `night`, or null when there is none. */
export function awardRaidId(raids: { id: string; raid_date: string }[], night: string): string | null {
  let newest: { id: string; raid_date: string } | null = null
  for (const raid of raids) {
    if (raid.raid_date <= night && (!newest || raid.raid_date > newest.raid_date)) newest = raid
  }
  return newest?.id ?? null
}
