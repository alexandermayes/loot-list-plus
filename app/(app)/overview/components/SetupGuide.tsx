'use client'

import { useState, useEffect, useCallback, useId, useMemo, useRef } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { FOREVER_EXPANSION_NAME, getGuildGame, type RaidTierStatus } from '@/domain/expansion/game'
import { getExpansionVisuals } from '@/utils/expansionVisuals'
import { GuildIcon } from '@/app/components/GuildIcon'
import { Scene } from '@/app/components/Scene'
import { Button } from '@/components/ui/button'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Tick02Icon,
  Clock01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { InviteWays, readInviteCode, type InviteRead } from './InviteWays'

// D-04: a Forever guild's "submissions" and "raid" steps show this instead of
// an action until the guild has a raid turned on.
const FOREVER_WAITING_NOTE = 'Needs a raid turned on'

// Each step is a piece of gear: grey until the step is done, in colour after.
// The art was painted for this guide in the landing page's style. It is
// decoration, so it is always hidden from screen readers and the step's title
// carries the meaning. The "raid" step shows a boss from the guild's own game.
const SETUP_ART = '/images/setup'
const STEP_ART: Record<string, string> = {
  character: `${SETUP_ART}/helm.webp`,
  expansion: `${SETUP_ART}/portal.webp`,
  invite: `${SETUP_ART}/horn.webp`,
  schedule: `${SETUP_ART}/hourglass.webp`,
  submissions: `${SETUP_ART}/loot-list.webp`,
}
const CELEBRATION_ART = `${SETUP_ART}/raid-party.webp`

// Until a guild has an expansion: a guild hall, and the dragon every raider knows.
const NEUTRAL_SCENE = `${SETUP_ART}/guild-hall.webp`
const NEUTRAL_BOSS = getExpansionVisuals('Cataclysm').bossUrl!

function StepArt({ src, sizes, className, eager }: { src: string; sizes: string; className?: string; eager?: boolean }) {
  return (
    <span aria-hidden="true" className={cn('relative block', className)}>
      <Image src={src} alt="" fill sizes={sizes} loading={eager ? 'eager' : undefined} className="object-contain" />
    </span>
  )
}

const SCENE_SIZES = '(min-width: 1024px) 1000px, 100vw'

interface SetupStep {
  id: string
  title: string
  description: string
  complete: boolean
  /** Where the step is done. The invite step is done right in the guide. */
  href?: string
  cta?: string
}

type StepStatus = 'done' | 'waiting' | 'current' | 'upcoming'

interface SetupGuideProps {
  guildId: string
  guildName: string
  guildIconUrl?: string | null
  hasExpansion: boolean
  raidTierStatus?: RaidTierStatus
}

export function SetupGuide({ guildId, guildName, guildIconUrl, hasExpansion, raidTierStatus = 'available' }: SetupGuideProps) {
  const router = useRouter()
  const supabase = createClient()
  const { activeCharacter, activeGuild, currentExpansion } = useGuildContext()
  const isForeverGuild = getGuildGame(activeGuild) === 'forever'
  const expansionName = isForeverGuild ? FOREVER_EXPANSION_NAME : currentExpansion?.expansion_name
  const visuals = expansionName ? getExpansionVisuals(expansionName) : null
  const sceneSrc = visuals?.sceneUrl ?? NEUTRAL_SCENE
  const artFor = (stepId: string) => STEP_ART[stepId] ?? visuals?.bossUrl ?? NEUTRAL_BOSS
  const [dismissed, setDismissed] = useState(false)
  const [checkedSteps, setCheckedSteps] = useState<SetupStep[]>([])
  const [invite, setInvite] = useState<InviteRead>({ status: 'ready', code: null })
  // An officer can call the invite step done before anyone has joined.
  const [invitesSent, setInvitesSent] = useState(false)
  const [loading, setLoading] = useState(true)
  const [celebrating, setCelebrating] = useState(false)
  // null means "follow the current step".
  const [pickedStepId, setPickedStepId] = useState<string | null>(null)
  const headingId = useId()
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)

  const steps = useMemo(
    () => checkedSteps.map(step => step.id === 'invite' && invitesSent ? { ...step, complete: true } : step),
    [checkedSteps, invitesSent]
  )

  // D-03: while a Forever guild's raid tiers are still loading, the early
  // return below renders nothing, so steps 4 and 5 never flip from numbered
  // to waiting after first paint. Once tiers are known empty, those two
  // steps become non-interactive waiting rows instead of normal steps.
  const foreverRaidsLoading = isForeverGuild && raidTierStatus === 'loading'
  const foreverAwaitingRaids = isForeverGuild && raidTierStatus === 'none'

  const checkSetupProgress = useCallback(async () => {
    try {
      const [membersResult, inviteRead, settingsResult, approvedLists, raidsResult] = await Promise.all([
        supabase
          .from('character_guild_memberships')
          .select('id', { count: 'exact', head: true })
          .eq('guild_id', guildId)
          .eq('is_active', true),
        readInviteCode(guildId),
        supabase
          .from('guild_settings')
          .select('first_raid_day, second_raid_day, raid_days_per_week')
          .eq('guild_id', guildId)
          .single(),
        // Other raiders' lists, so only the server can count them.
        fetch(`/api/loot-submissions/approved-count?guild_id=${guildId}`).then(async (r): Promise<{ count: number }> => {
          if (!r.ok) throw new Error(`Failed to count approved lists: HTTP ${r.status}`)
          return r.json()
        }),
        supabase
          .from('raid_events')
          .select('id', { count: 'exact', head: true })
          .eq('guild_id', guildId)
          .eq('is_skipped', false),
      ])

      // PGRST116 is "no settings row yet", a real answer; anything else means
      // finished steps would show as undone.
      const failed = [membersResult, settingsResult, raidsResult]
        .map(result => result.error)
        .find(error => error && error.code !== 'PGRST116')
      if (failed) throw failed

      const memberCount = membersResult.count ?? 0
      const hasMembers = memberCount > 1
      const hasCharacter = !!activeCharacter
      const hasRaidSchedule = settingsResult.data?.first_raid_day != null
      const hasSubmissions = approvedLists.count > 0
      const hasRaids = (raidsResult.count ?? 0) > 0

      const newSteps: SetupStep[] = [
        {
          id: 'character',
          title: 'Create your character',
          description: 'Add your main so your guild knows who you are.',
          complete: hasCharacter,
          href: '/characters/manage',
          cta: 'Add character',
        },
        {
          id: 'expansion',
          title: 'Choose your expansion',
          description: 'Pick which expansion your guild is raiding so loot tables load.',
          complete: hasExpansion,
          href: '/guild-settings',
          cta: 'Set expansion',
        },
        {
          id: 'invite',
          title: 'Invite your raiders',
          description: 'Send your raiders a link. They sign in with Discord to join.',
          complete: hasMembers,
        },
        {
          id: 'schedule',
          title: 'Set your raid schedule',
          description: 'Tell us which days you raid so attendance tracks automatically.',
          complete: hasRaidSchedule,
          href: '/guild-settings',
          cta: 'Set raid days',
        },
        {
          id: 'submissions',
          title: 'Get your first loot lists',
          description: 'Once raiders join, they rank items and submit for your review.',
          complete: hasSubmissions,
          href: '/loot-submissions',
          cta: 'View submissions',
        },
        {
          id: 'raid',
          title: 'Log your first raid',
          description: 'After raid night, log attendance to start building scores.',
          complete: hasRaids,
          href: '/raid-tracking',
          cta: 'Log a raid',
        },
      ]

      // A Forever guild's game version is fixed at creation (D-02), so there
      // is nothing to "choose" -- the expansion step never applies (D-03).
      const visibleSteps = isForeverGuild
        ? newSteps.filter(s => s.id !== 'expansion')
        : newSteps

      setInvite(inviteRead)
      setCheckedSteps(visibleSteps)
    } catch (error) {
      console.error('Error checking setup progress:', error)
    } finally {
      setLoading(false)
    }
  }, [guildId, guildName, hasExpansion, activeCharacter, isForeverGuild, supabase])

  useEffect(() => {
    checkSetupProgress()
  }, [checkSetupProgress])

  useEffect(() => {
    const key = `setup-guide-dismissed-${guildId}`
    if (localStorage.getItem(key) === 'true') {
      setDismissed(true)
    }
    setInvitesSent(localStorage.getItem(`setup-guide-invites-sent-${guildId}`) === 'true')
  }, [guildId])

  useEffect(() => {
    if (steps.length === 0) return
    const allComplete = steps.every(s => s.complete)
    const celebratedKey = `setup-guide-celebrated-${guildId}`
    if (allComplete && localStorage.getItem(celebratedKey) !== 'true') {
      setCelebrating(true)
      localStorage.setItem(celebratedKey, 'true')
    }
  }, [steps, guildId])

  const handleDismiss = () => {
    localStorage.setItem(`setup-guide-dismissed-${guildId}`, 'true')
    setDismissed(true)
  }

  const handleInvitesSent = () => {
    localStorage.setItem(`setup-guide-invites-sent-${guildId}`, 'true')
    setInvitesSent(true)
    // On to the next step. The button is about to go, so keep the keyboard here.
    setPickedStepId(null)
    stepHeadingRef.current?.focus()
  }

  const handleDismissCelebration = () => {
    setCelebrating(false)
    handleDismiss()
  }

  // No steps means the progress check failed, not that setup is finished.
  if (dismissed || loading || foreverRaidsLoading || steps.length === 0) return null

  const completedCount = steps.filter(s => s.complete).length
  const allComplete = completedCount === steps.length
  const progress = steps.length > 0 ? (completedCount / steps.length) * 100 : 0

  // Waiting steps still count toward the total (D-03); a completed step is
  // always "done" even if it would otherwise be waiting.
  const isWaitingStep = (step: SetupStep) =>
    foreverAwaitingRaids && !step.complete && (step.id === 'submissions' || step.id === 'raid')

  const currentStep = steps.find(s => !s.complete && !isWaitingStep(s))
  const currentStepId = currentStep?.id ?? null
  // With nothing left but waiting steps, the first of those is shown.
  const shownStep = steps.find(s => s.id === pickedStepId) ?? currentStep ?? steps.find(s => !s.complete) ?? steps[0]

  const getStepStatus = (step: SetupStep): StepStatus => {
    if (step.complete) return 'done'
    if (isWaitingStep(step)) return 'waiting'
    if (step.id === currentStepId) return 'current'
    return 'upcoming'
  }

  // Guild icon or fallback
  const guildAvatar = (
    <GuildIcon
      guildId={guildId}
      src={guildIconUrl}
      alt=""
      size={40}
      className="w-10 h-10 rounded-lg shrink-0 outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
      fallback={
        <div className="w-10 h-10 rounded-lg shrink-0 bg-accent/15 flex items-center justify-center outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
          <span className="text-accent font-bold text-16">{guildName.charAt(0).toUpperCase()}</span>
        </div>
      }
    />
  )

  // Celebration state
  if (celebrating || allComplete) {
    return (
      <Card className="dark relative overflow-hidden bg-background-subtle border-accent/30">
        <Scene src={sceneSrc} sizes={SCENE_SIZES} eager className="object-right" />
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none bg-gradient-to-t from-background-subtle from-35% via-background-subtle/75 via-60% to-background-subtle/10" />
        <div className="relative px-6 pt-6 pb-8 flex flex-col items-center text-center">
          <StepArt
            src={CELEBRATION_ART}
            sizes="(min-width: 640px) 288px, 224px"
            eager
            className="w-56 h-56 sm:w-72 sm:h-72 animate-slide-in-bottom motion-reduce:animate-none"
          />
          <h2 className="mt-4 text-24 font-bold text-foreground text-balance break-words max-w-full">
            {guildName} is ready for loot
          </h2>
          <p className="text-foreground-secondary text-14 mt-2 max-w-sm">
            All {steps.length} steps complete. Your guild is set up for fair, transparent loot distribution.
          </p>
          <div aria-hidden="true" className="mt-5 flex flex-wrap justify-center gap-2">
            {steps.map(step => (
              <span
                key={step.id}
                className="flex w-12 h-12 items-center justify-center rounded-lg border-2 border-success bg-background-subtle"
              >
                <StepArt src={artFor(step.id)} sizes="40px" className="w-10 h-10" />
              </span>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDismissCelebration}
            className="mt-5 text-muted-foreground"
          >
            Dismiss
          </Button>
        </div>
      </Card>
    )
  }

  const shownStatus = getStepStatus(shownStep)
  const shownHref = shownStep.href

  return (
    <Card className="overflow-hidden">
      {/* Header with guild identity */}
      <div className="px-5 pt-5 pb-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {guildAvatar}
            <div className="min-w-0">
              <h2 id={headingId} className="text-16 font-bold text-foreground truncate">
                Set up {guildName}
              </h2>
              <p className="text-muted-foreground text-12 mt-0.5">
                {completedCount} of {steps.length} steps done
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="flex w-11 h-11 -mr-3 -mt-3 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            aria-label="Dismiss setup guide"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} />
          </button>
        </div>

        {/* Progress: one continuous track, one accent fill by count (D-01) */}
        <div
          className="mt-4 h-2 rounded-full bg-muted overflow-hidden"
          role="progressbar"
          aria-labelledby={headingId}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={completedCount}
          aria-valuetext={`${completedCount} of ${steps.length} steps done`}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-slow motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Spotlight: the picked step, or the next one to do. The painting is
          dark in both themes, so the panel uses the dark tokens in both. */}
      <div className="dark relative overflow-hidden bg-background-subtle">
        <Scene src={sceneSrc} sizes={SCENE_SIZES} eager className="object-right" />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-t from-background-subtle from-40% to-transparent sm:bg-gradient-to-r sm:from-background-subtle sm:from-25% sm:via-background-subtle/70 sm:via-60% sm:to-background-subtle/10"
        />
        <div className="relative flex flex-col-reverse sm:flex-row items-center gap-4 sm:gap-8 px-5 py-6 sm:px-10 lg:px-16 sm:min-h-72">
          <div aria-live="polite" className="w-full min-w-0 flex-1 text-center sm:text-left">
            <h3
              ref={stepHeadingRef}
              tabIndex={-1}
              className="text-24 sm:text-28 font-bold text-foreground text-balance focus:outline-none"
            >
              {shownStep.title}
            </h3>
            {shownStatus === 'done' ? (
              <p className="mt-2 flex items-center justify-center sm:justify-start gap-1.5 text-14 font-medium text-success">
                <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.5} aria-hidden="true" />
                Done
              </p>
            ) : (
              <p className="mt-2 max-w-md mx-auto sm:mx-0 text-14 text-foreground-secondary">{shownStep.description}</p>
            )}
            {shownStatus === 'waiting' && (
              <p className="mt-3 flex items-center justify-center sm:justify-start gap-1.5 text-13 font-medium text-foreground">
                <HugeiconsIcon icon={Clock01Icon} size={16} aria-hidden="true" />
                {FOREVER_WAITING_NOTE}
              </p>
            )}
            {(shownStatus === 'current' || shownStatus === 'upcoming') && shownHref && (
              <Button onClick={() => router.push(shownHref)} className="mt-5">
                {shownStep.cta}
                <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="ml-1.5" />
              </Button>
            )}
            {/* Stays once the step is done: there is always one more raider to invite. */}
            {shownStep.id === 'invite' && (
              <InviteWays
                guildId={guildId}
                invite={invite}
                discordLinked={!!activeGuild?.discord_server_id}
                onInviteChange={setInvite}
              />
            )}
            {shownStep.id === 'invite' && shownStatus !== 'done' && (
              <div className="mt-4 flex flex-col sm:flex-row items-center gap-x-3 gap-y-2">
                <Button variant="outline" onClick={handleInvitesSent} className="shrink-0">
                  <HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" />
                  Mark as done
                </Button>
                <p className="text-13 text-foreground-secondary">
                  Or leave it. It ticks itself off when a raider joins.
                </p>
              </div>
            )}
          </div>
          <StepArt
            key={shownStep.id}
            src={artFor(shownStep.id)}
            sizes="(min-width: 640px) 224px, 160px"
            eager
            className="w-40 h-40 sm:w-56 sm:h-56 shrink-0 animate-slide-in-bottom motion-reduce:animate-none"
          />
        </div>
      </div>

      {/* Steps: one gear slot each, in order */}
      <ol aria-labelledby={headingId} className="flex px-2 sm:px-4 py-4">
        {steps.map((step, index) => {
          const status = getStepStatus(step)
          const shown = step.id === shownStep.id

          return (
            <li key={step.id} className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setPickedStepId(step.id)}
                aria-pressed={shown}
                aria-current={status === 'current' ? 'step' : undefined}
                className="group flex w-full flex-col items-center gap-2 rounded-lg px-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative flex w-9 h-9 sm:w-16 sm:h-16 items-center justify-center rounded-lg border-2 bg-background-subtle transition-colors',
                    shown ? 'border-accent' : 'border-border group-hover:border-border-strong',
                    status === 'current' && 'shadow-glow-accent'
                  )}
                >
                  <StepArt
                    src={artFor(step.id)}
                    sizes="56px"
                    className={cn('w-7 h-7 sm:w-14 sm:h-14', status !== 'done' && status !== 'current' && 'grayscale opacity-80')}
                  />
                  <span
                    className={cn(
                      'absolute -bottom-1.5 -right-1 sm:-right-1.5 flex w-5 h-5 items-center justify-center rounded-full text-11 font-semibold tabular-nums ring-2 ring-card',
                      status === 'done' && 'bg-success text-success-foreground',
                      // Dark text on the accent: white fails WCAG AA at 11px.
                      status === 'current' && 'bg-accent text-success-foreground',
                      (status === 'upcoming' || status === 'waiting') && 'bg-muted text-muted-foreground'
                    )}
                  >
                    {status === 'done' ? (
                      <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2.5} />
                    ) : status === 'waiting' ? (
                      <HugeiconsIcon icon={Clock01Icon} size={12} />
                    ) : (
                      index + 1
                    )}
                  </span>
                </span>
                {/* Phones have no room for six labels; the spotlight names the picked step. */}
                <span
                  className={cn(
                    'sr-only sm:not-sr-only text-12 font-medium text-center text-balance',
                    shown ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
                  )}
                >
                  {step.title}
                </span>
                {status === 'done' && <span className="sr-only">, done</span>}
                {status === 'waiting' && <span className="sr-only">, {FOREVER_WAITING_NOTE.toLowerCase()}</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
