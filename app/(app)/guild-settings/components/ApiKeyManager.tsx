'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, Cancel01Icon, Copy01Icon, Key01Icon } from '@hugeicons/core-free-icons'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import UpgradeModal from '@/app/components/UpgradeModal'
import { isPro } from '@/domain/guild/feature-flags'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useConfirm } from '@/components/ui/confirm-modal'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal, ModalBody, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal'
import { LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeleton'
import { Heading } from '@/components/ui/typography'

interface ApiKey {
  id: string
  name: string
  key_hint: string
  created_at: string
  last_used_at: string | null
}

/** Whose keys these are, so a slow answer never shows one guild's keys under another. */
type Keys = { guildId: string; status: 'ready'; list: ApiKey[] } | { guildId: string; status: 'failed' }

const CONNECTION_ERROR = 'Check your connection and try again.'

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

/**
 * The keys for the guild's read-only loot history API (GH #271), for officers
 * who can manage settings. A key is shown once, when it is made.
 */
export default function ApiKeyManager() {
  const { activeGuild, hasPermission } = useGuildContext()
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()
  const [keys, setKeys] = useState<Keys | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [upgradeOpen, setUpgradeOpen] = useState(false)

  const guildId = activeGuild?.id
  const canManage = hasPermission('manage_settings')
  const premium = isPro(activeGuild)
  const latestGuild = useRef(guildId)

  const load = useCallback(async () => {
    if (!guildId) return
    let next: Keys
    try {
      const response = await fetch(`/api/guild-api-keys?guild_id=${guildId}`)
      if (!response.ok) throw new Error(`guild-api-keys answered ${response.status}`)
      next = { guildId, status: 'ready', list: (await response.json()).keys }
    } catch (error) {
      console.error('Error loading API keys:', error)
      next = { guildId, status: 'failed' }
    }
    if (latestGuild.current === guildId) setKeys(next)
  }, [guildId])

  useEffect(() => {
    latestGuild.current = guildId
    if (canManage) void load()
  }, [guildId, canManage, load])

  if (!guildId || !canManage) return null

  const current = keys?.guildId === guildId ? keys : null
  const list = current?.status === 'ready' ? current.list : []

  const askToDelete = (key: ApiKey) => confirm({
    title: 'Delete API key',
    description: `Delete ${key.name}? Anything that uses this key stops getting your loot history right away. You can't undo this.`,
    confirmLabel: 'Delete key',
    variant: 'danger',
    onConfirm: async () => {
      try {
        const response = await fetch(`/api/guild-api-keys?guild_id=${guildId}&id=${key.id}`, { method: 'DELETE' })
        if (!response.ok) throw new Error(`guild-api-keys answered ${response.status}`)
        showNotification('success', `${key.name} deleted`)
        await load()
      } catch {
        showNotification('error', `Couldn't delete ${key.name}. ${CONNECTION_ERROR}`)
      }
    },
  })

  return (
    <Card className="overflow-hidden">
      <div className="p-6 border-b border-border">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-56">
            <Heading level={2}>API keys</Heading>
            <p className="text-muted-foreground text-13 mt-1">
              Show your loot history on your own website, spreadsheet or bot.{' '}
              <Link href="/help/loot-history-api" className="text-foreground underline underline-offset-2">
                How to use the API
              </Link>
            </p>
          </div>
          {premium && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <HugeiconsIcon icon={Add01Icon} size={16} />
              Create key
            </Button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-4">
        {!premium && (
          <div className="space-y-4">
            <p className="text-13 text-muted-foreground">
              {list.length > 0
                ? 'The API needs LootList+ Premium, so these keys are off. They work again when your guild has Premium.'
                : 'The API is part of LootList+ Premium.'}
            </p>
            <Button variant="outline" onClick={() => setUpgradeOpen(true)}>See what&apos;s in Premium</Button>
            <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} source="guild_api" />
          </div>
        )}

        {current === null && premium && <KeyRowSkeleton />}

        {current?.status === 'failed' && (
          <ErrorState message={`Couldn't load your API keys. ${CONNECTION_ERROR}`} onRetry={load} size="compact" />
        )}

        {current?.status === 'ready' && list.length === 0 && premium && (
          <EmptyState
            icon={Key01Icon}
            title="No API keys"
            description="Create one for each website, spreadsheet or bot that reads your loot history."
            size="compact"
          />
        )}

        {list.length > 0 && (
          <ul className="space-y-3">
            {list.map(key => (
              <li
                key={key.id}
                className="flex items-start justify-between gap-4 p-4 bg-background-subtle rounded-lg border border-border"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium text-foreground break-words">{key.name}</p>
                  <p className="text-13 text-muted-foreground">
                    Ends in <code className="font-mono text-foreground">{key.key_hint}</code>
                  </p>
                  <p className="text-13 text-muted-foreground">
                    Created {day(key.created_at)}. {key.last_used_at ? `Last used ${day(key.last_used_at)}.` : 'Not used yet.'}
                  </p>
                </div>
                <Button
                  variant="destructive-outline"
                  size="icon"
                  aria-label={`Delete ${key.name}`}
                  className="shrink-0"
                  onClick={() => askToDelete(key)}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {createOpen && (
        <CreateKeyModal guildId={guildId} onCreated={load} onClose={() => setCreateOpen(false)} />
      )}
      {ConfirmDialog}
    </Card>
  )
}

/** Names the key, then shows it the one time it can be shown. */
function CreateKeyModal({ guildId, onCreated, onClose }: { guildId: string; onCreated: () => void; onClose: () => void }) {
  const { showNotification } = useNotification()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [createdKey, setCreatedKey] = useState<string | null>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const keyField = useRef<HTMLInputElement>(null)

  const create = async () => {
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/guild-api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: guildId, name }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        // Under 500 the route says what to change, in words meant for the officer.
        setError(response.status < 500 && data.error ? data.error : "Couldn't create the key. Try again.")
        return
      }
      setCreatedKey(data.key)
      onCreated()
    } catch {
      setError(`Couldn't create the key. ${CONNECTION_ERROR}`)
    } finally {
      setSaving(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(createdKey ?? '')
      showNotification('success', 'Key copied', 2000)
    } catch {
      keyField.current?.select()
      showNotification('error', 'Your browser blocked the copy. The key is selected, so you can copy it yourself.')
    }
  }

  if (createdKey) {
    return (
      <Modal open onClose={onClose} size="sm" initialFocusRef={keyField}>
        <ModalHeader onClose={onClose}>
          <ModalTitle>Copy your key</ModalTitle>
          <ModalDescription>This is the only time you&apos;ll see it. If you lose it, delete it and create another.</ModalDescription>
        </ModalHeader>
        <ModalBody className="space-y-2">
          <Label htmlFor="newApiKey">API key</Label>
          <div className="flex items-center gap-2">
            <Input
              id="newApiKey"
              ref={keyField}
              value={createdKey}
              readOnly
              onFocus={e => e.target.select()}
              className="min-w-0 flex-1 font-mono"
            />
            <Button variant="outline" size="icon" aria-label="Copy key" onClick={copy}>
              <HugeiconsIcon icon={Copy01Icon} size={16} />
            </Button>
          </div>
          <p className="text-13 text-muted-foreground">
            Anyone with this key can read your guild&apos;s loot history. Keep it out of public code and pages.
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </ModalFooter>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} size="sm" initialFocusRef={nameField}>
      <form onSubmit={e => { e.preventDefault(); void create() }}>
        <ModalHeader onClose={onClose}>
          <ModalTitle>Create API key</ModalTitle>
          <ModalDescription>It can read your guild&apos;s loot history and can&apos;t change anything.</ModalDescription>
        </ModalHeader>
        <ModalBody className="space-y-2">
          <Label htmlFor="apiKeyName">Name</Label>
          <Input
            id="apiKeyName"
            ref={nameField}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Guild website"
            maxLength={60}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'apiKeyError' : undefined}
          />
          {error && <p id="apiKeyError" role="alert" className="text-13 text-destructive">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!name.trim()}>Create key</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** One key row while the list loads, at the real row's padding and heights. */
function KeyRowSkeleton() {
  return (
    <LoadingRegion label="Loading API keys">
      <div className="flex items-start justify-between gap-4 p-4 bg-background-subtle rounded-lg border border-border">
        <div className="space-y-1">
          <SkeletonText className="w-32" />
          <SkeletonText className="text-13 w-24" />
          <SkeletonText className="text-13 w-56" />
        </div>
        <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
      </div>
    </LoadingRegion>
  )
}
