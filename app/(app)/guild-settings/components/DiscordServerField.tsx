'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { LoadingRegion, SkeletonText } from '@/components/ui/skeleton'
import { RotateClockwiseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { discordGuildIconUrl } from '@/lib/discord-icon-url'
import {
  DISCORD_BOT_INVITE_URL,
  loadDiscordServers,
  type DiscordServer,
} from '@/lib/discord-server-list'

/** Opens the picker on arrival. The Reconnect Discord round trip lands here. */
const LINK_DISCORD_PARAM = 'linkDiscord'
const LINK_DISCORD_PATH = `/guild-settings?${LINK_DISCORD_PARAM}=1`

export interface DiscordFieldError {
  message: string
  /** Only signing in with Discord again helps. */
  expired: boolean
}

interface DiscordServerFieldProps {
  /** The saved link. */
  linkedServerId: string | null
  /** The server chosen here and not saved yet. */
  picked: DiscordServer | null
  onPick: (server: DiscordServer | null) => void
  /** Only the guild owner may change the link. Everyone else reads it. */
  canEdit: boolean
  saving: boolean
  userId: string
  /** Why the last save could not link the picked server. */
  saveError: DiscordFieldError | null
}

/** What the bot can see of a server. Not being in it and not getting an answer are different. */
interface ServerRead {
  id: string
  status: 'ready' | 'no_bot' | 'failed'
  name: string | null
  iconUrl: string | null
}

async function readServer(id: string): Promise<ServerRead> {
  const unread = { id, name: null, iconUrl: null }
  try {
    const response = await fetch(`/api/discord/guild-icon?serverId=${encodeURIComponent(id)}`)
    if (response.ok) {
      const data = await response.json()
      return { id, status: 'ready', name: data.name ?? null, iconUrl: data.iconUrl ?? null }
    }
    // Discord answers 403 or 404 about a server the bot is not in.
    return { ...unread, status: response.status === 403 || response.status === 404 ? 'no_bot' : 'failed' }
  } catch {
    return { ...unread, status: 'failed' }
  }
}

/** Uses up ?linkDiscord= so a reload doesn't open the picker again. */
function takeLinkDiscordParam(): boolean {
  const params = new URLSearchParams(window.location.search)
  if (!params.has(LINK_DISCORD_PARAM)) return false
  params.delete(LINK_DISCORD_PARAM)
  const remaining = params.toString()
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
  )
  return true
}

/**
 * The guild's Discord server in guild settings: which one is linked, and for
 * the owner a picker of the servers they can link. Picking changes nothing
 * until the form around it is saved.
 */
export function DiscordServerField({
  linkedServerId,
  picked,
  onPick,
  canEdit,
  saving,
  userId,
  saveError,
}: DiscordServerFieldProps) {
  // null until the owner asks for the list: the Discord sign-in has often run out
  // by the time someone opens settings, and that is no news to anyone who did
  // not come here to change the server.
  const [servers, setServers] = useState<DiscordServer[] | null>(null)
  const [loadingServers, setLoadingServers] = useState(false)
  const [loadError, setLoadError] = useState<DiscordFieldError | null>(null)
  const [read, setRead] = useState<ServerRead | null>(null)
  const [checking, setChecking] = useState(false)

  const selectRef = useRef<HTMLSelectElement>(null)
  const openButtonRef = useRef<HTMLButtonElement>(null)
  // A busy button drops keyboard focus, and the picker takes the button's
  // place, so focus is put back by hand after each step.
  const moveFocus = useRef(false)

  const shownId = picked?.id ?? linkedServerId
  const current = read && read.id === shownId ? read : null
  const pickerOpen = servers !== null && servers.length > 0
  // Both can be true at once: a refused save, then a refresh that failed too.
  const errors = [saveError, loadError].filter((e) => e !== null)

  useEffect(() => {
    if (!shownId) return
    let cancelled = false
    readServer(shownId).then((result) => {
      if (!cancelled) setRead(result)
    })
    return () => { cancelled = true }
  }, [shownId])

  const checkAgain = useCallback(async () => {
    if (!shownId) return
    setChecking(true)
    setRead(await readServer(shownId))
    setChecking(false)
  }, [shownId])

  // Adding the bot happens in another tab, so look again on the way back.
  const waitingForBot = current?.status === 'no_bot'
  useEffect(() => {
    if (!waitingForBot) return
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void checkAgain()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [waitingForBot, checkAgain])

  const openPicker = useCallback(async (fresh = false) => {
    setLoadingServers(true)
    setLoadError(null)
    const result = await loadDiscordServers(userId, { fresh })
    if (result.ok) {
      setServers(result.servers)
    } else {
      setLoadError({ message: result.error, expired: result.expired })
    }
    moveFocus.current = true
    setLoadingServers(false)
    return result
  }, [userId])

  const refresh = async () => {
    const result = await openPicker(true)
    // The picked server can be gone from the new list, and then it can't be linked.
    if (result.ok && picked && !result.servers.some((s) => s.id === picked.id)) onPick(null)
  }

  useEffect(() => {
    if (!canEdit) return
    const timer = setTimeout(() => {
      if (takeLinkDiscordParam()) void openPicker()
    }, 0)
    return () => clearTimeout(timer)
  }, [canEdit, openPicker])

  useEffect(() => {
    if (loadingServers || !moveFocus.current) return
    moveFocus.current = false
    const target = pickerOpen ? selectRef.current : openButtonRef.current
    target?.focus()
  }, [loadingServers, pickerOpen])

  const closePicker = () => {
    moveFocus.current = true
    setServers(null)
    setLoadError(null)
    onPick(null)
  }

  const reconnect = async () => {
    const { error: signInError } = await createClient().auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(LINK_DISCORD_PATH)}`,
        scopes: 'identify guilds',
      },
    })
    if (signInError) setLoadError({ message: "Couldn't open Discord. Try again.", expired: true })
  }

  const handleSelect = (serverId: string) => {
    const server = servers?.find((s) => s.id === serverId) ?? null
    setLoadError(null)
    onPick(server && server.id !== linkedServerId ? server : null)
  }

  const inList = pickerOpen && servers.some((s) => s.id === shownId)
  const name = picked?.name ?? current?.name ?? null
  const iconUrl = picked ? discordGuildIconUrl(picked.id, picked.icon) : current?.iconUrl ?? null

  let openLabel = linkedServerId ? 'Change server' : 'Choose server'
  if (loadError) openLabel = loadError.expired ? 'Reconnect Discord' : 'Try again'
  else if (servers) openLabel = 'Check again'

  return (
    <div className="space-y-2">
      <Label htmlFor={pickerOpen ? 'discordServer' : undefined}>Discord server</Label>

      {pickerOpen ? (
        <>
          <div className="flex items-center gap-2">
            <Select
              ref={selectRef}
              id="discordServer"
              value={inList && shownId ? shownId : ''}
              onChange={(e) => handleSelect(e.target.value)}
              disabled={saving || loadingServers}
              aria-describedby="discordServerHint"
              className="min-w-0 flex-1"
            >
              {/* A linked server the owner no longer manages is not in the list, so it is named here. */}
              <option value="" disabled>
                {linkedServerId && !picked && name ? `${name} (linked now)` : 'Select a server'}
              </option>
              {servers.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.name}
                </option>
              ))}
            </Select>
            <Button
              variant="ghost"
              size="sm"
              onClick={refresh}
              loading={loadingServers}
              disabled={saving}
              className="shrink-0 px-2"
              title="Refresh servers"
              aria-label="Refresh servers"
            >
              <HugeiconsIcon icon={RotateClockwiseIcon} size={16} />
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p id="discordServerHint" aria-live="polite" className="text-11 text-muted-foreground">
              {!picked
                ? 'These are the servers you own or have Manage Server in.'
                : linkedServerId
                  ? 'Not switched yet. Save changes to switch, then pick the raid summary channel again.'
                  : 'Not linked yet. Save changes to link it.'}
            </p>
            <Button variant="ghost" size="sm" onClick={closePicker} disabled={saving} className="shrink-0">
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {linkedServerId && !current ? (
              <LoadingRegion label="Loading the linked Discord server" className="min-w-32 flex-1">
                <SkeletonText className="text-13" lineClassName="w-32" />
              </LoadingRegion>
            ) : (
              <div className="flex min-w-32 flex-1 items-center gap-2">
                {linkedServerId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={iconUrl ?? '/discord-icon.svg'} alt="" className="size-6 shrink-0 rounded-full" />
                )}
                <p className={`min-w-0 break-words text-13 ${linkedServerId ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {linkedServerId ? name ?? 'Server linked' : 'No server linked'}
                </p>
              </div>
            )}
            {canEdit && (
              <Button
                ref={openButtonRef}
                variant="outline"
                size="sm"
                onClick={() => (loadError?.expired ? reconnect() : openPicker(servers !== null))}
                loading={loadingServers}
                disabled={saving}
                className="shrink-0"
              >
                {openLabel}
              </Button>
            )}
          </div>
          {canEdit && servers !== null && !loadError ? (
            <p role="status" className="text-11 text-muted-foreground">
              Discord shows no servers you can link. You need to own the server or have Manage Server in it.
            </p>
          ) : canEdit && !linkedServerId && (
            <p className="text-11 text-muted-foreground">
              Link one so its members can join without a code and the bot can post raid summaries.
            </p>
          )}
        </>
      )}

      {errors.length > 0 && (
        <Alert variant="destructive" className="space-y-3 p-3">
          {errors.map((e) => (
            <AlertDescription key={e.message} className="text-13">{e.message}</AlertDescription>
          ))}
          {pickerOpen && errors.some((e) => e.expired) && (
            <Button variant="outline" size="sm" onClick={reconnect}>Reconnect Discord</Button>
          )}
        </Alert>
      )}

      {current && current.status !== 'ready' && (
        <div className="space-y-2">
          <p role="status" className="text-11 text-muted-foreground">
            {current.status === 'no_bot'
              ? "LootList+ Bot isn't in this server. It has to be there to post raid summaries and answer commands."
              : "Couldn't read this server from Discord."}
          </p>
          <div className="flex flex-wrap gap-2">
            {canEdit && current.status === 'no_bot' && (
              <Button asChild variant="outline" size="sm">
                <a href={DISCORD_BOT_INVITE_URL} target="_blank" rel="noreferrer">Add the bot</a>
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={checkAgain} loading={checking}>
              Check again
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
