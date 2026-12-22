import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/service-role'
import { verifyPermission } from '@/utils/server-roles'
import { trackApiError } from '@/utils/analytics/server'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 1000

type NoteList = { submitted_at: string | null }
interface NoteRow {
  submission_id: string
  note: string
  submitted_at: string
  // PostgREST can return a to-one embed as an object or a one-element array.
  loot_submissions: NoteList | NoteList[]
}

/**
 * GET /api/loot-submissions/notes
 *
 * The notes raiders sent to officers with their submitted loot lists. No
 * browser session can read loot_submission_notes, so this route, after the
 * Manage submissions check, is the only way to see one. Drafts are left out:
 * officers do not review them. So is a note whose submitted_at is not its
 * list's: an earlier submission left it behind.
 *
 * Query params: guild_id (required), submission_id (only that list's note).
 * Response: { notes: Record<submission_id, note> }
 */
export async function GET(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const guildId = request.nextUrl.searchParams.get('guild_id')
    if (!guildId) {
      return NextResponse.json({ error: 'guild_id is required' }, { status: 400 })
    }

    const submissionId = request.nextUrl.searchParams.get('submission_id')

    const serviceSupabase = createServiceRoleClient()

    const { hasPermission, error: permError } = await verifyPermission(serviceSupabase, user.id, guildId, 'manage_submissions')
    if (!hasPermission) {
      return NextResponse.json({ error: permError || 'Insufficient permissions' }, { status: 403 })
    }

    const notes: Record<string, string> = {}
    for (let start = 0; ; start += PAGE_SIZE) {
      let query = serviceSupabase
        .from('loot_submission_notes')
        .select('submission_id, note, submitted_at, loot_submissions!inner(guild_id, status, submitted_at)')
        .eq('loot_submissions.guild_id', guildId)
        .neq('loot_submissions.status', 'draft')
      if (submissionId) query = query.eq('submission_id', submissionId)

      const { data, error } = await query
        .order('submission_id', { ascending: true })
        .range(start, start + PAGE_SIZE - 1)

      if (error) throw new Error(`Failed to load raider notes: ${error.message}`)

      const page = (data ?? []) as unknown as NoteRow[]
      for (const row of page) {
        const list = Array.isArray(row.loot_submissions) ? row.loot_submissions[0] : row.loot_submissions
        if (row.submitted_at === list?.submitted_at) notes[row.submission_id] = row.note
      }
      if (page.length < PAGE_SIZE) break
    }

    return NextResponse.json({ notes }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Error in GET /api/loot-submissions/notes:', error)
    trackApiError('unknown', 'GET /api/loot-submissions/notes', error instanceof Error ? error : new Error(String(error)))
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
