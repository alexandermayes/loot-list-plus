/** Puts a character on one team, or takes them off it. Their other teams stay as they are. */
export async function setOnTeam(character: { id: string; name: string }, teamId: string, onTeam: boolean) {
  const res = await fetch(`/api/raid-teams/${teamId}/members`, {
    method: onTeam ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ character_ids: [character.id] }),
  })
  if (res.ok) return
  const data = await res.json().catch(() => ({}))
  throw new Error(data.error || `Couldn't update ${character.name}'s teams. Try again.`)
}
