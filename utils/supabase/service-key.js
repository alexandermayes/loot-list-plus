/**
 * The Supabase secret key for server-side admin clients, or undefined when
 * neither variable is set.
 *
 * SUPABASE_SECRET_KEY is written by Vercel's Supabase integration in
 * Production, so nobody has to paste it by hand. SUPABASE_SERVICE_ROLE_KEY is
 * the hand-set name that previews, local development and scripts still use.
 * An empty value counts as missing, so a blank variable cannot hide a good one.
 *
 * @returns {string | undefined}
 */
export function getSupabaseServiceKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || undefined
}
