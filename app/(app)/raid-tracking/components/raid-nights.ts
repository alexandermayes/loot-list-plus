/**
 * Which raid days Raid Tracking shows, and which raiders belong on each.
 *
 * A guild with raid teams stores one raid event per team per night, so two
 * teams raiding on the same Thursday are two events. Raid Tracking used to
 * keep one event per date, which hid every other team's raid that night and
 * any attendance already saved on it. The Attendance page has always kept
 * them apart by date and team; this module does the same.
 */

import { getCellState } from './cell-state'
import type { AttendanceStatus, Member, RaidEvent, RaidLootEntry } from './types'

/** The raiders on one raid card. */
export interface RaidRoster {
  /** The raid's own raiders, the ones "Mark all attended" covers. */
  raiders: Member[]
  /** Raiders who could still be marked here: backups, fill-ins. */
  others: Member[]
}

/**
 * Two events with the same key are copies of one raid day. In a guild with no
 * teams that is the date. With teams it is the date and the team.
 */
export function raidDayKey(raid: RaidEvent, splitByTeam: boolean): string {
  return splitByTeam ? `${raid.raid_date}|${raid.raid_team_id ?? ''}` : raid.raid_date
}

/**
 * Orders raids that share a date: the teams in their own order, then a raid
 * day that belongs to no team.
 */
export function compareRaidTeams(a: RaidEvent, b: RaidEvent, teamIds: string[]): number {
  const place = (raid: RaidEvent) => {
    const index = raid.raid_team_id ? teamIds.indexOf(raid.raid_team_id) : -1
    return index === -1 ? teamIds.length : index
  }
  return place(a) - place(b)
}

/**
 * Drops the events that should not get a card of their own. Order is kept.
 *
 * - Copies of one raid day collapse to one, the one holding attendance first.
 * - A raid day with no team and no attendance, next to a team's own raid that
 *   night, is an empty shell: either left from before the guild had teams, or
 *   a bonus day for every team whose marks have all moved to the teams' own
 *   bonus days. A bonus day stays while any team still has no raid that night.
 *
 * `teamIds` is empty for a guild that does not use raid teams.
 */
export function pickRaidsToShow<T extends RaidEvent>(
  events: T[],
  withAttendance: Set<string>,
  teamIds: string[],
): T[] {
  const splitByTeam = teamIds.length > 0
  const byDay = new Map<string, T>()
  for (const event of events) {
    const key = raidDayKey(event, splitByTeam)
    const kept = byDay.get(key)
    if (!kept || (withAttendance.has(event.id) && !withAttendance.has(kept.id))) {
      byDay.set(key, event)
    }
  }
  const days = [...byDay.values()]
  if (!splitByTeam) return days

  const raidingByDate = teamsRaidingByDate(days)
  return days.filter(event => {
    if (event.raid_team_id || withAttendance.has(event.id)) return true
    const raiding = raidingByDate.get(event.raid_date)
    if (!raiding) return true
    return event.is_bonus === true && teamIds.some(id => !raiding.has(id))
  })
}

/**
 * Who goes on each raid's card in the All teams view, by raid id.
 *
 * A team's raid lists that team, so a raider on two teams that both raid that
 * night is on both cards, and a mark stays on the card it was made on. The
 * server files a raider's attendance under their own team's raid, so a raider
 * with a card of their own that night is left off the other teams' cards:
 * marked there, they would be saved elsewhere and look unmarked after a reload.
 * Everyone else stays markable, as `others`: raiders on no team (backups), and
 * raiders with no team raiding that night yet.
 */
export function buildRaidRosters(raids: RaidEvent[], members: Member[]): Record<string, RaidRoster> {
  const raidingByDate = teamsRaidingByDate(raids)
  const datesWithSharedRaid = new Set(raids.filter(r => !r.raid_team_id).map(r => r.raid_date))

  const rosters: Record<string, RaidRoster> = {}
  for (const raid of raids) {
    const raiding = raidingByDate.get(raid.raid_date)
    const hasOwnCard = (member: Member) => !!member.team_ids?.some(id => raiding?.has(id))

    const teamId = raid.raid_team_id
    if (!teamId) {
      rosters[raid.id] = { raiders: members.filter(m => !hasOwnCard(m)), others: [] }
      continue
    }
    rosters[raid.id] = {
      raiders: members.filter(m => m.team_ids?.includes(teamId)),
      others: members.filter(m =>
        !m.team_ids?.length || (!hasOwnCard(m) && !datesWithSharedRaid.has(raid.raid_date))
      ),
    }
  }
  return rosters
}

/**
 * Adds raiders who already have a mark or loot on this raid but are not on its
 * roster, such as someone who has changed team since. Saved data must never be
 * missing from the card that counts it.
 */
export function withRecordedRaiders(
  roster: RaidRoster,
  members: Member[],
  marks: Record<string, AttendanceStatus> | undefined,
  loot: RaidLootEntry[] | undefined,
): RaidRoster {
  const listed = new Set([...roster.raiders, ...roster.others].map(m => m.character_id))
  const winners = new Set((loot ?? []).map(entry => entry.character_id))
  const recorded = members.filter(m => {
    if (listed.has(m.character_id)) return false
    const mark = marks?.[m.character_id]
    return winners.has(m.character_id) || getCellState(mark) !== 'empty' || !!mark?.signed_up
  })
  if (recorded.length === 0) return roster

  return {
    raiders: roster.raiders,
    others: [...roster.others, ...recorded].sort((a, b) => a.character_name.localeCompare(b.character_name)),
  }
}

function teamsRaidingByDate(raids: RaidEvent[]): Map<string, Set<string>> {
  const byDate = new Map<string, Set<string>>()
  for (const raid of raids) {
    if (!raid.raid_team_id) continue
    const teams = byDate.get(raid.raid_date)
    if (teams) teams.add(raid.raid_team_id)
    else byDate.set(raid.raid_date, new Set([raid.raid_team_id]))
  }
  return byDate
}
