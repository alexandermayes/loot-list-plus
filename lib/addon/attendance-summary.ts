import { creditRaids, resolveOwnedEvents, type RaidEvent, type ScoringConfig } from '@/domain/scoring'

/** One raider's attendance as the addon reads it. Its Lua engine turns this into a score. */
export interface AddonAttendance {
  records: Array<{ signed_up: boolean; attended: boolean; no_call_no_show: boolean }>
  totalRaids: number
}

/**
 * Summarize one raider's attendance for the addon: the raids they owe, one a
 * night as on the web, with the guild's weekly minimum applied. The addon does
 * not know the minimum, so a week that reaches it goes out as a full one.
 */
export function summarizeAddonAttendance({ events, records, raiderTeamId, settings }: {
  events: RaidEvent[]
  records: Array<{ raid_event_id: string; signed_up: boolean | null; attended: boolean | null; status: string | null }>
  raiderTeamId: string | null
  settings: object | null
}): AddonAttendance {
  const credited = creditRaids({
    events: resolveOwnedEvents(events, records, raiderTeamId),
    records: records.map(r => ({
      raid_event_id: r.raid_event_id,
      signed_up: r.signed_up || false,
      attended: r.attended || false,
      no_call_no_show: r.status === 'no_show',
    })),
    config: (settings ?? {}) as Partial<ScoringConfig>,
    weekResetDay: (settings as { week_reset_day?: number | null } | null)?.week_reset_day,
  })
  return {
    totalRaids: credited.totalRaids,
    records: credited.records.map(({ signed_up, attended, no_call_no_show }) => ({ signed_up, attended, no_call_no_show })),
  }
}
