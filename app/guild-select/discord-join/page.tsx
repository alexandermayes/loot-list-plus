import { redirect } from 'next/navigation'
import { DISCORD_JOIN_MODAL_PATH } from '@/lib/guild-modal-url'

/** Joining through Discord is a dialog in the dashboard. Kept for old links. */
export default function DiscordJoinRedirect() {
  redirect(DISCORD_JOIN_MODAL_PATH)
}
