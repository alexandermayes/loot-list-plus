/**
 * "Hide rankings until the deadline" (GH #626)
 *
 * Officers can hold a phase's rankings back from raiders while lists are still
 * open, so nobody resubmits around what everyone else ranked. The phases the
 * option is on for are stored in expansions.deadline_hidden_phases. Nothing is
 * written when the deadline passes: every reader asks this file with the
 * current time, so the rankings open on their own.
 *
 * The hold comes on top of the Ranks switch (raid_tiers.master_sheet_visible).
 * A raid with Ranks off stays hidden after the deadline as well.
 *
 * Merged phases share one list, so they share one hold: it is on when any phase
 * of the group has the option, and it follows the deadline of the lowest phase
 * that has one, which is the deadline raiders see on that list.
 *
 * While the option is on, anything that is not a readable moment in time keeps
 * the rankings hidden: no deadline, a cleared one, or an old value saved without
 * a timezone. Opening them by accident cannot be undone.
 */

export interface RankingsHoldConfig {
  /** expansions.deadline_hidden_phases */
  hiddenPhases: number[] | null | undefined
  /** expansions.phase_deadlines: phase number (as text) to deadline */
  phaseDeadlines: unknown
  /** expansions.phase_groups (null = no merging) */
  phaseGroups: number[][] | null | undefined
}

export interface RankingsHold {
  /** True while raiders may not see this phase's rankings */
  held: boolean
  /** The moment the rankings open, or null when no readable deadline is set */
  deadline: string | null
  /** The phase that deadline belongs to; differs from the asked one in a merged group */
  deadlinePhase: number | null
}

const HAS_TIMEZONE = /T.*(?:Z|[+-]\d{2}:?\d{2})$/i

/** True for a deadline that names one moment for everyone, whatever their timezone. */
export function isInstant(value: string): boolean {
  return HAS_TIMEZONE.test(value) && !Number.isNaN(Date.parse(value))
}

/**
 * Turns a deadline from the date field ("2026-12-30T20:00", the officer's local
 * time) into one moment for everyone. Run it in the officer's browser: the
 * server does not know their timezone. Returns null for an unreadable value.
 */
export function toInstant(value: string): string | null {
  if (isInstant(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** The phases sharing a list with `phase`, lowest first; [phase] when not merged. */
export function phasesSharingList(phase: number, phaseGroups: number[][] | null | undefined): number[] {
  const group = phaseGroups?.find(phases => phases.includes(phase))
  return group ? [...group].sort((a, b) => a - b) : [phase]
}

/** The hold on `phase`, or null when the option is off for it. */
export function resolveRankingsHold(
  phase: number,
  config: RankingsHoldConfig,
  now: Date = new Date(),
): RankingsHold | null {
  const phases = phasesSharingList(phase, config.phaseGroups)
  if (!phases.some(p => config.hiddenPhases?.includes(p))) return null

  const deadlines = (config.phaseDeadlines ?? {}) as Record<string, unknown>
  const deadlinePhase = phases.find(p => deadlines[String(p)]) ?? null
  const value = deadlinePhase === null ? null : deadlines[String(deadlinePhase)]
  if (typeof value !== 'string' || !isInstant(value)) {
    return { held: true, deadline: null, deadlinePhase: null }
  }
  return { held: now.getTime() < Date.parse(value), deadline: value, deadlinePhase }
}

/** Every phase whose rankings raiders may not see at `now`. */
export function heldPhases(config: RankingsHoldConfig, now: Date = new Date()): Set<number> {
  const held = new Set<number>()
  for (const phase of config.hiddenPhases ?? []) {
    if (!resolveRankingsHold(phase, config, now)?.held) continue
    for (const p of phasesSharingList(phase, config.phaseGroups)) held.add(p)
  }
  return held
}
