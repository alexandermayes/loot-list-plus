'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Modal, ModalFooter, ModalTitle } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { ArtStage, PaintedArt } from '@/components/ui/painted-art'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { HeadlineWord } from '@/components/ui/typography'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { usePremiumCheckout, type BillingInterval } from '@/app/hooks/usePremiumCheckout'
import { trackClientEvent } from '@/utils/analytics/client'
import PremiumItemTooltip from './PremiumItemTooltip'

const FEATURES = [
  'Multiple raid teams with separate schedules and attendance',
  'Officer activity feed: every change, who made it, and when',
  'Reserve runs for pugs and one-off raids, with shareable join links',
  'Discord bot lookups with /score and /priority',
  'An API for your loot history, for your own website or spreadsheet',
  'Priority support in the LootList+ Discord',
  'Covers every member of your guild',
]

const PRICING: Record<BillingInterval, { amount: string; per: string; note: string }> = {
  annual: { amount: '$39', per: '/year', note: '$3.25 a month, save 35%' },
  monthly: { amount: '$4.99', per: '/month', note: 'Cancel anytime' },
}

interface UpgradeModalProps {
  open: boolean
  onClose: () => void
  /** Where the modal was opened from, for the pro_modal_viewed event */
  source: string
}

/**
 * In-app upgrade modal: what Premium includes, a Monthly/Annual toggle, and
 * checkout right here for officers. Members see the same pitch with a nudge
 * to their officers instead of a buy button.
 */
export default function UpgradeModal({ open, onClose, source }: UpgradeModalProps) {
  const { activeGuild, hasPermission } = useGuildContext()
  const { startCheckout, redirecting, trialAvailable } = usePremiumCheckout(source)
  const [interval, setInterval] = useState<BillingInterval>('annual')

  const isOfficer = hasPermission('manage_settings')
  const requirementMet = !activeGuild || isOfficer
  const price = PRICING[interval]

  useEffect(() => {
    if (open) {
      trackClientEvent('pro_modal_viewed', { source, guild_id: activeGuild?.id })
    }
  }, [open, source, activeGuild?.id])

  return (
    <Modal open={open} onClose={onClose} size="full" className="relative">
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto overflow-x-hidden md:grid-cols-[2fr_3fr]">
        {/* The drop itself: the smith holds it up, and its tooltip says what it is. */}
        <div className="flex flex-col items-center justify-center overflow-hidden border-border md:border-r md:px-6 md:pb-7">
          <ArtStage className="h-[min(180px,26vh)] w-full md:h-[min(300px,40vh)]">
            <PaintedArt name="forge" priority className="h-[94%] w-auto max-w-full" />
          </ArtStage>
          {/* On a phone the plan below says the same, so the words start sooner. */}
          <PremiumItemTooltip
            variant="compact"
            requirementMet={requirementMet}
            className="relative -mt-5 hidden w-full max-w-[320px] md:block"
          />
        </div>

        {/* Plan panel */}
        <div className="flex flex-col gap-5 px-5 pb-6 pt-3 sm:px-6 md:pt-7">
          <ModalTitle className="text-center text-24 font-bold text-balance md:pr-10 md:text-left md:text-28">
            <HeadlineWord>Legendary</HeadlineWord> tools for bigger guilds
          </ModalTitle>

          <SegmentedControl
            options={[
              { value: 'annual', label: 'Annual · save 35%' },
              { value: 'monthly', label: 'Monthly' },
            ]}
            value={interval}
            onChange={(v) => setInterval(v)}
            className="self-center md:self-start"
          />

          <div className="text-center md:text-left">
            <div className="flex items-baseline justify-center gap-1.5 md:justify-start">
              <span className="text-40 font-bold leading-none text-foreground">{price.amount}</span>
              <span className="text-14 text-muted-foreground">{price.per} per guild</span>
            </div>
            <p className="mt-1.5 text-13 text-muted-foreground">{price.note}</p>
            {trialAvailable && (
              <p className="mt-2 text-13 text-foreground-secondary text-pretty">
                Starts with a 14-day free trial, no credit card required. Premium
                pauses when the trial ends unless you add a payment method.
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-13 font-medium text-foreground-secondary">Unlock for your whole guild:</p>
            <ul className="space-y-2">
              {FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-13 text-foreground">
                  <span className="shrink-0 text-accent" aria-hidden="true">✦</span>
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <ModalFooter className="flex-wrap">
        {!isOfficer && (
          <p className="mr-auto text-13 text-muted-foreground">
            Only guild officers can upgrade. Send one this way.
          </p>
        )}
        <Button asChild variant="outline">
          <Link href="/premium" onClick={onClose}>See full details</Link>
        </Button>
        {isOfficer && (
          <Button onClick={() => startCheckout(interval)} loading={redirecting !== null}>
            {trialAvailable
              ? 'Start 14-day free trial'
              : `Upgrade · ${interval === 'annual' ? '$39/year' : '$4.99/month'}`}
          </Button>
        )}
      </ModalFooter>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={20} />
      </button>
    </Modal>
  )
}
