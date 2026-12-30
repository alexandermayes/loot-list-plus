'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { trackClientEvent } from '@/utils/analytics/client'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link01Icon } from '@hugeicons/core-free-icons'

/** An invite code as /api/guild-invites returns it. */
export interface InviteCode {
  code: string
  share_url: string
  expires_at: string | null
  max_uses: number | null
  current_uses: number
  is_active: boolean
}

/** What we know about the guild's codes. "No code" is an answer; "failed" is not. */
export type InviteRead =
  | { status: 'ready'; code: InviteCode | null }
  | { status: 'forbidden' }
  | { status: 'failed' }

/** Opens the join dialog on the raider's Discord servers, after sign-in if needed. */
const DISCORD_JOIN_PATH = '/guild-select/discord-join'

/**
 * The code to hand out: one that still works, by the same rules the join route
 * applies. A code with no limits comes first, so a one-off code made for a
 * single raider is not the one sent to everybody.
 */
export function pickInviteCode(codes: readonly InviteCode[], now = new Date()): InviteCode | null {
  const working = codes.filter(code =>
    code.is_active &&
    !(code.expires_at && new Date(code.expires_at) < now) &&
    !(code.max_uses && code.current_uses >= code.max_uses)
  )
  return working.find(code => !code.expires_at && !code.max_uses) ?? working[0] ?? null
}

export async function readInviteCode(guildId: string): Promise<InviteRead> {
  try {
    const response = await fetch(`/api/guild-invites?guild_id=${guildId}`)
    if (response.status === 403) return { status: 'forbidden' }
    if (!response.ok) return { status: 'failed' }
    const { invite_codes } = await response.json()
    return { status: 'ready', code: pickInviteCode(invite_codes ?? []) }
  } catch {
    return { status: 'failed' }
  }
}

function codeLimits(code: InviteCode): string {
  const left = code.max_uses ? code.max_uses - code.current_uses : null
  return [
    left !== null && `${left} ${left === 1 ? 'use' : 'uses'} left`,
    code.expires_at && `Expires ${new Date(code.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
  ].filter(Boolean).join('. ')
}

interface InviteWaysProps {
  guildId: string
  invite: InviteRead
  /** The guild has a Discord server linked, so its members can join without a code. */
  discordLinked: boolean
  onInviteChange: (invite: InviteRead) => void
}

/** The setup guide's two ways to invite raiders: a code, or the guild's Discord server. */
export function InviteWays({ guildId, invite, discordLinked, onInviteChange }: InviteWaysProps) {
  const { showNotification } = useNotification()
  const [busy, setBusy] = useState(false)
  const code = invite.status === 'ready' ? invite.code : null
  const limits = code ? codeLimits(code) : ''

  const copyLink = async (url: string, copied: string, event: 'invite_code_copied' | 'discord_join_link_copied') => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      showNotification('error', `Your browser blocked the copy. Here's the link: ${url}`)
      return
    }
    trackClientEvent(event, { source: 'setup_guide' })
    showNotification('success', copied)
  }

  const createCode = async () => {
    setBusy(true)
    try {
      const response = await fetch('/api/guild-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: guildId }),
      })
      if (!response.ok) throw new Error(`guild-invites answered ${response.status}`)
      const { invite_code } = await response.json()
      trackClientEvent('invite_code_created', { source: 'setup_guide' })
      onInviteChange({ status: 'ready', code: invite_code })
    } catch (error) {
      console.error('Error creating invite code:', error)
      showNotification('error', "Couldn't create an invite code. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  const retry = async () => {
    setBusy(true)
    onInviteChange(await readInviteCode(guildId))
    setBusy(false)
  }

  return (
    <div className="mt-5 grid gap-3 text-left xl:grid-cols-2">
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <HugeiconsIcon icon={Link01Icon} size={20} aria-hidden="true" className="shrink-0 text-foreground" />
          <h4 className="text-14 font-semibold text-foreground">With a code</h4>
        </div>
        <div className="flex-1 text-13 text-foreground-secondary">
          {invite.status === 'failed' ? (
            <p>Couldn&apos;t load your invite code.</p>
          ) : invite.status === 'forbidden' ? (
            <p>Your role can&apos;t see invite codes. Ask an officer to send one out.</p>
          ) : (
            <>
              <p>Works for anyone who has it.</p>
              {code && (
                <p className="mt-1">
                  Code <code className="font-mono text-foreground break-all">{code.code}</code>
                  {limits && <span className="block">{limits}</span>}
                </p>
              )}
            </>
          )}
        </div>
        {invite.status === 'failed' ? (
          <Button variant="outline" onClick={retry} loading={busy}>Try again</Button>
        ) : invite.status === 'forbidden' ? null : code ? (
          <Button onClick={() => copyLink(code.share_url, 'Invite link copied', 'invite_code_copied')}>
            Copy invite link
          </Button>
        ) : (
          <Button onClick={createCode} loading={busy}>Create invite code</Button>
        )}
      </Card>

      {discordLinked && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2">
            <Image src="/discord-icon.svg" alt="" width={20} height={20} className="h-5 w-5 shrink-0" />
            <h4 className="text-14 font-semibold text-foreground">With Discord</h4>
          </div>
          <p className="flex-1 text-13 text-foreground-secondary">
            Anyone in your Discord server can join. No code needed.
          </p>
          <Button
            variant="outline"
            onClick={() => copyLink(
              `${window.location.origin}${DISCORD_JOIN_PATH}`,
              'Discord join link copied',
              'discord_join_link_copied'
            )}
          >
            Copy Discord link
          </Button>
        </Card>
      )}
    </div>
  )
}
