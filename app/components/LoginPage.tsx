'use client'

import { createClient } from '@/utils/supabase/client'
import Image from 'next/image'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { trackClientEvent, getFirstTouchLandingPage } from '@/utils/analytics/client'
import { Button } from '@/components/ui/button'
import { Modal, ModalTitle, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ArtStage, PaintedArt } from '@/components/ui/painted-art'
import { HeadlineWord } from '@/components/ui/typography'
import { cn } from '@/lib/utils'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'

interface LoginPageProps {
  nextParam?: string | null
  isAuthenticated?: boolean
  authError?: string | null
}

// Proposed copy; owner sign-off is pending.
const INVITE_CHECK_ERROR = "Couldn't check this invite. Check your connection and reload the page."

// The invite and the welcome share the stage, so joining swaps one for the other.
const sceneClass =
  'absolute inset-0 m-auto h-[89%] w-auto max-w-full transition-opacity duration-slow motion-reduce:transition-none'

export default function LoginPage({ nextParam = null, isAuthenticated = false, authError = null }: LoginPageProps) {
  const supabase = createClient()

  // Extract invite code from next param
  const inviteCode = nextParam?.match(/code=([A-Z0-9]+)/i)?.[1] || null

  const [user, setUser] = useState<Record<string, unknown> | null>(isAuthenticated ? {} : null)
  const [guildInfo, setGuildInfo] = useState<{ guild: { name: string; realm: string | null; faction: string } } | null>(null)
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [joinSuccess, setJoinSuccess] = useState(false)

  useEffect(() => {
    if (!inviteCode) return

    // Fetch guild info for invite code preview
    const init = async () => {
      try {
        const res = await fetch(`/api/guild-invites/${inviteCode}`)
        if (res.ok) {
          const data = await res.json()
          if (data?.guild) {
            setGuildInfo(data)
            setShowInviteModal(true)
          }
          return
        }
        // The server names why a code no longer works; a crash is not the code's fault.
        const data = res.status < 500 ? await res.json().catch(() => null) : null
        setInviteError(data?.error || INVITE_CHECK_ERROR)
      } catch {
        setInviteError(INVITE_CHECK_ERROR)
      }
    }

    init()
  }, [inviteCode])

  const handleDiscordLogin = async () => {
    trackClientEvent('sign_in_clicked')
    trackClientEvent('discord_oauth_started', {
      source_page: getFirstTouchLandingPage(),
      cta_placement: 'login_page',
    })
    const callbackUrl = nextParam
      ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextParam)}`
      : `${window.location.origin}/auth/callback`
    await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: callbackUrl,
        scopes: 'identify guilds'
      }
    })
  }

  const handleJoinGuild = async () => {
    if (!inviteCode) return

    setJoining(true)
    setJoinError('')

    try {
      const response = await fetch(`/api/guild-invites/${inviteCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      const data = await response.json()

      if (!response.ok) {
        setJoinError(data.error || 'Couldn\'t join guild. Try again.')
        setJoining(false)
        return
      }

      setJoinSuccess(true)
      setTimeout(() => {
        if (data.needs_character_creation) {
          window.location.href = '/overview?create_character=true'
        } else {
          window.location.href = '/overview'
        }
      }, 1500)
    } catch {
      setJoinError('Couldn\'t join guild. Check your connection.')
      setJoining(false)
    }
  }

  const discordIcon = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
    </svg>
  )

  return (
    <div className="min-h-screen bg-[#151515] flex">
      {/* Left side - Background image (uses CSS background to avoid hydration flicker) */}
      <div
        className="hidden lg:block lg:w-1/2 relative bg-cover bg-center"
        style={{ backgroundImage: 'url(/images/landing/landing-background-1920w.webp)' }}
      >
        <div className="absolute top-[60px] left-[60px] z-10">
          <Image src="/logo.svg" alt="LootList+" width={179} height={28} className="h-7 w-auto" />
        </div>
      </div>

      {/* Right side - Login content */}
      <div className="w-full lg:w-1/2 bg-[#09090c] flex flex-col min-h-screen">
        <div className="lg:hidden p-6">
          <Image src="/logo.svg" alt="LootList+" width={140} height={22} className="h-6 w-auto" />
        </div>

        <div className="absolute top-4 right-4 lg:top-[50px] lg:right-[60px]">
          <Button
            onClick={handleDiscordLogin}
            variant="ghost"
            className="bg-[#141519] hover:bg-[#1c1d24] text-foreground text-base font-semibold px-5 py-3 rounded-full transition-colors"
          >
            Log in
          </Button>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 lg:px-[60px]">
          <div className="w-full max-w-[373px] flex flex-col items-center gap-[60px]">
            <div className="flex flex-col items-center gap-5 w-full">
              <Image src="/lootlist-icon.svg" alt="" width={33} height={44} className="w-8 h-11" />
              <h1 className="text-32 lg:text-42 font-bold text-foreground text-center leading-[1.02]">
                Fair loot decisions, out of the spreadsheet.
              </h1>
              <p className="text-muted-foreground text-base text-center">
                Connect with Discord to create your guild or join one you have already been invited to. Core features are free.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 w-full">
              {authError && (
                <Alert variant="destructive" className="mb-2">
                  <AlertDescription>
                    {authError === 'auth_failed'
                      ? 'Discord sign-in failed. Try again or check that popups aren\'t blocked.'
                      : `Sign-in error: ${authError}`}
                  </AlertDescription>
                </Alert>
              )}
              {inviteError && (
                <Alert variant="destructive" className="mb-2">
                  <AlertDescription>
                    {inviteError}
                    {user && (
                      <>
                        {' '}
                        <Link href="/overview" className="underline">Go to overview</Link>
                      </>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              <Button
                onClick={handleDiscordLogin}
                variant="primary"
                className="w-full bg-foreground hover:bg-foreground/90 text-[#0a0a0a] font-medium text-base px-5 py-3 rounded-full flex items-center justify-center gap-3 transition-colors border border-[#383838]"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                </svg>
                Continue with Discord
              </Button>

              <a
                href="https://www.getlootlist.com/#how-it-works"
                className="w-full bg-[#141519] hover:bg-[#1c1d24] text-foreground font-medium text-base px-5 py-3 rounded-full flex items-center justify-center transition-colors"
              >
                See how it works
              </a>

              <p className="text-muted-foreground text-sm text-center mt-2">
                By continuing, you agree to our{' '}
                <Link href="/terms" className="text-foreground underline hover:text-foreground-secondary">Terms of Service</Link>{' '}
                and{' '}
                <Link href="/privacy" className="text-foreground underline hover:text-foreground-secondary">Privacy Policy</Link>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Invite Code Modal */}
      {guildInfo && (
        <Modal open={showInviteModal} onClose={() => setShowInviteModal(false)} size="sm" className="relative">
          <ModalBody className="overflow-x-hidden p-0 text-center sm:p-0">
            <ArtStage className="h-[min(190px,28vh)] sm:h-[min(220px,30vh)]">
              <PaintedArt name="invite" priority className={cn(sceneClass, joinSuccess && 'opacity-0')} />
              <PaintedArt name="mugs" priority className={cn(sceneClass, !joinSuccess && 'opacity-0')} />
            </ArtStage>
            <div className="px-5 pb-5 pt-2 sm:px-6 sm:pb-6" aria-live="polite">
              <ModalTitle className="text-24 font-bold text-balance [overflow-wrap:anywhere]">
                {joinSuccess ? 'Welcome to' : "You're invited to"}{' '}
                <HeadlineWord>{guildInfo.guild.name}</HeadlineWord>
              </ModalTitle>
              <p className="mt-2 text-13 text-muted-foreground">
                {[guildInfo.guild.realm, guildInfo.guild.faction].filter(Boolean).join(' · ')}
              </p>
              {joinSuccess ? (
                <div className="mt-4 flex justify-center">
                  <LoadingSpinner text="Opening your guild..." />
                </div>
              ) : !user && (
                <p className="mt-3 text-14 text-foreground-secondary text-pretty">
                  Sign in with Discord and you can join straight away.
                </p>
              )}
              {joinError && !joinSuccess && (
                <Alert variant="destructive" className="mt-4 text-left">
                  <AlertDescription>{joinError}</AlertDescription>
                </Alert>
              )}
            </div>
          </ModalBody>
          {!joinSuccess && (
            <ModalFooter>
              {user ? (
                <Button variant="primary" onClick={handleJoinGuild} className="w-full" loading={joining}>
                  Join guild
                </Button>
              ) : (
                <Button variant="primary" onClick={handleDiscordLogin} className="w-full">
                  {discordIcon}
                  Sign in with Discord to join
                </Button>
              )}
            </ModalFooter>
          )}
          {/* Last in the dialog so opening it puts the keyboard on the join button, not on Close. */}
          <button
            type="button"
            onClick={() => setShowInviteModal(false)}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-foreground-secondary transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={20} />
          </button>
        </Modal>
      )}
    </div>
  )
}
