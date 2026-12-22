/** Someone who came to the raid, and the raid teams they are on. */
export interface TeamAttendee {
  charId: string
  teamIds: readonly string[]
}

export interface AttendeeAssignment {
  /** The teams that raided, the one with the most attendees first. */
  raidedTeamIds: string[]
  /** charId -> the team whose raid they came to. */
  teamOf: Map<string, string>
}

/**
 * Works out which teams raided from who came, since the addon names no team.
 *
 * Attendees on one team each decide it alone: their teams raided. An attendee
 * on several teams fits more than one, so the team with the most attendees on
 * its roster takes its people first, then the next one. After the first team, a
 * team only counts when somebody who is on no other team came. Otherwise a
 * guild where everybody rotates between two groups would get a raid for both,
 * with most of the second group marked absent from a raid that never happened.
 *
 * Somebody whose teams did not raid is recorded with the first team, like any
 * other fill-in.
 *
 * `pickTied` decides between teams with the same number of attendees. It is only
 * asked when the choice matters.
 */
export async function assignAttendees(
  attendees: readonly TeamAttendee[],
  pickTied: (teamIds: string[]) => Promise<string>,
): Promise<AttendeeAssignment> {
  const teamOf = new Map<string, string>()
  const raidedTeamIds: string[] = []
  let waiting = attendees.filter(attendee => attendee.teamIds.length > 0)

  if (waiting.every(attendee => attendee.teamIds.length === 1)) {
    for (const { charId, teamIds } of waiting) teamOf.set(charId, teamIds[0])
    return { raidedTeamIds: [...new Set(teamOf.values())], teamOf }
  }

  while (waiting.length > 0) {
    const candidates = raidedTeamIds.length === 0
      ? waiting
      : waiting.filter(attendee => attendee.teamIds.length === 1)
    const teamIds = [...new Set(candidates.flatMap(attendee => attendee.teamIds))]
    if (teamIds.length === 0) break

    const attendeesOn = (teamId: string) => waiting.filter(attendee => attendee.teamIds.includes(teamId))
    const most = Math.max(...teamIds.map(teamId => attendeesOn(teamId).length))
    const tied = teamIds.filter(teamId => attendeesOn(teamId).length === most)
    const teamId = tied.length === 1 ? tied[0] : await pickTied(tied)

    raidedTeamIds.push(teamId)
    for (const { charId } of attendeesOn(teamId)) teamOf.set(charId, teamId)
    waiting = waiting.filter(attendee => !teamOf.has(attendee.charId))
  }

  for (const { charId } of waiting) teamOf.set(charId, raidedTeamIds[0])
  return { raidedTeamIds, teamOf }
}
