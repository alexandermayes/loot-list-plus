import { redirect } from 'next/navigation'

// Loot Submissions replaced this page; old bookmarks land on the working one.
export default function Page() {
  redirect('/loot-submissions')
}
