'use client'

import { useState } from 'react'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Heading, Text } from '@/components/ui/typography'
import { AddonPageSkeleton } from '@/components/ui/skeletons'
import { AddonExportDialog } from '@/components/addon/AddonExportDialog'
import { AddonImportDialog } from '@/components/addon/AddonImportDialog'
import { HugeiconsIcon } from '@hugeicons/react'
import { Copy01Icon, Upload04Icon, InformationCircleIcon } from '@hugeicons/core-free-icons'

function Command({ children }: { children: string }) {
  return <code className="px-1 py-0.5 bg-background-subtle rounded text-accent">{children}</code>
}

export default function AddonPage() {
  const { activeGuild, loading } = useGuildContext()
  const [showExport, setShowExport] = useState(false)
  const [showImport, setShowImport] = useState(false)

  // Same skeleton as this route's loading.tsx; "No active guild" only once the guild has loaded
  if (loading) return <AddonPageSkeleton />

  if (!activeGuild) {
    return (
      <div className="p-8">
        <Text color="muted">No active guild selected.</Text>
      </div>
    )
  }

  return (
    <div className="p-8 space-y-6">
      <div>
        <Heading level={1} emblem="clockwork">WoW Addon</Heading>
        <Text color="secondary" className="mt-1">
          The addon shows who should get each drop and records loot and attendance while you raid.
        </Text>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex gap-3">
            <HugeiconsIcon icon={InformationCircleIcon} size={20} className="text-accent mt-0.5 shrink-0" />
            <Text size="sm">
              Copy the LootList+ addon folder into your WoW AddOns folder. Ask us on Discord for the latest version.
            </Text>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Before the raid</CardTitle>
            <CardDescription>Put your guild&apos;s current loot lists in the addon.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <ol className="text-sm text-foreground-secondary space-y-1 list-decimal list-inside">
                <li>Click Copy loot lists.</li>
                <li>In WoW, type <Command>/llp</Command> and click Paste loot lists.</li>
                <li>Press Ctrl+V.</li>
              </ol>
              <Button variant="primary" onClick={() => setShowExport(true)} className="w-full">
                <HugeiconsIcon icon={Copy01Icon} size={16} className="mr-2" />
                Copy loot lists
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>After the raid</CardTitle>
            <CardDescription>Add the loot and attendance the addon recorded.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <ol className="text-sm text-foreground-secondary space-y-1 list-decimal list-inside">
                <li>In WoW, type <Command>/llp</Command> and click Send to website.</li>
                <li>Press Ctrl+C.</li>
                <li>Click Add raid results and press Ctrl+V.</li>
              </ol>
              <Button variant="outline" onClick={() => setShowImport(true)} className="w-full">
                <HugeiconsIcon icon={Upload04Icon} size={16} className="mr-2" />
                Add raid results
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Text size="sm" color="secondary">
        To try the addon without a raid, type <Command>/llp test</Command>. It shows practice loot from your own lists and records nothing.
      </Text>

      {/* Dialogs */}
      <AddonExportDialog
        open={showExport}
        onClose={() => setShowExport(false)}
        guildId={activeGuild.id}
      />
      <AddonImportDialog
        open={showImport}
        onClose={() => setShowImport(false)}
        guildId={activeGuild.id}
      />
    </div>
  )
}
