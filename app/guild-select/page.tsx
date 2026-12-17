import { redirect } from 'next/navigation'

/** The overview shows the welcome screen to anyone without a guild. */
export default function GuildSelectRedirect() {
  redirect('/overview')
}
