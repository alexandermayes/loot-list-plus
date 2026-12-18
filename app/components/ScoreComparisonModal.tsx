'use client'

import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { HugeiconsIcon } from '@hugeicons/react'
import type { IconSvgElement } from '@hugeicons/react'
import {
  Target01Icon,
  Calendar03Icon,
  UserIcon,
  SparklesIcon,
  Award01Icon,
  InformationCircleIcon,
  Time01Icon,
  Shield01Icon,
} from '@hugeicons/core-free-icons'
import { toScoreResult } from '@/domain/scoring/engine'
import { explainScore } from '@/domain/scoring/explain'
import { TIE_MARGIN } from '@/domain/loot/ranking-entries'
import { ScoreSplit, formatScoreValue } from '@/app/components/ScoreSplit'
import type { ScoreResult, ScoreComponents, ScoringConfig } from '@/domain/types'
import { classTextColor } from '@/lib/class-text-color'

interface PlayerRanking {
  player_name: string
  class_name: string
  class_color: string
  loot_score: number
  rank: number
  attendance_score: number
  role_modifier: number
  role_bonus: number
  priority_bonus: number
  bad_luck_bonus: number
  trial_penalty: number
  donation_bonus: number
  raider_bonus: number
  is_trial: boolean
  character_id: string
  /** Left out means eligible, as before this field was passed. */
  is_eligible?: boolean
}

interface ScoreComparisonModalProps {
  open: boolean
  onClose: () => void
  itemName: string
  userRanking: PlayerRanking | null
  winnerRanking: PlayerRanking | null
  /** The guild's decimal places setting. Defaults to 2, the guild default. */
  decimalPlaces?: number
  /** The guild's scoring settings, so a sentence can say "attendance 3 of 10". */
  config?: Partial<ScoringConfig>
}

/** Reconstruct a ScoreResult from flat PlayerRanking fields */
function rankingToScoreResult(r: PlayerRanking): ScoreResult {
  const components: ScoreComponents = {
    itemRank: r.rank,
    attendanceScore: r.attendance_score,
    rankModifier: r.role_modifier,
    roleBonus: r.role_bonus,
    badLuckBonus: r.bad_luck_bonus,
    priorityBonus: r.priority_bonus,
    trialPenalty: r.trial_penalty,
    donationBonus: r.donation_bonus,
    raiderBonus: r.raider_bonus,
  }
  return toScoreResult(r.loot_score, components)
}

/** Icon + color per component key (UI concern, not domain) */
const COMPONENT_STYLES: Record<string, { icon: IconSvgElement; iconColor: string }> = {
  itemRank: { icon: Target01Icon, iconColor: 'bg-yellow-500/20 text-yellow-500' },
  attendance: { icon: Calendar03Icon, iconColor: 'bg-blue-500/20 text-blue-500' },
  rankModifier: { icon: UserIcon, iconColor: 'bg-accent/20 text-accent' },
  roleBonus: { icon: Shield01Icon, iconColor: 'bg-cyan-500/20 text-cyan-500' },
  badLuckBonus: { icon: SparklesIcon, iconColor: 'bg-red-500/20 text-red-500' },
  priorityBonus: { icon: Award01Icon, iconColor: 'bg-green-500/20 text-green-500' },
  trialPenalty: { icon: Time01Icon, iconColor: 'bg-yellow-500/20 text-yellow-500' },
}

/** Diff column text and colour; a diff that rounds to zero reads as a plain 0. */
function formatDiff(diff: number, decimalPlaces: number): { text: string; color: string } {
  const formatted = formatScoreValue(diff, decimalPlaces)
  if (Number(formatted) === 0) return { text: '0', color: 'text-muted-foreground' }
  return {
    text: diff > 0 ? `+${formatted}` : formatted,
    color: diff > 0 ? 'text-destructive' : 'text-success',
  }
}

function ScoreRow({
  label,
  icon,
  iconColor,
  userValue,
  winnerValue,
  decimalPlaces,
}: {
  label: string
  icon: IconSvgElement
  iconColor: string
  userValue: number
  winnerValue: number
  decimalPlaces: number
}) {
  const diff = formatDiff(winnerValue - userValue, decimalPlaces)

  return (
    <div role="row" className="flex items-center gap-3 py-2">
      <div className={`w-6 h-6 rounded-full ${iconColor} flex items-center justify-center flex-shrink-0`} aria-hidden="true">
        <HugeiconsIcon icon={icon} size={14} className="text-current opacity-80" />
      </div>
      <span role="rowheader" className="text-foreground-secondary text-13 flex-1 min-w-0">{label}</span>
      <span role="cell" className="text-foreground font-medium text-13 w-16 text-right tabular-nums">
        {formatScoreValue(userValue, decimalPlaces)}
      </span>
      <span role="cell" className="text-foreground font-medium text-13 w-16 text-right tabular-nums">
        {formatScoreValue(winnerValue, decimalPlaces)}
      </span>
      <span role="cell" className={`${diff.color} font-medium text-12 w-12 text-right tabular-nums`}>
        {diff.text}
      </span>
    </div>
  )
}

/** Header row for a group of rows; it carries the group's subtotal in the three number columns. */
function GroupHeaderRow({
  label,
  userValue,
  winnerValue,
  decimalPlaces,
}: {
  label: string
  userValue: number
  winnerValue: number
  decimalPlaces: number
}) {
  const diff = formatDiff(winnerValue - userValue, decimalPlaces)

  return (
    <div role="row" className="flex items-center gap-3 py-2 bg-background-elevated/50">
      <span role="rowheader" className="text-foreground text-12 uppercase tracking-wide font-semibold flex-1 min-w-0">
        {label}
      </span>
      <span role="cell" className="text-foreground font-semibold text-13 w-16 text-right tabular-nums">
        {formatScoreValue(userValue, decimalPlaces)}
      </span>
      <span role="cell" className="text-foreground font-semibold text-13 w-16 text-right tabular-nums">
        {formatScoreValue(winnerValue, decimalPlaces)}
      </span>
      <span role="cell" className={`${diff.color} font-semibold text-12 w-12 text-right tabular-nums`}>
        {diff.text}
      </span>
    </div>
  )
}

/** One component row with its icon looked up from the key. */
function ComponentRow({
  componentKey,
  label,
  userValue,
  winnerValue,
  decimalPlaces,
}: {
  componentKey: string
  label: string
  userValue: number
  winnerValue: number
  decimalPlaces: number
}) {
  const style = COMPONENT_STYLES[componentKey] || { icon: InformationCircleIcon, iconColor: 'bg-muted text-muted-foreground' }
  return (
    <ScoreRow
      label={label}
      icon={style.icon}
      iconColor={style.iconColor}
      userValue={userValue}
      winnerValue={winnerValue}
      decimalPlaces={decimalPlaces}
    />
  )
}

/**
 * Generate a contextual tip based on the biggest gap between two scores.
 * Takes the rows of both raiders: explainScore leaves out a part that is zero, so
 * the raider's own lines alone miss a priority, role or rank only the leader has.
 */
function getTip(rows: Map<string, { userValue: number; winnerValue: number }>, userRanking: PlayerRanking, totalDiff: number, rollPossible: boolean): string {
  // A raider who is not eligible has no roll to win, however close the scores.
  if (!rollPossible && totalDiff < 1) {
    return userRanking.is_eligible === false
      ? "You aren't eligible for this item, so a close score doesn't go to a roll."
      : "They aren't eligible for this item, so a close score doesn't go to a roll."
  }

  if (Math.abs(totalDiff) < TIE_MARGIN) {
    return 'Your scores are equal. Ties go to a roll.'
  }

  const gaps = [...rows].map(([key, { userValue, winnerValue }]) => ({ key, diff: winnerValue - userValue }))
  const biggestGap = gaps.reduce((max, gap) => gap.diff > max.diff ? gap : max, gaps[0])

  if (totalDiff < 1) {
    return "You're neck and neck. With scores this close, it often comes down to the roll."
  }

  if (biggestGap.key === 'attendance' && biggestGap.diff > 1) {
    return "Attendance made the difference here. Staying consistent with raids will help your score over time."
  }

  if (biggestGap.key === 'itemRank' && biggestGap.diff >= 2) {
    return "They ranked this item higher than you did. For future tiers, consider how you prioritize your most-wanted items."
  }

  if (biggestGap.key === 'priorityBonus' && biggestGap.diff > 0) {
    return "This item has priority set for certain roles or specs. The leading raider matched a priority that gave them a boost."
  }

  if (biggestGap.key === 'rankModifier' && biggestGap.diff > 0) {
    return "Guild rank contributed to their score. This reflects their role and responsibilities in the guild."
  }

  if (biggestGap.key === 'roleBonus' && biggestGap.diff > 0) {
    return "Their raid role (Tank, Healer, DPS) has a higher bonus configured. This is set by officers in loot settings."
  }

  if (biggestGap.key === 'trialPenalty' && userRanking.is_trial) {
    return "Your trial status applies a penalty to your score. Once promoted to full member, this penalty will be removed."
  }

  return "Keep showing up consistently and you'll be well-positioned for future drops."
}

export default function ScoreComparisonModal({
  open,
  onClose,
  itemName,
  userRanking,
  winnerRanking,
  decimalPlaces = 2,
  config = {},
}: ScoreComparisonModalProps) {
  if (!userRanking || !winnerRanking) return null

  // Generate explanations from canonical engine path. The raider reads their own
  // sentences in "your" voice and the winner's in "their" voice.
  const userExplanation = explainScore(rankingToScoreResult(userRanking), config, { voice: 'self', decimalPlaces })
  const winnerExplanation = explainScore(rankingToScoreResult(winnerRanking), config, { voice: 'other', decimalPlaces })

  // Merge lines by key for side-by-side comparison
  // Use the union of both explanations' keys (one may have lines the other doesn't)
  const allKeys = new Map<string, { label: string; userValue: number; winnerValue: number }>()
  for (const line of userExplanation.lines) {
    allKeys.set(line.key!, { label: line.label, userValue: line.value, winnerValue: 0 })
  }
  for (const line of winnerExplanation.lines) {
    const existing = allKeys.get(line.key!)
    if (existing) {
      existing.winnerValue = line.value
    } else {
      allKeys.set(line.key!, { label: line.label, userValue: 0, winnerValue: line.value })
    }
  }

  // Standing is every component except item rank; interest is the item rank row.
  const standingRows = [...allKeys.entries()].filter(([key]) => key !== 'itemRank')
  const interestRows = [...allKeys.entries()].filter(([key]) => key === 'itemRank')

  const scoreDiff = winnerRanking.loot_score - userRanking.loot_score
  // Only two eligible raiders can tie and roll (MS-23).
  const rollPossible = userRanking.is_eligible !== false && winnerRanking.is_eligible !== false
  const tip = getTip(allKeys, userRanking, scoreDiff, rollPossible)
  // Equal scores have no leader, so nothing here may say "behind" or "leading".
  const equal = Math.abs(scoreDiff) < TIE_MARGIN
  const tied = equal && rollPossible

  return (
    <Modal open={open} onClose={onClose} size="default">
      <ModalHeader onClose={onClose}>
        <ModalTitle>{tied ? 'Why are we tied on this item?' : 'Why am I behind on this item?'}</ModalTitle>
        <ModalDescription>{itemName}</ModalDescription>
      </ModalHeader>
      <ModalBody className="space-y-4">
        {/* Score Summary: stacked on a phone, side by side from sm */}
        <div className="flex flex-col sm:flex-row gap-4">
          <section
            aria-label="Your score breakdown"
            className="flex-1 min-w-0 bg-background-subtle border border-border rounded-lg p-3"
          >
            <p className="text-13 mb-2 truncate" style={{ color: classTextColor(userRanking.class_color) }}>
              {userRanking.player_name}
            </p>
            <ScoreSplit
              variant="tiles"
              standing={userExplanation.standing}
              interest={userExplanation.interest}
              total={userRanking.loot_score}
              decimalPlaces={decimalPlaces}
              totalLabel="Your score"
            />
          </section>

          <section
            aria-label={equal ? 'Their score breakdown' : "Leading raider's score breakdown"}
            className={`flex-1 min-w-0 border rounded-lg p-3 ${equal ? 'bg-background-subtle border-border' : 'bg-accent/10 border-accent/30'}`}
          >
            <p className="text-13 mb-2 truncate" style={{ color: classTextColor(winnerRanking.class_color) }}>
              {winnerRanking.player_name}
            </p>
            <ScoreSplit
              variant="tiles"
              standing={winnerExplanation.standing}
              interest={winnerExplanation.interest}
              total={winnerRanking.loot_score}
              decimalPlaces={decimalPlaces}
              totalLabel={equal ? 'Their score' : 'Leading score'}
            />
          </section>
        </div>

        {/* Difference Badge */}
        <div className="text-center">
          {tied ? (
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-warning text-warning-foreground text-12 font-medium">Tied</span>
          ) : equal ? (
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-background-subtle border border-border text-foreground text-12 font-medium">Same score</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-destructive/10 border border-destructive/20 rounded-full text-destructive text-12 font-medium tabular-nums">
              -{formatScoreValue(scoreDiff, decimalPlaces)} points behind
            </span>
          )}
        </div>

        {/* Detailed Breakdown, grouped under Standing and Interest */}
        <div role="table" aria-label="Component comparison" className="bg-background-subtle border border-border rounded-lg p-4">
          <div role="row" className="flex items-center gap-3 mb-3 pb-2 border-b border-border">
            <span role="columnheader" className="text-muted-foreground text-12 uppercase tracking-wide flex-1">Component</span>
            <span role="columnheader" className="text-muted-foreground text-12 uppercase tracking-wide w-16 text-right">You</span>
            <span role="columnheader" className="text-muted-foreground text-12 uppercase tracking-wide w-16 text-right">{equal ? 'Them' : 'Leading'}</span>
            <span role="columnheader" className="text-muted-foreground text-12 uppercase tracking-wide w-12 text-right">Diff</span>
          </div>

          <div role="rowgroup">
            <GroupHeaderRow
              label="Standing"
              userValue={userExplanation.standing.value}
              winnerValue={winnerExplanation.standing.value}
              decimalPlaces={decimalPlaces}
            />
            <div className="divide-y divide-border/50">
              {standingRows.map(([key, { label, userValue, winnerValue }]) => (
                <ComponentRow key={key} componentKey={key} label={label} userValue={userValue} winnerValue={winnerValue} decimalPlaces={decimalPlaces} />
              ))}
            </div>
          </div>

          <div role="rowgroup" className="mt-2">
            <GroupHeaderRow
              label="Interest"
              userValue={userExplanation.interest.value}
              winnerValue={winnerExplanation.interest.value}
              decimalPlaces={decimalPlaces}
            />
            <div className="divide-y divide-border/50">
              {interestRows.map(([key, { label, userValue, winnerValue }]) => (
                <ComponentRow key={key} componentKey={key} label={label} userValue={userValue} winnerValue={winnerValue} decimalPlaces={decimalPlaces} />
              ))}
            </div>
          </div>
        </div>

        {/* Tip */}
        <div className="flex items-start gap-3 p-4 bg-accent/5 border border-accent/20 rounded-lg">
          <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center flex-shrink-0">
            <HugeiconsIcon icon={InformationCircleIcon} size={18} className="text-accent" />
          </div>
          <div>
            <p className="text-foreground font-medium text-13 mb-0.5">Tip</p>
            <p className="text-foreground-secondary text-13">{tip}</p>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="primary" onClick={onClose} className="w-full">
          Close
        </Button>
      </ModalFooter>
    </Modal>
  )
}
