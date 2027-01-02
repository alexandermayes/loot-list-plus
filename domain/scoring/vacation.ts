/**
 * Vacation weeks (GH #164): a raider who makes every raid for a number of weeks
 * in a row banks a week off, and the raids of a week they take off count as made.
 *
 * Only the weeks taken are saved (vacation_weeks). What a raider has banked is
 * worked out from their attendance every time, so correcting an old raid corrects
 * the bank too. How a week off is scored is in creditRaids.
 *
 * Pure functions. No I/O.
 */

import type { AttendanceInput, RaidEvent } from '../types'
import { findFillIns, getResetWeekStart, resolveOwnedEvents, resolveStatus } from './attendance'
import { splitRaidsForTeam, type RaiderTeamSchedule } from './best-team'
import { combineRaids } from './combined-teams'

/** The guild's rules for them, from guild_settings. */
export interface VacationRules {
  /** How many weeks in a row a raider has to make to bank one. */
  weeksRequired: number
  /** The most a raider can have banked. Weeks made with a full bank don't count toward another. */
  maxBanked: number
}

/** The limits of the guild_settings columns (20270101210000_vacation_weeks.sql). */
export const VACATION_WEEKS_REQUIRED_MAX = 26
export const VACATION_WEEKS_BANKED_MAX = 4
/** How many weeks ahead a raider can book one. */
export const VACATION_WEEKS_AHEAD = 12

/** A week a raider takes off. */
export interface VacationUse {
  /** YYYY-MM-DD */
  week_start: string
  /** The day an officer gave it to them, in the guild's time zone (YYYY-MM-DD). */
  given_on: string
}

export interface VacationBalance {
  banked: number
  /** Weeks in a row toward the next one. */
  streak: number
}

/** Whether a raider made the raids of a week. A week with no raids to go by is in no map. */
export type RaidWeekResult = 'made' | 'missed'

const IN_RAID = ['attended', 'late', 'benched']

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const moved = new Date(year, month - 1, day + days)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${moved.getFullYear()}-${pad(moved.getMonth() + 1)}-${pad(moved.getDate())}`
}

/** The reset week `count` weeks after the one that starts on `weekStart`. */
export const addWeeks = (weekStart: string, count: number): string => addDays(weekStart, count * 7)

/**
 * Which weeks a raider made, by the first day of the reset week.
 *
 * A week is made when they were at every raid of it, or at as many as the guild
 * asks for (`weekly_attendance_minimum`) or the team raids a week. Late and
 * benched are there. An excused raid is left out, and a raid with another team
 * makes up for one they missed, as in the score.
 *
 * The raid days are not checked, unlike in the score: a guild that changes its
 * nights would lose every week it raided before. A raid on an extra night costs
 * nobody their week, because no week asks for more raids than the team runs.
 */
export function judgeRaidWeeks({ raids, records, teams, combined, raidsPerWeek, weeklyMinimum, weekResetDay }: {
  /** The guild's raids that have attendance recorded, in the weeks to judge. */
  raids: readonly RaidEvent[]
  records: AttendanceInput['records']
  /** The teams they are on. Empty for a raider on none. */
  teams: readonly RaiderTeamSchedule[]
  /** The guild counts attendance across teams: they have to make the raids of all of them. */
  combined?: boolean
  /** How many raids a full week is for a raider on no team. */
  raidsPerWeek?: number
  weeklyMinimum?: number | null
  weekResetDay?: number | null
}): Map<string, RaidWeekResult> {
  const recordById = new Map(records.map(record => [record.raid_event_id, record]))
  const statusOf = (raid: RaidEvent) => resolveStatus(recordById.get(raid.id) ?? {})

  const judge = (owed: RaidEvent[], others: RaidEvent[], limit: number | undefined): RaidWeekResult | null => {
    const expected = owed.filter(raid => statusOf(raid) !== 'excused').length
    const made = owed.filter(raid => IN_RAID.includes(statusOf(raid))).length
      + findFillIns(owed, records, others, records).length
    const needed = Math.min(expected, limit || Infinity, weeklyMinimum || Infinity)
    if (made > 0 && made >= needed) return 'made'
    return expected > 0 ? 'missed' : null
  }

  const byWeek = new Map<string, RaidEvent[]>()
  for (const raid of raids) {
    const week = getResetWeekStart(raid.raid_date, weekResetDay)
    byWeek.set(week, [...byWeek.get(week) ?? [], raid])
  }

  const anyNight = teams.map(team => ({ ...team, raidDays: [] }))
  const results = new Map<string, RaidWeekResult>()
  for (const [week, held] of byWeek) {
    let perTeam: (RaidWeekResult | null)[]
    if (teams.length === 0) {
      perTeam = [judge(resolveOwnedEvents(held, records, null), [], raidsPerWeek)]
    } else if (combined) {
      const { owed, others } = combineRaids(held, records, anyNight)
      perTeam = [judge(owed, others, combineRaids([], [], teams).raidsPerWeek)]
    } else {
      // One of their teams is enough, as the score goes by their best team.
      perTeam = teams.map(team => {
        const { own, others } = splitRaidsForTeam(held, team.id)
        return judge(resolveOwnedEvents(own, records, team.id), others, team.raidsPerWeek)
      })
    }
    const result = perTeam.includes('made') ? 'made' : perTeam.find(Boolean)
    if (result) results.set(week, result)
  }
  return results
}

/**
 * What a raider has banked today: a walk through the expansion's weeks, oldest
 * first. A week off, and a week with no result, neither adds to the streak nor
 * ends it.
 *
 * A week off is paid for in the week it is given, or the week itself when that is
 * earlier. So booking a holiday ahead lets them start on the next one right away.
 * One given for a week before they had banked it takes the bank below zero until
 * they do.
 */
export function countVacationWeeks({ results, uses, rules, firstDay, today, weekResetDay }: {
  results: ReadonlyMap<string, RaidWeekResult>
  uses: readonly VacationUse[]
  rules: VacationRules
  /** When the expansion's raids started (YYYY-MM-DD). */
  firstDay: string
  /** Today for the guild (YYYY-MM-DD). The week in progress is not judged yet. */
  today: string
  weekResetDay?: number | null
}): VacationBalance {
  const weekOf = (date: string) => getResetWeekStart(date, weekResetDay)
  const firstWeek = weekOf(firstDay)
  const thisWeek = weekOf(today)
  const weeksOff = new Set(uses.map(use => weekOf(use.week_start)))

  const paidIn = new Map<string, number>()
  for (const use of uses) {
    const week = [weekOf(use.week_start), weekOf(use.given_on)].sort()[0]
    // Banked in an earlier expansion, and paid for there.
    if (week < firstWeek) continue
    paidIn.set(week, (paidIn.get(week) ?? 0) + 1)
  }

  let banked = 0
  let streak = 0
  for (let week = firstWeek; week <= thisWeek; week = addWeeks(week, 1)) {
    banked -= paidIn.get(week) ?? 0
    if (week === thisWeek || weeksOff.has(week)) continue
    const result = results.get(week)
    if (result === 'missed') streak = 0
    if (result !== 'made' || banked >= rules.maxBanked) continue
    streak += 1
    if (streak >= rules.weeksRequired) {
      banked += 1
      streak = 0
    }
  }
  return { banked, streak }
}
