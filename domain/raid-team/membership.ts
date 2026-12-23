/** Every team of each character on at least one, in the order the rows come in. */
export function teamIdsByCharacter(
  members: ReadonlyArray<{ character_id: string; raid_team_id: string }>,
): Map<string, string[]> {
  const teamIds = new Map<string, string[]>()
  for (const { character_id, raid_team_id } of members) {
    const teams = teamIds.get(character_id) ?? []
    if (!teams.includes(raid_team_id)) teams.push(raid_team_id)
    teamIds.set(character_id, teams)
  }
  return teamIds
}
