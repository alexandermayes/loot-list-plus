/**
 * Throws when a Supabase read failed, so it can't pass for "nothing there".
 * No row (PGRST116, from `.single()`) is a real answer and passes.
 */
export function assertRead(result: { error?: { code?: string } | null }): void {
  if (result.error && result.error.code !== 'PGRST116') throw result.error
}
