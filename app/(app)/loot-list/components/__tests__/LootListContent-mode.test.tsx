import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import LootListContent from '@/app/(app)/loot-list/components/LootListContent'
import { DEFAULT_MAX_ALLOCATION_POINTS, DEFAULT_MAX_TOKENS, DEFAULT_MAX_CATEGORY } from '@/domain/loot/bracket-validation'

// The page switch keys on one context field. Everything the page imports for
// its own work is replaced, so this file proves the switch and nothing else.
const hoisted = vi.hoisted(() => ({
  lootList: { current: {} as Record<string, unknown> },
  linkBlocking: { current: false },
  game: { current: undefined as string | undefined },
  showNotification: vi.fn(),
}))

vi.mock('@/app/contexts/LootListContext', () => ({
  useLootList: () => hoisted.lootList.current,
  LIST_LOAD_ERROR: 'list did not load',
}))
vi.mock('@/app/contexts/GuildContext', () => ({
  useGuildContext: () => ({
    activeGuild: { id: 'guild-1', name: 'Test guild', game: hoisted.game.current },
    activeCharacter: { id: 'char-1', name: 'Testchar', class: { name: 'Mage', color_hex: '#3fc7eb' } },
    guildExpansions: [],
    viewingExpansionId: null,
    setViewingExpansion: vi.fn(),
  }),
}))
vi.mock('@/app/contexts/NotificationContext', () => ({
  useNotification: () => ({ showNotification: hoisted.showNotification }),
}))
vi.mock('@/app/components/ExpansionGuard', () => ({
  ExpansionGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/app/(app)/loot-list/components/NeedPicker', () => ({
  NeedPicker: () => (
    <div data-testid="need-picker">
      <input aria-label="unsaved pick" />
    </div>
  ),
}))
vi.mock('@/app/(app)/loot-list/components/RaidLootView', () => ({
  RaidLootView: ({ tierNames }: { tierNames: readonly string[] }) => (
    <div data-testid="raid-loot">{tierNames.join('|')}</div>
  ),
}))
// The link entry has its own tests; here it only reports whether it owns the page.
vi.mock('@/app/(app)/loot-list/components/SetYourFiveLinkEntry', () => ({
  SetYourFiveLinkEntry: ({ onBlockingChange }: { onBlockingChange?: (blocking: boolean) => void }) => {
    const blocking = hoisted.linkBlocking.current
    React.useEffect(() => {
      onBlockingChange?.(blocking)
    }, [blocking, onBlockingChange])
    return blocking ? <div data-testid="link-create-character" /> : null
  },
}))
vi.mock('@/utils/analytics/client', () => ({
  trackClientEvent: vi.fn(),
  usePagePerf: vi.fn(),
}))
vi.mock('@/app/components/BisImportModal', () => ({ BisImportModal: () => <div data-testid="bis-import" /> }))
vi.mock('@/app/components/BisPasteModal', () => ({
  BisPasteModal: ({ onApply }: { onApply: (rankings: Record<string, string>, count: number) => void }) => (
    <button onClick={() => onApply({ '50-1': 'item-1' }, 1)}>apply paste</button>
  ),
}))

function setLootList(needTierSlots: Record<string, number> | null) {
  hoisted.lootList.current = {
    lootItems: [],
    submission: null,
    rankings: {},
    raidTiers: [],
    phaseTiers: [],
    phases: [1],
    resolvedGroups: [{ canonicalPhase: 1, phases: [1] }],
    phaseSubmissionStatuses: {},
    selectedPhase: 1,
    phaseDeadline: null,
    enforceSlotRestrictions: true,
    bracketLimits: {
      maxAllocationPoints: DEFAULT_MAX_ALLOCATION_POINTS,
      maxTokens: DEFAULT_MAX_TOKENS,
      maxCategory: DEFAULT_MAX_CATEGORY,
    },
    equippedWowheadIds: new Set<number>(),
    isLoading: false,
    isContentLoading: false,
    isSaving: false,
    isImportingBis: false,
    hasNoRaidTiers: false,
    hasChanges: false,
    originalStatus: null,
    removedItems: [],
    lockedPositions: {},
    needTierSlots,
    setSelectedPhase: vi.fn(),
    handleItemSelect: vi.fn(),
    moveRanking: vi.fn(),
    clearAllRankings: vi.fn(),
    saveSubmission: vi.fn(),
    importBisItems: vi.fn(),
    previewBisList: vi.fn(),
    applyBisList: vi.fn(() => true),
    refreshGear: vi.fn(),
    removeApprovedItem: vi.fn(),
    restoreRemovedItem: vi.fn(),
  }
}

describe('LootListContent picker switch (D-12)', () => {
  beforeEach(() => {
    hoisted.linkBlocking.current = false
    hoisted.game.current = undefined
    window.matchMedia =
      window.matchMedia ??
      ((query: string) =>
        ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
  })

  it('renders the 50-rank editor and no picker when need_tier_slots is null', () => {
    setLootList(null)
    render(<LootListContent />)

    expect(screen.queryByTestId('need-picker')).toBeNull()
    expect(screen.getByText('Bracket 1 (50-48)')).toBeInTheDocument()
  })

  it('renders the picker instead of the editor when need_tier_slots is a map', () => {
    setLootList({ 'tier-a': 1, 'tier-b': 2, 'tier-c': 3 })
    render(<LootListContent />)

    expect(screen.getByTestId('need-picker')).toBeInTheDocument()
    expect(screen.queryByText('Bracket 1 (50-48)')).toBeNull()
  })

  it('shows only the link entry step, not the picker or editor, while the link blocks the page (D-24)', () => {
    hoisted.linkBlocking.current = true
    setLootList({ 'tier-a': 1 })
    render(<LootListContent />)

    expect(screen.getByTestId('link-create-character')).toBeInTheDocument()
    expect(screen.queryByTestId('need-picker')).toBeNull()
    expect(screen.queryByText('Bracket 1 (50-48)')).toBeNull()
  })

  it('switches to the raid loot and back without losing unsaved picks', async () => {
    const user = userEvent.setup()
    setLootList({ 'tier-1': 5 })
    hoisted.lootList.current.phaseTiers = [
      { id: 'tier-1', name: 'Barrow Deeps' },
      { id: 'tier-2', name: 'Hyjal Summit', is_guild_active: true },
      // Turned off by an officer, so its loot stays out.
      { id: 'tier-3', name: "Onyxia's Lair", is_guild_active: false },
    ]
    render(<LootListContent />)

    expect(screen.queryByTestId('raid-loot')).toBeNull()
    await user.type(screen.getByRole('textbox', { name: 'unsaved pick' }), 'trinket')

    await user.click(screen.getByRole('button', { name: 'Raid loot' }))
    expect(await screen.findByTestId('raid-loot')).toHaveTextContent(/^Barrow Deeps\|Hyjal Summit$/)
    expect(screen.getByTestId('need-picker')).not.toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Your 5' }))
    expect(screen.queryByTestId('raid-loot')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'unsaved pick' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'unsaved pick' })).toHaveValue('trinket')
  })

  it('offers no raid loot view beside the 50-rank editor', () => {
    setLootList(null)
    render(<LootListContent />)
    expect(screen.queryByRole('button', { name: 'Raid loot' })).toBeNull()
  })

  it.each([
    ['nothing before the first edit', null, false, 'draft', null],
    ['a waiting edit', null, true, 'draft', 'Not saved yet'],
    ['a newer edit than the last save', { state: 'saved', at: new Date(2026, 11, 16, 21, 41) }, true, 'draft', 'Not saved yet'],
    ['a save on its way', { state: 'saving' }, true, 'draft', 'Saving…'],
    ['a saved draft', { state: 'saved', at: new Date(2026, 11, 16, 21, 41) }, false, 'draft', /^Draft saved .*41/],
    ['nothing once the edit that failed is undone', { state: 'failed' }, false, 'draft', null],
    ['a saved edit to a sent-back list', { state: 'saved', at: new Date(2026, 11, 16, 21, 41) }, false, 'rejected', /^Saved .*41/],
  ])('says where the latest edit is: %s (LL-02)', (_label, draftSave, hasChanges, originalStatus, text) => {
    setLootList(null)
    Object.assign(hoisted.lootList.current, { draftSave, hasChanges, originalStatus })
    render(<LootListContent />)
    if (text) expect(screen.getByText(text)).toBeInTheDocument()
    else expect(screen.queryByText(/saved|saving/i)).toBeNull()
  })

  it('offers a retry when the last edit could not be saved (LL-02)', async () => {
    setLootList(null)
    const retryDraftSave = vi.fn()
    Object.assign(hoisted.lootList.current, { draftSave: { state: 'failed' }, hasChanges: true, originalStatus: 'draft', retryDraftSave })
    render(<LootListContent />)
    expect(screen.getByText('Not saved')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryDraftSave).toHaveBeenCalledTimes(1)
  })

  it('offers a Forever raider the paste box in place of Import BIS, and fills the list from it', async () => {
    hoisted.game.current = 'forever'
    const user = userEvent.setup()
    setLootList(null)
    render(<LootListContent />)

    expect(screen.queryByRole('button', { name: 'Import BIS' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Paste BiS list' })).toBeInTheDocument()
    // The empty list offers it as well.
    await user.click(screen.getByRole('button', { name: 'Paste it' }))
    await user.click(await screen.findByRole('button', { name: 'apply paste' }))

    expect(hoisted.lootList.current.applyBisList).toHaveBeenCalledWith({ '50-1': 'item-1' })
    expect(hoisted.showNotification).toHaveBeenCalledWith('success', expect.stringMatching(/^1 item added/))
  })

  it('says the list did not load, not that items were added, when the paste is refused', async () => {
    hoisted.game.current = 'forever'
    const user = userEvent.setup()
    setLootList(null)
    hoisted.lootList.current.applyBisList = vi.fn(() => false)
    hoisted.showNotification.mockClear() // this file keeps calls from the test before
    render(<LootListContent />)

    await user.click(screen.getByRole('button', { name: 'Paste it' }))
    await user.click(await screen.findByRole('button', { name: 'apply paste' }))

    expect(hoisted.showNotification).toHaveBeenCalledWith('error', 'list did not load')
    expect(hoisted.showNotification).not.toHaveBeenCalledWith('success', expect.anything())
  })

  it('keeps Import BIS for every other game', async () => {
    const user = userEvent.setup()
    setLootList(null)
    render(<LootListContent />)

    expect(screen.queryByRole('button', { name: 'Paste BiS list' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Paste it' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Import BIS' }))
    expect(await screen.findByTestId('bis-import')).toBeInTheDocument()
  })
})

describe('LootListContent won items', () => {
  const ranked = (wonPositions: Record<string, string>) => {
    setLootList(null)
    Object.assign(hoisted.lootList.current, {
      lootItems: [{ id: 'item-1', name: 'Test Blade', boss_name: 'Onyxia', item_slot: 'Weapon', wowhead_id: 1, classification: 'Unlimited' }],
      rankings: { '50-1': 'item-1' },
      originalStatus: 'approved',
      wonPositions,
    })
    render(<LootListContent />)
  }

  it('marks an item the raider already won with the day, in the table and on the phone card', () => {
    ranked({ '50-1': '2026-12-18' })
    expect(screen.getAllByText('Won Dec 18')).toHaveLength(2)
  })

  it('marks nothing on an item still open', () => {
    ranked({})
    expect(screen.getAllByText('Onyxia').length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Won/)).not.toBeInTheDocument()
  })
})

describe('LootListContent duplicate copies (GH #594)', () => {
  const MESSAGE = 'Listed too many times. Remove one copy'
  const listWith = (rankings: Record<string, string>, lootItems: unknown[] = [
    { id: 'helm', name: 'Test Helm', boss_name: 'Onyxia', item_slot: 'Head', wowhead_id: 1, classification: 'Unlimited' },
    { id: 'cloak', name: 'Test Cloak', boss_name: 'Onyxia', item_slot: 'Back', wowhead_id: 2, classification: 'Unlimited' },
  ]) => {
    setLootList(null)
    Object.assign(hoisted.lootList.current, { lootItems, rankings, originalStatus: 'draft' })
    render(<LootListContent />)
  }

  it('marks both copies of an item listed twice, in the table and on the phone card, and names it', () => {
    listWith({ '45-1': 'helm', '30-2': 'helm', '44-1': 'cloak' })
    // Two copies, each drawn once in the table and once on the phone card.
    expect(screen.getAllByText(MESSAGE)).toHaveLength(4)
    expect(screen.getByText(/On your list too many times: Test Helm\./)).toBeInTheDocument()
  })

  it('marks nothing when every item is listed once', () => {
    listWith({ '45-1': 'helm', '44-1': 'cloak' })
    expect(screen.queryByText(MESSAGE)).toBeNull()
  })

  it('marks nothing while the item catalog has not loaded', () => {
    listWith({ '45-1': 'helm', '30-2': 'helm' }, [])
    expect(screen.queryByText(MESSAGE)).toBeNull()
  })
})

describe('LootListContent submit dialog', () => {
  const setList = (over: Record<string, unknown> = {}) => {
    hoisted.linkBlocking.current = false
    hoisted.game.current = undefined
    setLootList(null)
    const saveSubmission = vi.fn().mockResolvedValue({ ok: true })
    Object.assign(hoisted.lootList.current, { rankings: { '20-1': 'item-1', '20-2': 'item-2' }, originalStatus: 'draft', saveSubmission, ...over })
    return hoisted.lootList.current.saveSubmission as ReturnType<typeof vi.fn>
  }
  const noteField = () => screen.getByRole('textbox', { name: 'Note for officers (optional)' })
  const sentBack = { originalStatus: 'rejected', submission: { id: 'sub-1', status: 'rejected', submitted_at: '2026-12-01T00:00:00Z', review_notes: 'Fix rank 50' } }

  it('sends nothing until the raider confirms, and the note is optional', async () => {
    const user = userEvent.setup()
    const save = setList()
    render(<LootListContent />)
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    const dialog = await screen.findByRole('dialog', { name: 'Submit for review' })
    expect(save).not.toHaveBeenCalled()
    expect(within(dialog).queryByText(/Missing/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Submit for review' }))
    expect(save).toHaveBeenCalledWith(true, { quietSuccess: true, note: '' })
  })

  it('sends the note with a resubmit from the sent-back notice, then clears it', async () => {
    const user = userEvent.setup()
    const save = setList(sentBack)
    render(<LootListContent />)
    await user.click(screen.getByRole('button', { name: 'Resubmit for review' }))
    expect(screen.getByText(/^Say what changed and why\./)).toBeInTheDocument()
    await user.type(noteField(), 'Moved the staff to 50')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Resubmit for review' }))
    expect(save).toHaveBeenCalledWith(true, { quietSuccess: false, note: 'Moved the staff to 50' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Resubmit for review' }))
    expect(noteField()).toHaveValue('')
  })

  it('keeps the note when the submit fails, and off another phase', async () => {
    const user = userEvent.setup()
    setList({ ...sentBack, saveSubmission: vi.fn().mockResolvedValue({ ok: false, message: 'offline' }) })
    const { rerender } = render(<LootListContent />)
    const open = () => user.click(screen.getByRole('button', { name: 'Resubmit for review' }))
    await open()
    await user.type(noteField(), 'Moved the staff')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Resubmit for review' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await open()
    expect(noteField()).toHaveValue('Moved the staff')
    hoisted.lootList.current = { ...hoisted.lootList.current, selectedPhase: 2 }
    rerender(<LootListContent />)
    expect(noteField()).toHaveValue('')
  })

  it('stays open when the note is what failed, so the raider can clear it and send the list', async () => {
    const user = userEvent.setup()
    const save = setList({
      ...sentBack,
      saveSubmission: vi.fn()
        .mockResolvedValueOnce({ ok: false, message: 'note', code: 'SUBMISSION_NOTE_NOT_SAVED' })
        .mockResolvedValue({ ok: true }),
    })
    render(<LootListContent />)
    await user.click(screen.getByRole('button', { name: 'Resubmit for review' }))
    await user.type(noteField(), 'Moved the staff')
    const submit = () => user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Resubmit for review' }))
    await submit()
    // Longer than the closing animation, which keeps a closed dialog on the page.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
    expect(noteField()).toHaveValue('Moved the staff')
    await user.clear(noteField())
    await submit()
    expect(save.mock.calls.map(([, options]) => options.note)).toEqual(['Moved the staff', ''])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('warns about an empty column in the same dialog', async () => {
    const user = userEvent.setup()
    const save = setList({ rankings: { '20-1': 'item-1' } })
    render(<LootListContent />)
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(screen.getByText('Missing Item #2 selections')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(save).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    await user.click(screen.getByRole('button', { name: 'Submit anyway' }))
    expect(save).toHaveBeenCalledTimes(1)
  })
})
