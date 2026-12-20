import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { NeedPicker } from '@/app/(app)/loot-list/components/NeedPicker'
import { NEED_PICK_RANKS } from '@/domain/loot/need-picks'
import { findNeedDefinition } from '@/domain/loot/needs'

// LL-04: picks stay off the server until they are sent, so leaving the page used
// to throw them away. Every test here leaves by unmounting, which is what a page,
// guild, character or phase change and a reload all come down to.
const hoisted = vi.hoisted(() => ({
  lootList: { current: {} as Record<string, unknown> },
  guild: { current: {} as Record<string, unknown> },
}))

vi.mock('@/app/contexts/LootListContext', () => ({ useLootList: () => hoisted.lootList.current }))
vi.mock('@/app/contexts/GuildContext', () => ({ useGuildContext: () => hoisted.guild.current }))

const SLOTS: Record<string, number> = { 'tier-a': 1, 'tier-b': 2 }
const FIRST = 'head.cloth.spell-damage'
const SECOND = 'legs.cloth.spell-damage'
const SENT = [FIRST, SECOND, 'chest.cloth.spell-damage', 'main-hand-weapon.spell-damage', 'ring.spell-damage']
const OTHER = [SENT[2], FIRST, SECOND, SENT[3], SENT[4]]

const nameOf = (key: string) => findNeedDefinition(key)!.name

function rankingsOf(keys: readonly string[]) {
  const rankings: Record<string, string> = {}
  keys.forEach((key, position) => {
    for (const [tier, slot] of Object.entries(SLOTS)) {
      rankings[`${NEED_PICK_RANKS[position]}-${slot}`] = `row:${tier}:${key}`
    }
  })
  return rankings
}

function setList(status: string | null, keys: readonly string[] = SENT, extra: Record<string, unknown> = {}) {
  hoisted.lootList.current = {
    lootItems: Object.keys(SLOTS).flatMap((tier) =>
      SENT.map((key) => ({ id: `row:${tier}:${key}`, name: key, kind: 'need', need_key: key, raid_tier_id: tier })),
    ),
    submission: status ? { id: 'sub-1', status, submitted_at: '2026-12-01T00:00:00Z' } : null,
    rankings: rankingsOf(keys),
    phaseTiers: Object.keys(SLOTS).map((id) => ({ id, name: id, is_guild_active: true, list_mode: 'discovery' })),
    needTierSlots: SLOTS,
    lockedPositions: {},
    selectedPhase: 1,
    isLoading: false,
    isContentLoading: false,
    isSaving: false,
    saveSubmission: vi.fn().mockResolvedValue({ ok: true }),
    refreshData: vi.fn(),
    ...extra,
  }
}

function setGuild(guildId = 'guild-1', characterId = 'char-1') {
  hoisted.guild.current = {
    activeCharacter: {
      id: characterId,
      name: 'Testchar',
      spec_id: 'spec-mage',
      class: { id: 'class-mage', name: 'Mage', color_hex: '#3fc7eb' },
      spec: { id: 'spec-mage', name: 'Mage' },
    },
    activeGuild: { id: guildId },
    currentExpansion: { expansion_id: 'exp-1' },
  }
}

const rows = () => within(screen.getByRole('list')).getAllByRole('listitem').map((row) => row.textContent ?? '')
const statusRegion = () => screen.getAllByRole('status').find((node) => node.hasAttribute('data-need-status'))!
const moveSecondUp = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: `Move ${nameOf(SECOND)} up to number 1` }))

/** Moves the second need to the top and leaves the page without sending it. */
async function editAndLeave() {
  const user = userEvent.setup()
  const page = render(<NeedPicker />)
  await moveSecondUp(user)
  expect(rows()[0]).toContain(nameOf(SECOND))
  page.unmount()
  return user
}

beforeEach(() => {
  window.localStorage.clear()
  setGuild()
  setList('pending')
})
afterEach(() => vi.restoreAllMocks())

describe('NeedPicker unsent picks (LL-04)', () => {
  it('brings them back after leaving, and still says they are not with the officers', async () => {
    const user = await editAndLeave()
    render(<NeedPicker />)

    expect(rows()[0]).toContain(nameOf(SECOND))
    expect(statusRegion()).toHaveTextContent('Draft')
    expect(statusRegion()).toHaveTextContent('You changed your 5. Save to send it to officers.')

    await user.click(screen.getByRole('button', { name: 'Save my 5' }))
    const { saveSubmission } = hoisted.lootList.current as { saveSubmission: ReturnType<typeof vi.fn> }
    expect(saveSubmission.mock.calls[0][1].rankings['50-1']).toBe(`row:tier-a:${SECOND}`)
  })

  it('brings them back on a list that was never sent', async () => {
    setList(null, [])
    const user = userEvent.setup()
    const page = render(<NeedPicker />)
    const before = rows()
    await user.click(screen.getAllByRole('button', { name: /^Move .* up to number 1$/ })[0])
    const after = rows()
    expect(after).not.toEqual(before)
    page.unmount()

    render(<NeedPicker />)
    expect(rows()).toEqual(after)
    expect(statusRegion()).toHaveTextContent('Not sent yet. Save your 5 to send it to officers.')
  })

  it.each([
    ['another guild', () => setGuild('guild-2')],
    ['another character', () => setGuild('guild-1', 'char-2')],
    ['another phase', () => setList('pending', SENT, { selectedPhase: 2 })],
  ])('keeps them off %s', async (_where, go) => {
    await editAndLeave()
    go()
    render(<NeedPicker />)

    expect(rows()[0]).toContain(nameOf(FIRST))
  })

  it('never covers a newer saved list with older picks', async () => {
    await editAndLeave()
    setList('pending', OTHER)
    render(<NeedPicker />)

    expect(rows()[0]).toContain(nameOf(OTHER[0]))
    expect(statusRegion()).toHaveTextContent('Waiting for an officer to review your 5.')
  })

  it('waits for the saved list before deciding, so a slow load does not drop them', async () => {
    await editAndLeave()
    setList('pending', [])
    const page = render(<NeedPicker />)
    expect(rows()[0]).not.toContain(nameOf(SECOND))

    setList('pending')
    page.rerender(<NeedPicker />)
    expect(rows()[0]).toContain(nameOf(SECOND))
  })

  it('leaves a row alone that was awarded in the meantime', async () => {
    await editAndLeave()
    setList('pending', SENT, { lockedPositions: { '50-1': { locked_at: '2026-12-10T00:00:00Z' } } })
    render(<NeedPicker />)

    expect(rows()[0]).toContain(nameOf(FIRST))
  })

  it('forgets them once they are sent', async () => {
    const user = userEvent.setup()
    const page = render(<NeedPicker />)
    await moveSecondUp(user)
    await user.click(screen.getByRole('button', { name: 'Save my 5' }))
    await waitFor(() => expect(statusRegion()).toHaveTextContent('Saved. Officers will review your 5.'))
    expect(window.localStorage).toHaveLength(0)
    page.unmount()

    // The list that was sent comes back as sent, with nothing left over.
    setList('pending', [SECOND, FIRST, SENT[2], SENT[3], SENT[4]])
    render(<NeedPicker />)
    expect(rows()[0]).toContain(nameOf(SECOND))
    expect(statusRegion()).toHaveTextContent('Waiting for an officer to review your 5.')
    expect(screen.queryByRole('button', { name: 'Undo my changes' })).toBeNull()
  })

  it('keeps a change made while the save was still running', async () => {
    let finishSave = () => {}
    const saveSubmission = vi.fn(
      () => new Promise((resolve) => { finishSave = () => resolve({ ok: true }) }),
    )
    setList('pending', SENT, { saveSubmission })
    const user = userEvent.setup()
    const page = render(<NeedPicker />)
    await moveSecondUp(user)
    await user.click(screen.getByRole('button', { name: 'Save my 5' }))

    // Sent: second, first, third. Changed during the save: second, third, first.
    await user.click(screen.getByRole('button', { name: `Move ${nameOf(SENT[2])} up to number 2` }))
    const sentList = [SECOND, FIRST, SENT[2], SENT[3], SENT[4]]
    setList('pending', sentList)
    await act(async () => finishSave())
    page.rerender(<NeedPicker />)

    expect(rows()[1]).toContain(nameOf(SENT[2]))
    expect(statusRegion()).toHaveTextContent('You changed your 5. Save to send it to officers.')
    expect(statusRegion()).not.toHaveTextContent('Saved.')
    page.unmount()

    render(<NeedPicker />)
    expect(rows()[0]).toContain(nameOf(SECOND))
    expect(rows()[1]).toContain(nameOf(SENT[2]))
  })

  it('keeps them when the save fails', async () => {
    setList('pending', SENT, { saveSubmission: vi.fn().mockResolvedValue({ ok: false, message: 'offline' }) })
    const user = userEvent.setup()
    const page = render(<NeedPicker />)
    await moveSecondUp(user)
    await user.click(screen.getByRole('button', { name: 'Save my 5' }))
    await screen.findByText("Couldn't save your 5. Try again.")
    page.unmount()

    render(<NeedPicker />)
    expect(rows()[0]).toContain(nameOf(SECOND))
  })

  it('shows them as a draft over a list officers approved in the meantime, never as approved', async () => {
    await editAndLeave()
    setList('approved')
    render(<NeedPicker />)

    expect(rows()[0]).toContain(nameOf(SECOND))
    expect(statusRegion()).toHaveTextContent('Draft')
    expect(statusRegion()).not.toHaveTextContent('Approved')
    expect(screen.getByRole('button', { name: 'Save my 5' })).toBeEnabled()
  })
})

describe('NeedPicker Undo my changes (LL-04)', () => {
  it('goes back to the list officers have, for good, after asking', async () => {
    const user = await editAndLeave()
    setList('approved')
    const page = render(<NeedPicker />)

    await user.click(screen.getByRole('button', { name: 'Undo my changes' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Undo your changes?')
    expect(dialog).toHaveTextContent('Your 5 goes back to the last one you sent.')
    await user.click(within(dialog).getByRole('button', { name: 'Undo my changes' }))

    await waitFor(() => expect(rows()[0]).toContain(nameOf(FIRST)))
    expect(statusRegion()).toHaveTextContent('Officers approved your 5.')
    expect(screen.getByRole('button', { name: 'Change my 5' })).toBeInTheDocument()
    await waitFor(() => expect(statusRegion()).toHaveFocus())
    page.unmount()

    render(<NeedPicker />)
    expect(rows()[0]).toContain(nameOf(FIRST))
  })

  it('changes nothing on Keep them', async () => {
    const user = userEvent.setup()
    render(<NeedPicker />)
    await moveSecondUp(user)

    await user.click(screen.getByRole('button', { name: 'Undo my changes' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep them' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(rows()[0]).toContain(nameOf(SECOND))
  })

  it('is only there when there is something to go back to', async () => {
    const user = userEvent.setup()
    const page = render(<NeedPicker />)
    expect(screen.queryByRole('button', { name: 'Undo my changes' })).toBeNull()
    page.unmount()

    setList(null, [])
    render(<NeedPicker />)
    await user.click(screen.getAllByRole('button', { name: /^Move .* up to number 1$/ })[0])
    expect(screen.queryByRole('button', { name: 'Undo my changes' })).toBeNull()
  })
})

describe('NeedPicker when the browser will not store the picks (LL-04)', () => {
  const leavingIsAsked = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('asks before the page closes, and only then', async () => {
    const user = userEvent.setup()
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<NeedPicker />)
    expect(leavingIsAsked()).toBe(false)

    await moveSecondUp(user)
    expect(leavingIsAsked()).toBe(true)

    // Back to the saved order: nothing left to lose.
    await user.click(screen.getByRole('button', { name: `Move ${nameOf(FIRST)} up to number 1` }))
    expect(leavingIsAsked()).toBe(false)

    blocked.mockRestore()
    await moveSecondUp(user)
    expect(leavingIsAsked()).toBe(false)
  })
})
