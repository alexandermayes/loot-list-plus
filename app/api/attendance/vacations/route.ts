import { NextResponse } from 'next/server'
import { withPermission, withUser } from '@/utils/api/handler'
import { getUserGuildRole } from '@/utils/server-roles'
import { logAudit } from '@/utils/audit/log'
import { trackApiError } from '@/utils/analytics/server'
import { addWeeks, VACATION_WEEKS_AHEAD } from '@/domain/scoring/vacation'
import { readVacationBank } from '@/lib/attendance/vacation-bank'

/**
 * /api/attendance/vacations
 *
 * The vacation weeks a guild's raiders have banked and taken (GH #164). Every
 * member can see them, as they can attendance. Giving a raider one and taking it
 * back needs Manage attendance.
 */

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

const report = (route: string) => (error: unknown) =>
  trackApiError('unknown', route, error instanceof Error ? error : new Error(String(error)))

const guildIdOf = ({ body }: { body: { guild_id?: string } }) => body.guild_id

/** GET ?guild_id= */
export const GET = withUser(async ({ user, service, request }) => {
  const guildId = request.nextUrl.searchParams.get('guild_id')
  if (!guildId) return fail('guild_id is required', 400)
  if (!(await getUserGuildRole(service, user.id, guildId))) return fail('Not a member of this guild', 403)

  const bank = await readVacationBank(service, guildId)
  return bank ? NextResponse.json(bank) : fail('Vacation weeks are off for this guild.', 409)
}, 'GET /api/attendance/vacations', { onError: report('GET /api/attendance/vacations') })

/** POST { guild_id, character_id, week_start } */
export const POST = withPermission<{ guild_id?: string; character_id?: unknown; week_start?: unknown }>(
  'manage_attendance',
  guildIdOf,
  async ({ user, service, guildId, body }) => {
    const { character_id, week_start } = body
    if (typeof character_id !== 'string' || typeof week_start !== 'string') {
      return fail('character_id and week_start are required', 400)
    }

    // Read again here: the page can be older than the raid that used up the bank.
    const bank = await readVacationBank(service, guildId)
    if (!bank) return fail('Vacation weeks are off for this guild.', 409)
    const raider = bank.raiders.find(({ character_id: id }) => id === character_id)
    if (!raider) return fail('That raider is not in this guild.', 404)
    if (raider.taken.some(taken => taken.week_start === week_start)) return fail(`${raider.name} already has that week off.`, 409)
    const ahead = Array.from({ length: VACATION_WEEKS_AHEAD + 1 }, (_, week) => addWeeks(bank.this_week, week))
    if (![...raider.missed, ...ahead].includes(week_start)) {
      return fail(`Choose a week ${raider.name} missed a raid in, this week, or one in the next ${VACATION_WEEKS_AHEAD} weeks.`, 400)
    }
    if (raider.banked < 1) return fail(`${raider.name} has no vacation week banked.`, 409)

    const { data, error } = await service
      .from('vacation_weeks')
      .insert({ guild_id: guildId, character_id, week_start, created_by: user.id })
      .select('id')
      .single()
    // Two officers at once.
    if (error?.code === '23505') return fail(`${raider.name} already has that week off.`, 409)
    if (error) throw new Error(`Failed to save a vacation week: ${error.message}`)

    await logAudit({
      supabase: service, guildId, tableName: 'vacation_weeks', recordId: data.id, action: 'INSERT', userId: user.id,
      newData: { character_id, week_start },
    })
    return NextResponse.json({ id: data.id }, { status: 201 })
  },
  'POST /api/attendance/vacations',
  { onError: report('POST /api/attendance/vacations') },
)

/** DELETE { guild_id, id } */
export const DELETE = withPermission<{ guild_id?: string; id?: unknown }>(
  'manage_attendance',
  guildIdOf,
  async ({ user, service, guildId, body }) => {
    if (typeof body.id !== 'string') return fail('id is required', 400)

    const { data, error } = await service
      .from('vacation_weeks')
      .delete()
      .eq('id', body.id)
      .eq('guild_id', guildId)
      .select('id, character_id, week_start')
      .maybeSingle()
    if (error) throw new Error(`Failed to delete a vacation week: ${error.message}`)

    // Already gone is what the officer wanted.
    if (data) {
      await logAudit({
        supabase: service, guildId, tableName: 'vacation_weeks', recordId: data.id, action: 'DELETE', userId: user.id,
        oldData: { character_id: data.character_id, week_start: data.week_start },
      })
    }
    return NextResponse.json({ success: true })
  },
  'DELETE /api/attendance/vacations',
  { onError: report('DELETE /api/attendance/vacations') },
)
