import { Suspense } from 'react'
import GuildSettingsContent from './components/GuildSettingsContent'
import { GuildSettingsPageSkeleton } from '@/components/ui/skeletons'

export default function GuildSettingsPage() {
  return (
    <Suspense fallback={<GuildSettingsPageSkeleton />}>
      <GuildSettingsContent />
    </Suspense>
  )
}
