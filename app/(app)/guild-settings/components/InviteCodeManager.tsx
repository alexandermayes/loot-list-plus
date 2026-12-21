'use client'

import { createClient } from '@/utils/supabase/client'
import { useState, useEffect } from 'react'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Button } from '@/components/ui/button'
import { Heading } from '@/components/ui/typography'
import { useConfirm } from '@/components/ui/confirm-modal'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal, ModalHeader, ModalTitle, ModalDescription, ModalBody, ModalFooter } from '@/components/ui/modal'
import { LoadingRegion, Skeleton, SkeletonText } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusBadge } from '@/components/ui/status-badge'
import { HugeiconsIcon } from '@hugeicons/react'
import { Copy01Icon, Cancel01Icon, Add01Icon } from '@hugeicons/core-free-icons'
import { trackClientEvent } from '@/utils/analytics/client'
import { Card } from '@/components/ui/card'

interface InviteCode {
  id: string
  code: string
  share_url: string
  expires_at: string | null
  max_uses: number | null
  current_uses: number
  is_active: boolean
  created_at: string
}

export default function InviteCodeManager() {
  const [inviteCodes, setInviteCodes] = useState<InviteCode[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [showGenerateForm, setShowGenerateForm] = useState(false)

  // Form state
  const [expiresAt, setExpiresAt] = useState('')
  const [maxUses, setMaxUses] = useState('')

  const supabase = createClient()
  const { activeGuild } = useGuildContext()
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()

  useEffect(() => {
    if (activeGuild) {
      loadInviteCodes()
    }
  }, [activeGuild])

  const loadInviteCodes = async () => {
    if (!activeGuild) return

    setLoading(true)
    try {
      const response = await fetch(`/api/guild-invites?guild_id=${activeGuild.id}`)
      const data = await response.json()

      if (response.ok) {
        setInviteCodes(data.invite_codes || [])
      }
    } catch (error) {
      console.error('Error loading invite codes:', error)
      showNotification('error', 'Couldn\'t load invite codes. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateCode = async () => {
    if (!activeGuild) return

    setGenerating(true)

    try {
      const response = await fetch('/api/guild-invites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          expires_at: expiresAt || null,
          max_uses: maxUses ? parseInt(maxUses) : null
        })
      })

      const data = await response.json()

      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t generate invite code. Try again.')
        return
      }

      showNotification('success', 'Invite code created')
      trackClientEvent('invite_code_created')
      setShowGenerateForm(false)
      setExpiresAt('')
      setMaxUses('')
      await loadInviteCodes()
    } catch (error: unknown) {
      showNotification('error', error instanceof Error ? error.message : 'Couldn\'t generate invite code. Try again.')
    } finally {
      setGenerating(false)
    }
  }

  const handleRemoveCode = (codeId: string, code: string) => {
    confirm({
      title: 'Remove invite code',
      description: `Remove invite code ${code}? Anyone with this link will no longer be able to join.`,
      confirmLabel: 'Remove',
      variant: 'danger',
      onConfirm: async () => {
        try {
          const response = await fetch(`/api/guild-invites?id=${codeId}&guild_id=${activeGuild!.id}`, {
            method: 'DELETE'
          })

          if (!response.ok) {
            const data = await response.json()
            throw new Error(data.error || 'Couldn\'t remove code')
          }

          showNotification('success', 'Invite code removed')
          await loadInviteCodes()
        } catch (error: unknown) {
          showNotification('error', error instanceof Error ? error.message : 'Couldn\'t remove code. Try again.')
        }
      }
    })
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    trackClientEvent('invite_code_copied')
    showNotification('success', 'Copied to clipboard', 2000)
  }

  return (
    <Card className="overflow-hidden">
      <div className="p-6 border-b border-border">
        <div className="flex items-center justify-between">
          <div>
            <Heading level={2}>Invite Codes</Heading>
            <p className="text-muted-foreground text-13 mt-1">Create and remove invite codes for your guild</p>
          </div>
          <Button size="sm" onClick={() => setShowGenerateForm(!showGenerateForm)}>
            <HugeiconsIcon icon={Add01Icon} size={16} />
            Generate Code
          </Button>
        </div>
      </div>
      <div className="p-6 space-y-4">
        {/* Generate Modal */}
        <Modal open={showGenerateForm} onClose={() => setShowGenerateForm(false)} size="sm">
          <ModalHeader emblem="key-ring" onClose={() => setShowGenerateForm(false)}>
            <ModalTitle>Generate invite code</ModalTitle>
            <ModalDescription>Create a shareable link for new members to join your guild</ModalDescription>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="expiresAt">Expires at (optional)</Label>
              <Input
                id="expiresAt"
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxUses">Max uses (optional)</Label>
              <Input
                id="maxUses"
                type="number"
                min={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="Unlimited if empty"
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="outline" onClick={() => setShowGenerateForm(false)} disabled={generating}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleGenerateCode} loading={generating}>
              Generate code
            </Button>
          </ModalFooter>
        </Modal>

        {/* Invite Codes List */}
        {loading ? (
          <InviteCodeRowSkeleton />
        ) : inviteCodes.filter(c => c.is_active).length === 0 ? (
          <EmptyState
            art="raven"
            title="No invite codes"
            description="Generate a code and share it with your guildies."
            size="compact"
          />
        ) : (
          <div className="space-y-3">
            {inviteCodes.filter(c => c.is_active).map((code) => {
              const isExpired = code.expires_at && new Date(code.expires_at) < new Date()
              const isMaxedOut = code.max_uses && code.current_uses >= code.max_uses

              return (
                <div
                  key={code.id}
                  className={`p-4 bg-background-subtle rounded-lg border ${
                    isExpired || isMaxedOut
                      ? 'border-warning/50 opacity-60'
                      : 'border-border'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <code className="px-2 py-1 bg-background-elevated rounded font-mono text-foreground text-13">
                          {code.code}
                        </code>
                        {isExpired && (
                          <StatusBadge status="no_show" label="Expired" />
                        )}
                        {isMaxedOut && !isExpired && (
                          <StatusBadge status="benched" label="Max uses reached" />
                        )}
                      </div>

                      <div className="text-13 text-muted-foreground space-y-1">
                        <p>
                          Uses: {code.current_uses}
                          {code.max_uses ? ` / ${code.max_uses}` : ' (unlimited)'}
                        </p>
                        {code.expires_at && (
                          <p>Expires: {new Date(code.expires_at).toLocaleString()}</p>
                        )}
                        <p>Created: {new Date(code.created_at).toLocaleString()}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Input
                          aria-label="Invite link"
                          value={code.share_url}
                          readOnly
                          variant="rounded"
                          size="sm"
                          className="flex-1 font-mono"
                        />
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label="Copy invite link"
                          onClick={() => copyToClipboard(code.share_url)}
                        >
                          <HugeiconsIcon icon={Copy01Icon} size={16} />
                        </Button>
                      </div>
                    </div>

                    <Button
                      variant="destructive-outline"
                      size="icon"
                      aria-label="Remove invite link"
                      onClick={() => handleRemoveCode(code.id, code.code)}
                      className="ml-4"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={16} />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {ConfirmDialog}
    </Card>
  )
}

/**
 * One invite code row while the list loads: the code chip, the uses and
 * created lines, the link field with its copy button, and the remove button,
 * at the real row's padding and heights.
 */
function InviteCodeRowSkeleton() {
  return (
    <LoadingRegion label="Loading invite codes" className="space-y-3">
      <div className="p-4 bg-background-subtle rounded-lg border border-border">
        <div className="flex items-start justify-between">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-7 w-24 rounded" />
            <div className="space-y-1">
              <SkeletonText className="text-13 w-32" />
              <SkeletonText className="text-13 w-56" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 flex-1 rounded-xl" />
              <Skeleton className="h-10 w-10 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-10 w-10 rounded-full ml-4" />
        </div>
      </div>
    </LoadingRegion>
  )
}
