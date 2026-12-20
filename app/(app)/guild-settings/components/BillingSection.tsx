'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Heading } from '@/components/ui/typography'
import { Button } from '@/components/ui/button'
import { isPro } from '@/domain/guild/feature-flags'
import UpgradeModal from '@/app/components/UpgradeModal'
import { PremiumMoment } from '@/app/components/PremiumMoment'
import { PaintedArt } from '@/components/ui/painted-art'
import { Card } from '@/components/ui/card'
import { LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/loading-spinner'
import { billingViewState, trialEligible } from '@/lib/billing/subscription-view'

interface SubscriptionRow {
  status: string | null
  billing_interval: string | null
  current_period_end: string | null
  cancel_at_period_end: boolean
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
}

// Awaiting owner sign-off, see finding 71 in UX-OVERHAUL-2026-12.md.
const TURNING_ON = 'Checkout is done. Turning Premium on…'
const STILL_OFF = "Checkout went through, but Premium isn't on yet. It can take a minute. Reload this page to check."

/** Stripe tells the server about a checkout on its own time, usually within seconds. */
const TIER_CHECKS = 10
const TIER_CHECK_MS = 2000

/** Drops ?billing= so a reload doesn't repeat the news. */
function dropBillingParam() {
  const params = new URLSearchParams(window.location.search)
  params.delete('billing')
  const remaining = params.toString()
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
  )
}

/**
 * LootList+ Premium card in guild settings. Officers see the guild's tier,
 * can upgrade (Stripe Checkout) or manage/cancel (Stripe customer portal).
 */
export function BillingSection() {
  const { activeGuild, hasPermission, refreshGuilds } = useGuildContext()
  const { showNotification } = useNotification()
  const supabase = createClient()
  // undefined = the guild_subscriptions lookup has not resolved yet; null =
  // it resolved and found no row. Keeping these distinct (rather than
  // starting from null) is what stops a paused guild from flashing the
  // free-tier upsell, or a lapsed guild from flashing the trial promise,
  // for one frame before the lookup settles.
  const [subscription, setSubscription] = useState<SubscriptionRow | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [turningOn, setTurningOn] = useState(false)
  const [momentOpen, setMomentOpen] = useState(false)

  const guildIsPro = isPro(activeGuild)
  const canManage = hasPermission('manage_settings')

  useEffect(() => {
    if (!activeGuild?.id || !canManage) return
    supabase
      .from('guild_subscriptions')
      .select('status, billing_interval, current_period_end, cancel_at_period_end, stripe_customer_id, stripe_subscription_id')
      .eq('guild_id', activeGuild.id)
      .maybeSingle()
      .then(({ data }: { data: SubscriptionRow | null }) => setSubscription(data ?? null))
    // guildIsPro: a checkout that just landed has a subscription row now.
  }, [activeGuild?.id, canManage, guildIsPro, supabase])

  // Stripe sends a cancelled checkout back here with ?billing=cancelled.
  // Say so once, then drop the param so a reload doesn't repeat it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('billing') !== 'cancelled') return
    showNotification('info', "Checkout cancelled. You weren't charged.")
    dropBillingParam()
  }, [showNotification])

  // A finished checkout comes back with ?billing=success, often before Stripe
  // has told the server. Wait for the guild's own tier, so nothing here says
  // Premium is on before it is. The param stays until then, because loading the
  // guild again can remount this card.
  const guildId = activeGuild?.id
  useEffect(() => {
    if (!guildId || !canManage) return
    if (new URLSearchParams(window.location.search).get('billing') !== 'success') return
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    let checks = 0
    const check = async () => {
      if (guildIsPro) {
        setTurningOn(false)
        setMomentOpen(true)
        dropBillingParam()
        return
      }
      setTurningOn(true)
      const { data } = await supabase.from('guilds').select('subscription_tier').eq('id', guildId).maybeSingle()
      if (stopped) return
      // Once this lands, guildIsPro flips and the effect starts over above.
      if (isPro(data)) await refreshGuilds()
      if (stopped) return
      if (++checks >= TIER_CHECKS) {
        setTurningOn(false)
        dropBillingParam()
        showNotification('info', STILL_OFF)
        return
      }
      timer = setTimeout(check, TIER_CHECK_MS)
    }
    timer = setTimeout(check, 0)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [guildId, canManage, guildIsPro, refreshGuilds, showNotification, supabase])

  const openPortal = useCallback(async () => {
    if (!activeGuild || busy) return
    setBusy(true)
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) {
        showNotification('error', data.error || 'Couldn\'t open the billing portal. Try again.')
        setBusy(false)
        return
      }
      window.location.href = data.url
    } catch {
      showNotification('error', 'Couldn\'t open the billing portal. Try again.')
      setBusy(false)
    }
  }, [activeGuild, busy, showNotification])

  if (!activeGuild || !canManage) return null

  const viewState = turningOn && !guildIsPro ? 'turning-on' : billingViewState(guildIsPro, subscription)

  const renewalDate = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString(undefined, {
        year: 'numeric', month: 'long', day: 'numeric',
      })
    : null

  return (
    <Card className="overflow-hidden">
      <div className="p-6 border-b border-border">
        <div className="flex items-center gap-2">
          <Heading level={2}>LootList+ Premium</Heading>
          {viewState === 'pro' && (
            <span className="text-11 font-semibold uppercase tracking-wide bg-success/15 text-success rounded-full px-2 py-0.5">
              Active
            </span>
          )}
          {viewState === 'paused' && (
            <span className="text-11 font-semibold uppercase tracking-wide bg-warning/15 text-warning rounded-full px-2 py-0.5">
              Paused
            </span>
          )}
        </div>
        <p className="text-muted-foreground text-13 mt-1">
          Multiple raid teams, officer activity feed, reserve runs, and priority support
        </p>
      </div>
      <div className="p-6 space-y-4">
        {viewState === 'loading' && (
          <LoadingRegion label="Loading billing" className="space-y-4">
            <SkeletonText lines={2} className="text-13 max-w-md" />
            <Skeleton className="h-11 w-44 rounded-pill" />
          </LoadingRegion>
        )}
        {viewState === 'turning-on' && (
          <p role="status" className="flex items-center gap-2 text-13 text-muted-foreground">
            <Spinner size="sm" />
            {TURNING_ON}
          </p>
        )}
        {viewState === 'pro' && (
          <>
            <p className="text-13 text-muted-foreground">
              {subscription?.stripe_customer_id ? (
                subscription.cancel_at_period_end && renewalDate
                  ? `Premium is cancelled and ends on ${renewalDate}.`
                  : renewalDate
                    ? `Renews ${subscription.billing_interval === 'year' ? 'yearly' : 'monthly'} on ${renewalDate}.`
                    : 'Premium is active.'
              ) : (
                'Premium is active (complimentary).'
              )}
            </p>
            {subscription?.stripe_customer_id && (
              <Button variant="outline" onClick={openPortal} loading={busy}>
                Manage billing
              </Button>
            )}
          </>
        )}
        {viewState === 'paused' && (
          <>
            <p className="text-13 text-muted-foreground">
              Your trial ended, so Premium is paused. Add a payment method to
              turn it back on. Your guild data is safe and nothing was lost.
            </p>
            <Button variant="primary" onClick={openPortal} loading={busy}>
              Add payment method
            </Button>
          </>
        )}
        {viewState === 'free' && (
          <div className="flex items-center justify-between gap-6">
            <div className="space-y-4">
              <p className="text-13 text-muted-foreground">
                Your guild is on the free tier. Premium is $4.99/month or $39/year
                for the whole guild.{' '}
                {trialEligible(subscription)
                  ? 'It starts with a 14-day free trial, and no credit card is required.'
                  : 'Premium starts as soon as you subscribe.'}
              </p>
              <Button variant="primary" onClick={() => setShowUpgradeModal(true)}>
                See what&apos;s in Premium
              </Button>
            </div>
            <PaintedArt name="forge" sizes="140px" className="-my-3 hidden h-[130px] w-auto shrink-0 sm:block" />
            <UpgradeModal
              open={showUpgradeModal}
              onClose={() => setShowUpgradeModal(false)}
              source="guild_settings"
            />
          </div>
        )}
      </div>
      <PremiumMoment open={momentOpen} onClose={() => setMomentOpen(false)} guildName={activeGuild.name} />
    </Card>
  )
}
