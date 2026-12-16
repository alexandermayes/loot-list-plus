/**
 * Adding to a team already takes the character off their old one, so that runs
 * first: a failed move then leaves them where they were instead of teamless.
 * The old team is cleared after, which also records the removal in the audit log.
 */
export async function moveToTeam(character: { id: string; name: string }, fromTeamId: string | null, toTeamId: string | null) {
  const request = async (teamId: string, method: 'POST' | 'DELETE') => {
    const res = await fetch(`/api/raid-teams/${teamId}/members`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character_ids: [character.id] }),
    })
    if (res.ok) return
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `Couldn't update ${character.name}'s team. Try again.`)
  }
  if (toTeamId) {
    await request(toTeamId, 'POST')
    if (fromTeamId && fromTeamId !== toTeamId) await request(fromTeamId, 'DELETE').catch(() => {})
  } else if (fromTeamId) {
    await request(fromTeamId, 'DELETE')
  }
}
