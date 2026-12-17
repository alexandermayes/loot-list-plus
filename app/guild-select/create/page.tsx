import { redirect } from 'next/navigation'
import { isGameVersion } from '@/domain/expansion/game'
import { createGuildModalPath } from '@/lib/guild-modal-url'

/**
 * Creating a guild is a dialog in the dashboard, not a page. This address stays
 * because the WoW Forever announcement and sign-in links point at it. proxy.ts
 * sends signed-out visitors to sign in first and then back here.
 */
export default async function CreateGuildRedirect({
  searchParams,
}: {
  searchParams: Promise<{ game?: string | string[] }>
}) {
  const { game } = await searchParams
  redirect(createGuildModalPath(isGameVersion(game) ? game : undefined))
}
