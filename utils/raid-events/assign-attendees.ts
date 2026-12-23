/** Someone who came to the raid, and the raid teams they are on. */
export interface TeamAttendee {
  charId: string
  teamIds: readonly string[]
}

export interface AttendeeAssignment {
  /** The teams that raided, the one with the most attendees first. */
  raidedTeamIds: string[]
  /** charId -> the team whose raid they came to. Empty when no team raided. */
  teamOf: Map<string, string>
}

type PickTied = (teamIds: string[]) => Promise<string>

/**
 * Works out which teams raided from who came, since the addon names no team.
 *
 * Attendees on one team each decide it alone: their teams raided. An attendee
 * on several teams fits more than one, so the team with the most attendees on
 * its roster takes its people first, then the next one.
 *
 * One raider on several teams never makes a team count as having raided. It
 * takes somebody who is on no other team, or, for the first team only, two
 * attendees. The first team is different because a guild where everybody rotates
 * between two groups still needs a raid, but only one: a second would mark most
 * of that group absent from a raid that never happened.
 *
 * Somebody whose teams did not raid is recorded with the first team, like any
 * other fill-in.
 *
 * `pickTied` decides between teams with the same number of attendees. It is only
 * asked when the choice matters.
 */
async function assignOnce(attendees: readonly TeamAttendee[], pickTied: PickTied): Promise<AttendeeAssignment> {
  const teamOf = new Map<string, string>()
  const raidedTeamIds: string[] = []
  let waiting = attendees.filter(attendee => attendee.teamIds.length > 0)

  if (waiting.every(attendee => attendee.teamIds.length === 1)) {
    for (const { charId, teamIds } of waiting) teamOf.set(charId, teamIds[0])
    return { raidedTeamIds: [...new Set(teamOf.values())], teamOf }
  }

  while (waiting.length > 0) {
    const attendeesOn = (teamId: string) => waiting.filter(attendee => attendee.teamIds.includes(teamId))
    const teamIds = [...new Set(waiting.flatMap(attendee => attendee.teamIds))].filter(teamId => {
      const here = attendeesOn(teamId)
      return here.some(attendee => attendee.teamIds.length === 1) || (raidedTeamIds.length === 0 && here.length > 1)
    })
    if (teamIds.length === 0) break

    const most = Math.max(...teamIds.map(teamId => attendeesOn(teamId).length))
    const tied = teamIds.filter(teamId => attendeesOn(teamId).length === most)
    const teamId = tied.length === 1 ? tied[0] : await pickTied(tied)

    raidedTeamIds.push(teamId)
    for (const { charId } of attendeesOn(teamId)) teamOf.set(charId, teamId)
    waiting = waiting.filter(attendee => !teamOf.has(attendee.charId))
  }

  if (raidedTeamIds.length > 0) for (const { charId } of waiting) teamOf.set(charId, raidedTeamIds[0])
  return { raidedTeamIds, teamOf }
}

/**
 * assignOnce, except that a raider on several teams who is already marked
 * present with one of the teams that raided (`attendedByTeam`) stays there. The
 * same night sent again with a fuller list can point at another of their teams,
 * and they would end up present at both raids. It counts for nobody else then,
 * so the teams are worked out again without them.
 *
 * A team that did not raid according to this list keeps nobody: that is the
 * other group's raid of the night, and somebody can have been at both.
 */
export async function assignAttendees(
  attendees: readonly TeamAttendee[],
  pickTied: PickTied,
  attendedByTeam: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
): Promise<AttendeeAssignment> {
  const first = await assignOnce(attendees, pickTied)

  let moved = false
  const settled = attendees.map(attendee => {
    if (attendee.teamIds.length < 2) return attendee
    const markedWith = first.raidedTeamIds.filter(teamId => attendedByTeam.get(teamId)?.has(attendee.charId))
    if (markedWith.length === 0) return attendee
    const assigned = first.teamOf.get(attendee.charId)
    const stays = assigned && markedWith.includes(assigned) ? assigned : markedWith[0]
    if (stays !== assigned) moved = true
    return { charId: attendee.charId, teamIds: [stays] }
  })
  return moved ? assignOnce(settled, pickTied) : first
}
