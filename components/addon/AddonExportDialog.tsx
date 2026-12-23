'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, ModalHeader, ModalTitle, ModalDescription, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/loading-spinner'

interface AddonExportDialogProps {
  open: boolean
  onClose: () => void
  guildId: string
}

type State =
  | { step: 'loading' }
  | { step: 'failed' }
  /** copied is false when the browser did not let us use the clipboard. */
  | { step: 'ready'; text: string; members: number; items: number; copied: boolean }

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Fetches the guild's loot lists for the addon and copies them, in one click. */
export function AddonExportDialog({ open, onClose, guildId }: AddonExportDialogProps) {
  const [state, setState] = useState<State>({ step: 'loading' })
  const textRef = useRef<HTMLTextAreaElement>(null)
  const requestRef = useRef(0)

  const load = useCallback(async () => {
    const request = ++requestRef.current
    setState({ step: 'loading' })
    try {
      const res = await fetch(`/api/addon/export-string?guild_id=${guildId}`)
      if (!res.ok) throw new Error(`export-string answered ${res.status}`)
      const { exportString, stats } = await res.json()
      // Closed or asked again meanwhile: leave the clipboard alone.
      if (request !== requestRef.current) return
      const copied = await copy(exportString)
      if (request !== requestRef.current) return
      setState({ step: 'ready', text: exportString, members: stats.members, items: stats.items, copied })
    } catch {
      if (request === requestRef.current) setState({ step: 'failed' })
    }
  }, [guildId])

  useEffect(() => {
    if (!open) return
    void load()
    const latest = requestRef
    return () => { latest.current++ }
  }, [open, load])

  const copyAgain = async () => {
    if (state.step !== 'ready') return
    const copied = await copy(state.text)
    setState({ ...state, copied })
    if (!copied) textRef.current?.select()
  }

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <ModalHeader emblem="clockwork-bird" onClose={onClose}>
        <ModalTitle>Copy loot lists</ModalTitle>
        <ModalDescription>
          {state.step === 'ready'
            ? `${state.members} raiders and ${state.items} items, with everybody's scores.`
            : 'Every approved list, with scores and settings.'}
        </ModalDescription>
      </ModalHeader>
      <ModalBody>
        <div aria-live="polite" className="space-y-4">
          {state.step === 'loading' && (
            <p className="flex items-center gap-2 text-sm text-foreground-secondary">
              <Spinner size="sm" />
              Getting your loot lists…
            </p>
          )}
          {state.step === 'failed' && (
            <p className="text-sm text-foreground-secondary">
              Couldn&apos;t get your loot lists. Check your connection and try again.
            </p>
          )}
          {state.step === 'ready' && (
            <>
              <p className="text-sm text-foreground">
                {state.copied
                  ? 'Copied. In WoW, type /llp, click Paste loot lists and press Ctrl+V.'
                  : 'Your browser blocked the copy. Click Copy, or select the text below and press Ctrl+C.'}
              </p>
              {!state.copied && (
                <textarea
                  ref={textRef}
                  aria-label="Loot lists for the addon"
                  className="w-full h-40 p-3 bg-background-subtle border border-border rounded-md text-xs font-mono text-foreground resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={state.text}
                  readOnly
                  onClick={(e) => e.currentTarget.select()}
                />
              )}
            </>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        {state.step === 'failed' && (
          <>
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={load}>Try again</Button>
          </>
        )}
        {state.step === 'ready' && (
          <>
            <Button variant="outline" onClick={state.copied ? copyAgain : onClose}>{state.copied ? 'Copy again' : 'Close'}</Button>
            <Button variant="primary" onClick={state.copied ? onClose : copyAgain}>{state.copied ? 'Done' : 'Copy'}</Button>
          </>
        )}
        {state.step === 'loading' && <Button variant="outline" onClick={onClose}>Cancel</Button>}
      </ModalFooter>
    </Modal>
  )
}
