'use client'

import { useState } from 'react'
import { Modal, ModalHeader, ModalTitle, ModalDescription, ModalBody, ModalFooter } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { useNotification } from '@/app/contexts/NotificationContext'

interface ImportResults {
  /** already_recorded: awards already on their raid night, counted in
   * processed (GH #295). Absent from older responses. */
  awards: { processed: number; errors: number; already_recorded?: number }
  attendance: { processed: number; errors: number }
}

interface AddonImportDialogProps {
  open: boolean
  onClose: () => void
  guildId?: string
  onImportComplete?: () => void
}

export function AddonImportDialog({ open, onClose, onImportComplete }: AddonImportDialogProps) {
  const [importString, setImportString] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [results, setResults] = useState<ImportResults | null>(null)
  const { showNotification } = useNotification()

  const processImport = async (text: string) => {
    if (isLoading) return
    if (!text.trim()) {
      showNotification('warning', 'Paste the text from the addon first')
      return
    }

    setIsLoading(true)
    try {
      const res = await fetch('/api/addon/import-string', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ importString: text.trim() }),
      })
      const data = await res.json()

      if (!res.ok) {
        showNotification('error', data.error || 'Couldn\'t add the raid results')
        return
      }

      setResults(data.data)

      if (data.data.awards.errors + data.data.attendance.errors === 0) {
        showNotification('success', 'Raid results added')
      } else {
        showNotification('warning', 'Some raid results could not be added')
      }

      if (onImportComplete) onImportComplete()
    } catch {
      showNotification('error', 'Couldn\'t add the raid results')
    } finally {
      setIsLoading(false)
    }
  }

  // Pasting the addon's text is enough. Anything else waits for the button.
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text').trim()
    if (importString.trim() || !text.startsWith('LLP1E:')) return
    e.preventDefault()
    setImportString(text)
    void processImport(text)
  }

  const failed = results ? results.awards.errors + results.attendance.errors : 0
  const alreadyRecorded = results?.awards.already_recorded ?? 0

  const handleClose = () => {
    setImportString('')
    setResults(null)
    onClose()
  }

  return (
    <Modal open={open} onClose={handleClose} size="lg">
      <ModalHeader emblem="mailbox" onClose={handleClose}>
        <ModalTitle>Add raid results</ModalTitle>
        <ModalDescription>
          Adds the loot and attendance the addon recorded. Pasting the same text twice does not add anything twice.
        </ModalDescription>
      </ModalHeader>
      <ModalBody>
        {!results ? (
          <div className="space-y-4">
            <textarea
              className="w-full h-40 p-3 bg-background-subtle border border-border rounded-md text-xs font-mono text-foreground resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Text from the addon"
              placeholder="Paste the text from the addon here"
              autoFocus
              disabled={isLoading}
              value={importString}
              onChange={(e) => setImportString(e.target.value)}
              onPaste={handlePaste}
            />
            <p className="text-xs text-muted-foreground">
              In WoW, type <code className="px-1 py-0.5 bg-background-subtle rounded text-accent">/llp</code>, click Send to website and press Ctrl+C.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-background-subtle rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground-secondary">Loot awards</span>
                <span className="text-sm">
                  <span className="text-success">{results.awards.processed - alreadyRecorded} added</span>
                  {alreadyRecorded > 0 && (
                    <span className="text-muted-foreground">, {alreadyRecorded} already recorded</span>
                  )}
                  {results.awards.errors > 0 && (
                    <span className="text-destructive ml-2">{results.awards.errors} failed</span>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground-secondary">Attendance records</span>
                <span className="text-sm">
                  <span className="text-success">{results.attendance.processed} added</span>
                  {results.attendance.errors > 0 && (
                    <span className="text-destructive ml-2">{results.attendance.errors} failed</span>
                  )}
                </span>
              </div>
            </div>
            {failed > 0 && (
              <p className="text-sm text-foreground-secondary">
                Click Try again for the ones that failed. If they fail again, add them by hand in Raid Tracking.
              </p>
            )}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        {!results ? (
          <>
            <Button variant="outline" onClick={handleClose}>Cancel</Button>
            <Button variant="primary" onClick={() => processImport(importString)} loading={isLoading} loadingText="Adding results…">
              Add results
            </Button>
          </>
        ) : (
          <>
            {failed > 0 && (
              <Button variant="outline" onClick={() => processImport(importString)} loading={isLoading}>Try again</Button>
            )}
            <Button variant="primary" onClick={handleClose}>Done</Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
