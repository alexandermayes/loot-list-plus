'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { useNotification } from '@/app/contexts/NotificationContext'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useConfirm } from '@/components/ui/confirm-modal'
import { ErrorState } from '@/components/ui/error-state'
import { Label } from '@/components/ui/label'
import { Modal, ModalBody, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { LoadingRegion, SkeletonText } from '@/components/ui/skeleton'
import { addWeeks, VACATION_WEEKS_AHEAD, type VacationRules } from '@/domain/scoring/vacation'
import { classTextColor } from '@/lib/class-text-color'
import type { RaiderVacation, VacationBank } from '@/lib/attendance/vacation-bank'
import { parseDate } from '@/utils/date'

const CONNECTION_ERROR = 'Check your connection and try again.'
const ENDPOINT = '/api/attendance/vacations'

const weeks = (count: number) => `${count} week${count === 1 ? '' : 's'}`

const day = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** "Jan 5 to Jan 11", the whole reset week. */
function weekRange(weekStart: string): string {
  const last = parseDate(addWeeks(weekStart, 1))
  last.setDate(last.getDate() - 1)
  return `${day(parseDate(weekStart))} to ${day(last)}`
}

/** What a raider has, and how far they are toward the next one. */
function describeBank({ banked, streak }: RaiderVacation, { weeksRequired, maxBanked }: VacationRules): string {
  const has = banked > 0 ? `${weeks(banked)} banked` : ''
  if (banked >= maxBanked) return has
  const toward = `${streak} of ${weeks(weeksRequired)} toward ${banked > 0 ? 'the next' : 'one'}`
  return has ? `${has}, ${toward}` : toward
}

interface VacationWeeksCardProps {
  guildId: string
  /** The raider looking at the page, shown first. */
  characterId: string | null
  /** They can give weeks off and take them back. */
  canManage: boolean
  /** A week off was given or taken back, so attendance credit changed. */
  onChange: () => void
}

/** The vacation weeks each raider has banked and taken (GH #164). */
export function VacationWeeksCard({ guildId, characterId, canManage, onChange }: VacationWeeksCardProps) {
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()
  const [bank, setBank] = useState<VacationBank | 'failed' | null>(null)
  const [open, setOpen] = useState(false)
  const [givingTo, setGivingTo] = useState<RaiderVacation | null>(null)
  const listId = useId()

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${ENDPOINT}?guild_id=${guildId}`)
      if (!response.ok) throw new Error(`vacations answered ${response.status}`)
      setBank(await response.json())
    } catch (error) {
      console.error('Error loading vacation weeks:', error)
      setBank('failed')
    }
  }, [guildId])

  useEffect(() => {
    void load()
  }, [load])

  const changed = async () => {
    onChange()
    await load()
  }

  const askToTakeBack = (raider: RaiderVacation, taken: RaiderVacation['taken'][number]) => confirm({
    title: 'Take back vacation week',
    description: `Take back ${raider.name}'s vacation week of ${weekRange(taken.week_start)}? Any raid they missed that week counts as missed again, and the week goes back in their bank.`,
    confirmLabel: 'Take back week',
    variant: 'warning',
    onConfirm: async () => {
      try {
        const response = await fetch(ENDPOINT, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guild_id: guildId, id: taken.id }),
        })
        if (!response.ok) throw new Error(`vacations answered ${response.status}`)
      } catch {
        showNotification('error', `Couldn't take back ${raider.name}'s vacation week. ${CONNECTION_ERROR}`)
        return
      }
      showNotification('success', `${raider.name}'s vacation week taken back`)
      await changed()
    },
  })

  const ready = bank && bank !== 'failed' ? bank : null
  const own = ready?.raiders.find(raider => raider.character_id === characterId)
  const others = ready?.raiders.filter(raider => raider !== own) ?? []

  const row = (raider: RaiderVacation, rules: VacationRules) => (
    <li key={raider.character_id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <p className="text-13">
          <span className="font-medium break-words" style={{ color: classTextColor(raider.class_color) }}>{raider.name}</span>
          <span className="text-muted-foreground"> · {describeBank(raider, rules)}</span>
        </p>
        {raider.taken.length > 0 && (
          <ul aria-label={`${raider.name}'s vacation weeks`} className="space-y-1">
            {raider.taken.map(taken => (
              <li key={taken.id} className="flex flex-wrap items-center gap-x-2 text-13 text-muted-foreground">
                On vacation {weekRange(taken.week_start)}
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Take back ${raider.name}'s vacation week of ${weekRange(taken.week_start)}`}
                    onClick={() => askToTakeBack(raider, taken)}
                  >
                    Take back
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {canManage && raider.banked > 0 && (
        <Button variant="outline" size="sm" aria-label={`Use a vacation week for ${raider.name}`} onClick={() => setGivingTo(raider)}>
          Use a week
        </Button>
      )}
    </li>
  )

  return (
    <Card className="overflow-hidden">
      <div className="p-4">
        <h2 className="text-foreground font-semibold">Vacation weeks</h2>
        {ready && (
          <p className="text-muted-foreground text-12 mt-0.5">
            Make every raid for {ready.rules.weeksRequired === 1 ? 'a week' : `${ready.rules.weeksRequired} weeks in a row`} to bank a week off. Raids you miss that week count as made.
            {!canManage && ' Ask an officer when you want to use one.'}
          </p>
        )}
        {bank === null && (
          <LoadingRegion label="Loading vacation weeks" className="mt-0.5">
            <SkeletonText className="text-12 w-full max-w-md" />
          </LoadingRegion>
        )}
      </div>

      {bank === 'failed' && (
        <ErrorState message={`Couldn't load vacation weeks. ${CONNECTION_ERROR}`} onRetry={load} size="compact" />
      )}

      {ready && own && <ul className="border-t border-border">{row(own, ready.rules)}</ul>}

      {ready && others.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen(value => !value)}
            aria-expanded={open}
            aria-controls={listId}
            className="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-3 border-t border-border text-left text-14 font-medium text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {own ? 'Everyone else' : 'All raiders'}
            <HugeiconsIcon icon={ArrowDown01Icon} size={16} className={`shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
          <ul id={listId} hidden={!open} className="divide-y divide-border border-t border-border">
            {others.map(raider => row(raider, ready.rules))}
          </ul>
        </>
      )}

      {ready && givingTo && (
        <UseWeekModal
          guildId={guildId}
          raider={givingTo}
          thisWeek={ready.this_week}
          onUsed={changed}
          onClose={() => setGivingTo(null)}
        />
      )}
      {ConfirmDialog}
    </Card>
  )
}

/** Picks the week a raider uses a banked one for. */
function UseWeekModal({ guildId, raider, thisWeek, onUsed, onClose }: {
  guildId: string
  raider: RaiderVacation
  thisWeek: string
  onUsed: () => void
  onClose: () => void
}) {
  const { showNotification } = useNotification()
  const taken = new Set(raider.taken.map(use => use.week_start))
  const ahead = Array.from({ length: VACATION_WEEKS_AHEAD + 1 }, (_, count) => addWeeks(thisWeek, count)).filter(week => !taken.has(week))
  const [week, setWeek] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const weekId = useId()

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: guildId, character_id: raider.character_id, week_start: week }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        // Under 500 the route says what to change, in words meant for the officer.
        setError(response.status < 500 && data.error ? data.error : "Couldn't save the vacation week. Try again.")
        return
      }
      showNotification('success', `${raider.name} is on vacation ${weekRange(week)}`)
      onUsed()
      onClose()
    } catch {
      setError(`Couldn't save the vacation week. ${CONNECTION_ERROR}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} size="sm">
      <form onSubmit={e => { e.preventDefault(); void save() }}>
        <ModalHeader onClose={onClose}>
          <ModalTitle>Use a vacation week for {raider.name}</ModalTitle>
          <ModalDescription>
            Raids they miss that week count as made. They have {weeks(raider.banked)} banked.
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="space-y-2">
          <Label htmlFor={weekId}>Week</Label>
          <Select
            id={weekId}
            value={week}
            onChange={e => setWeek(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${weekId}-error` : undefined}
          >
            <option value="" disabled>Choose a week</option>
            {raider.missed.length > 0 && (
              <optgroup label="Weeks they missed a raid">
                {raider.missed.map(missed => <option key={missed} value={missed}>{weekRange(missed)}</option>)}
              </optgroup>
            )}
            <optgroup label="This week and later">
              {ahead.map(next => <option key={next} value={next}>{weekRange(next)}{next === thisWeek ? ' (this week)' : ''}</option>)}
            </optgroup>
          </Select>
          {error && <p id={`${weekId}-error`} role="alert" className="text-13 text-destructive">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!week}>Use week</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
