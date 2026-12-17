'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import ForeverAnnouncementModal from '@/app/components/ForeverAnnouncementModal'
import { parseGameParam, type GameVersion } from '@/domain/expansion/game'
import { GUILD_MODAL_PARAM } from '@/lib/guild-modal-url'

const CreateGuildModal = dynamic(() => import('./CreateGuildModal').then(mod => ({ default: mod.CreateGuildModal })), {
  loading: () => null
})
const JoinGuildModal = dynamic(() => import('./JoinGuildModal').then(mod => ({ default: mod.JoinGuildModal })), {
  loading: () => null
})

interface ModalRequest {
  view: 'create' | 'discord'
  game: GameVersion
}

/**
 * Opens the create or join guild dialog when a link asks for it with
 * ?openGuildModal=create|discord. Creating and joining a guild have no page of
 * their own: /guild-select/create and /guild-select/discord-join redirect
 * here, and so does the Reconnect Discord round trip.
 *
 * Mounted once in AppLayout rather than in the Sidebar, which is not on the
 * page on a phone until the menu is opened. Load it without SSR: it can open a
 * dialog on its first render, and the shared Modal needs document.body.
 *
 * Also owns the WoW Forever announcement, so it can keep that dialog from
 * opening on top of the one the link asked for.
 */
export default function GuildModalFromUrl() {
  const { user } = useGuildContext()
  const { showNotification } = useNotification()
  const searchParams = useSearchParams()
  const [request, setRequest] = useState<ModalRequest | null>(null)
  const [open, setOpen] = useState(false)
  const [handled, setHandled] = useState<string | null>(null)

  const param = searchParams.get(GUILD_MODAL_PARAM)
  const view = param === 'create' || param === 'discord' ? param : null
  const game = parseGameParam(searchParams.get('game'))
  const asked = user && view ? `${view}:${game}` : null

  // Open once per request. The effect below then clears the param, which resets
  // `handled` so the same link works again later on the same page.
  if (asked !== handled) {
    setHandled(asked)
    if (view && asked) {
      setRequest({ view, game })
      setOpen(true)
    }
  }

  // Use the param up, so a reload or the back button does not reopen the dialog.
  useEffect(() => {
    if (!asked) return
    const params = new URLSearchParams(window.location.search)
    params.delete(GUILD_MODAL_PARAM)
    params.delete('game')
    const remaining = params.toString()
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
    )
  }, [asked])

  const close = () => setOpen(false)

  return (
    <>
      {!request && !view && <ForeverAnnouncementModal />}
      {request?.view === 'create' && (
        <CreateGuildModal key={request.game} isOpen={open} onClose={close} initialGame={request.game} />
      )}
      {request?.view === 'discord' && (
        <JoinGuildModal
          open={open}
          initialView="discord"
          onClose={close}
          onError={(message) => showNotification('error', message)}
        />
      )}
    </>
  )
}
