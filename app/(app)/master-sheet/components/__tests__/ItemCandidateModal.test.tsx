import type { ComponentProps } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ItemCandidateModal } from '../ItemCandidateModal'
import type { PlayerRanking, LootItem } from '../BossSection'

// FU-1 of #331, #293 (D-05, OD-2, A-1): awarding a raider who already got
// the item on this raid night asks before recording another copy, sends that
// copy as award_copy, and a per-item failure shows an error toast instead of
// a false success toast.

const { showNotification } = vi.hoisted(() => ({ showNotification: vi.fn() }))

vi.mock('@/app/contexts/NotificationContext', () => ({
  useNotification: () => ({ showNotification }),
}))
vi.mock('@/app/components/ItemLink', () => ({
  default: ({ name }: { name: string }) => <span>{name}</span>,
}))

const ITEM: LootItem = {
  id: 'item-bindings',
  name: 'Qiraji Bindings of Command',
  boss_name: 'Shared Boss Loot',
  item_slot: 'Wrist',
  wowhead_id: 20928,
}

function ranking(overrides: Partial<PlayerRanking> = {}): PlayerRanking {
  return {
    player_name: 'Thrall',
    class_name: 'Shaman',
    class_color: '#0070DE',
    loot_score: 10,
    rank: 1,
    attendance_score: 5,
    role_modifier: 0,
    role_bonus: 0,
    priority_bonus: 0,
    bad_luck_bonus: 0,
    trial_penalty: 0,
    donation_bonus: 0,
    raider_bonus: 0,
    is_trial: false,
    character_id: 'char-thrall',
    raids_attended: 4,
    is_eligible: true,
    ...overrides,
  }
}

const C1 = 'Thrall already received Qiraji Bindings of Command on this raid night. Award another copy?'
const C2 = 'Award another copy'
const C3 = 'Thrall already has 10 copies of Qiraji Bindings of Command from this raid night.'
const SUCCESS = 'Qiraji Bindings of Command awarded to Thrall'
const NO_RAID = "Qiraji Bindings of Command awarded to Thrall, with no raid set. They're on several teams, so choose a team on this page before you award."

type PostBody = { guild_id: string; items: Array<Record<string, unknown>> }

type EquippedCharacters = Record<string, { synced_at: string | null; slots: Record<string, number | null> }>

/** Stubs fetch: the recent-awards GET answers an empty list, each POST to
 * the bulk route answers the next scripted per-item result, and the
 * equipped-item-levels GET answers the given status and characters map
 * (default 200 with an empty map). */
function stubFetch(
  postResults: Array<Record<string, unknown>>,
  equipped: { status?: number; characters?: EquippedCharacters } = {},
) {
  const posts: PostBody[] = []
  const equippedRequests: string[] = []
  const queue = [...postResults]
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST' && url === '/api/loot-history/bulk') {
      posts.push(JSON.parse(String(init.body)))
      const result = queue.shift() ?? { index: 0, success: true, id: 'hist-x' }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ results: [result] }) } as Response)
    }
    if (url.includes('equipped-item-levels')) {
      equippedRequests.push(url)
      const status = equipped.status ?? 200
      return Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () => Promise.resolve(status === 200 ? { characters: equipped.characters ?? {} } : { error: 'boom' }),
      } as Response)
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) } as Response)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { posts, equippedRequests }
}

function renderModal(
  rankings: PlayerRanking[] = [ranking()],
  onAwardComplete = vi.fn(),
  guildSettings: ComponentProps<typeof ItemCandidateModal>['guildSettings'] = {},
  item: LootItem = ITEM,
  awardRaid: ComponentProps<typeof ItemCandidateModal>['awardRaid'] = { id: 'ev-1', guessed: false },
) {
  render(
    <ItemCandidateModal
      open
      onClose={() => {}}
      item={item}
      rankings={rankings}
      priority={null}
      receivedCharacterIds={new Set()}
      guildSettings={guildSettings}
      asOfDate="2026-10-10"
      guildId="guild-1"
      isOfficer
      awardRaid={awardRaid}
      onAwardComplete={onAwardComplete}
    />,
  )
  return { onAwardComplete }
}

async function startAward(index = 0) {
  await userEvent.click(screen.getAllByRole('button', { name: 'Award' })[index])
  await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
}

const toasts = (kind: 'success' | 'error') =>
  showNotification.mock.calls.filter(([k]) => k === kind).map(([, message]) => message)

describe('ItemCandidateModal raid the award is saved to (GH #619)', () => {
  beforeEach(() => {
    showNotification.mockReset()
    vi.unstubAllGlobals()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('tells the server when nobody picked the raid, and only then', async () => {
    const guess = stubFetch([{ index: 0, success: true, id: 'hist-1', raid_event_id: 'ev-2' }])
    renderModal(undefined, undefined, undefined, undefined, { id: 'ev-1', guessed: true })
    await startAward()
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(guess.posts[0].items[0]).toMatchObject({ raid_event_id: 'ev-1', raid_event_guessed: true })
    cleanup()

    const picked = stubFetch([{ index: 0, success: true, id: 'hist-2', raid_event_id: 'ev-1' }])
    renderModal()
    await startAward()
    await waitFor(() => expect(picked.posts).toHaveLength(1))
    expect(picked.posts[0].items[0].raid_event_id).toBe('ev-1')
    expect(picked.posts[0].items[0]).not.toHaveProperty('raid_event_guessed')
  })

  it('says so when the award was saved with no raid', async () => {
    stubFetch([{ index: 0, success: true, id: 'hist-1', raid_event_id: null }])
    renderModal(undefined, undefined, undefined, undefined, { id: 'ev-1', guessed: true })
    await startAward()
    await waitFor(() => expect(toasts('success')).toEqual([NO_RAID]))
  })

  it('does not mention it when there was no raid to save it to', async () => {
    const { posts } = stubFetch([{ index: 0, success: true, id: 'hist-1', raid_event_id: null }])
    renderModal(undefined, undefined, undefined, undefined, null)
    await startAward()
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts[0].items[0].raid_event_id).toBeNull()
  })
})

describe('ItemCandidateModal second copy on one raid night', () => {
  beforeEach(() => {
    showNotification.mockReset()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    // Unmount while fetch is still stubbed (quick task 261001-t74).
    cleanup()
    vi.unstubAllGlobals()
  })

  it('M1 a duplicate with a next copy shows C-1 and C-2, and confirming sends that award_copy', async () => {
    const { posts } = stubFetch([
      { index: 0, success: false, error: 'duplicate', next_award_copy: 2 },
      { index: 0, success: true, id: 'hist-2' },
    ])
    const { onAwardComplete } = renderModal()

    await startAward()
    expect(await screen.findByText(C1)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: C2 })).toBeInTheDocument()
    expect(toasts('success')).toEqual([])
    expect(toasts('error')).toEqual([])
    expect(posts[0].items[0]).not.toHaveProperty('award_copy')

    await userEvent.click(screen.getByRole('button', { name: C2 }))
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts).toHaveLength(2)
    expect(posts[1].items[0]).toMatchObject({
      award_copy: 2,
      character_id: 'char-thrall',
      loot_item_id: 'item-bindings',
      raid_event_id: 'ev-1',
      reason: posts[0].items[0].reason,
      note: posts[0].items[0].note,
    })
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
    expect(onAwardComplete).toHaveBeenCalledTimes(1)
  })

  it('M2 a per-item failure shows "Failed to award: boom" and no success toast', async () => {
    stubFetch([{ index: 0, success: false, error: 'boom' }])
    const { onAwardComplete } = renderModal()

    await startAward()
    await waitFor(() => expect(toasts('error')).toEqual(['Failed to award: boom']))
    expect(toasts('success')).toEqual([])
    expect(onAwardComplete).not.toHaveBeenCalled()
  })

  it('M2b a duplicate without next_award_copy shows "Failed to award: duplicate"', async () => {
    stubFetch([{ index: 0, success: false, error: 'duplicate' }])
    renderModal()

    await startAward()
    await waitFor(() => expect(toasts('error')).toEqual(['Failed to award: duplicate']))
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
  })

  it('M3 a duplicate at the 10-copy cap shows C-3 as an error toast and no prompt', async () => {
    stubFetch([{ index: 0, success: false, error: 'duplicate', next_award_copy: null }])
    renderModal()

    await startAward()
    await waitFor(() => expect(toasts('error')).toEqual([C3]))
    expect(toasts('success')).toEqual([])
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm award' })).toBeInTheDocument()
  })

  it('M4 cancelling, Escape or choosing another candidate clears the prompt', async () => {
    stubFetch([
      { index: 0, success: false, error: 'duplicate', next_award_copy: 2 },
      { index: 0, success: false, error: 'duplicate', next_award_copy: 2 },
      { index: 0, success: false, error: 'duplicate', next_award_copy: 2 },
    ])
    renderModal([ranking(), ranking({ player_name: 'Jaina', character_id: 'char-jaina', loot_score: 5 })])

    // Cancel (the row button reads Cancel while confirming; the prompt has its own, after it).
    await startAward()
    expect(await screen.findByText(C1)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Award' })[0])
    expect(screen.getByRole('button', { name: 'Confirm award' })).toBeInTheDocument()

    // Escape.
    await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
    expect(await screen.findByText(C1)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByText(C1)).not.toBeInTheDocument()

    // Another candidate.
    await startAward()
    expect(await screen.findByText(C1)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Award' })[0])
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm award' })).toBeInTheDocument()
  })

  it('M5 a duplicate answer to an explicit copy counts as success and never prompts for the next copy', async () => {
    const { posts } = stubFetch([
      { index: 0, success: false, error: 'duplicate', next_award_copy: 2 },
      { index: 0, success: false, error: 'duplicate', next_award_copy: 3 },
    ])
    const { onAwardComplete } = renderModal()

    await startAward()
    await userEvent.click(await screen.findByRole('button', { name: C2 }))
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts[1].items[0].award_copy).toBe(2)
    expect(screen.queryByText(C1)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: C2 })).not.toBeInTheDocument()
    expect(toasts('error')).toEqual([])
    expect(onAwardComplete).toHaveBeenCalledTimes(1)
  })
})

// One intended award is one request, whatever key or button confirms it, and
// Escape backs out of the award prompt without closing the whole dialog.
describe('ItemCandidateModal award safety', () => {
  beforeEach(() => {
    showNotification.mockReset()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  async function openNote() {
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    await userEvent.selectOptions(screen.getByRole('combobox'), 'override')
    const note = screen.getByPlaceholderText('Explain the override...')
    await userEvent.type(note, 'Council vote')
    return note
  }

  it('S1 Enter in the note field sends one award', async () => {
    const { posts } = stubFetch([])
    renderModal()
    await openNote()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts).toHaveLength(1)
    expect(posts[0].items[0]).toMatchObject({ reason: 'override', note: 'Council vote' })
  })

  it('S2 holding Enter or double-clicking Confirm sends one award', async () => {
    const { posts } = stubFetch([])
    renderModal()
    const note = await openNote()
    for (const repeat of [false, true, true]) fireEvent.keyDown(note, { key: 'Enter', repeat })
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    const confirm = screen.getByRole('button', { name: 'Confirm award' })
    act(() => {
      confirm.click()
      confirm.click()
    })
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS, SUCCESS]))
    expect(posts).toHaveLength(2)
  })

  it('S3 Enter on Cancel cancels and records nothing', async () => {
    const { posts } = stubFetch([])
    renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    screen.getAllByRole('button', { name: 'Cancel' })[0].focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: 'Confirm award' })).not.toBeInTheDocument()
    expect(posts).toHaveLength(0)
  })

  it('S3b the prompt has its own Cancel, which records nothing and returns focus to the row', async () => {
    const { posts } = stubFetch([])
    renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    const prompt = screen.getByRole('form', { name: /^Award / })
    await userEvent.click(within(prompt).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Confirm award' })).not.toBeInTheDocument()
    expect(posts).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Award' })).toHaveFocus()
  })

  it('S3c Enter on the prompt\'s Cancel cancels instead of confirming', async () => {
    const { posts } = stubFetch([])
    renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    within(screen.getByRole('form', { name: /^Award / })).getByRole('button', { name: 'Cancel' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: 'Confirm award' })).not.toBeInTheDocument()
    expect(posts).toHaveLength(0)
  })

  it('S3d every candidate has a visible Award button, filled only for the leaders', async () => {
    stubFetch([])
    renderModal([
      ranking(),
      ranking({ player_name: 'Jaina', character_id: 'char-jaina' }),
      ranking({ player_name: 'Uther', character_id: 'char-uther', loot_score: 5 }),
    ])
    const buttons = screen.getAllByRole('button', { name: 'Award' })
    expect(buttons).toHaveLength(3)
    for (const b of buttons) expect(b.className).not.toContain('opacity-0')
    // Thrall and Jaina share the top score; Uther trails.
    expect(buttons[0].className).toBe(buttons[1].className)
    expect(buttons[2].className).not.toBe(buttons[0].className)
  })

  // The fill is the Button's primary variant; compare against known rows so the
  // tests do not depend on its class names.
  const fills = () => screen.getAllByRole('button', { name: 'Award' }).map(b => b.className)

  it('S3e the fill goes to the best eligible raider, and the top scorer can still be awarded (MS-09)', async () => {
    stubFetch([])
    renderModal([
      ranking({ is_eligible: false }),
      ranking({ player_name: 'Uther', character_id: 'char-uther', loot_score: 5 }),
      ranking({ player_name: 'Jaina', character_id: 'char-jaina', loot_score: 3 }),
    ])
    const [top, best, rest] = fills()
    expect(best).not.toBe(top)
    expect(top).toBe(rest)
    for (const b of screen.getAllByRole('button', { name: 'Award' })) expect(b).toBeEnabled()
  })

  it('S3f every eligible raider tied for the best score gets the fill (MS-09)', async () => {
    stubFetch([])
    renderModal([
      ranking({ is_eligible: false }),
      ranking({ player_name: 'Uther', character_id: 'char-uther', loot_score: 5 }),
      ranking({ player_name: 'Jaina', character_id: 'char-jaina', loot_score: 5 }),
      ranking({ player_name: 'Rexxar', character_id: 'char-rexxar', loot_score: 2 }),
    ])
    const [top, uther, jaina, rexxar] = fills()
    expect(uther).toBe(jaina)
    expect(uther).not.toBe(top)
    expect(rexxar).toBe(top)
  })

  it('S3g nobody gets the fill when nobody is eligible (MS-09)', async () => {
    stubFetch([])
    renderModal([
      ranking({ is_eligible: false }),
      ranking({ player_name: 'Uther', character_id: 'char-uther', loot_score: 5, is_eligible: false }),
    ])
    expect(new Set(fills()).size).toBe(1)
  })

  it('S4 the first Escape closes the award prompt and the second closes the dialog', async () => {
    stubFetch([])
    const onClose = vi.fn()
    render(
      <ItemCandidateModal
        open
        onClose={onClose}
        item={ITEM}
        rankings={[ranking()]}
        priority={null}
        receivedCharacterIds={new Set()}
        guildSettings={{}}
        guildId="guild-1"
        isOfficer
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Confirm award' })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('S5 a failed award keeps the reason and note so the officer can retry', async () => {
    const { posts } = stubFetch([{ index: 0, success: false, error: 'boom' }])
    renderModal()
    const note = await openNote()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
    await waitFor(() => expect(toasts('error')).toEqual(['Failed to award: boom']))
    expect(note).toHaveValue('Council vote')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    expect(posts).toHaveLength(2)
  })

  it('S5b a failed award leaves focus in the note field', async () => {
    stubFetch([{ index: 0, success: false, error: 'boom' }])
    renderModal()
    const note = await openNote()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(toasts('error')).toEqual(['Failed to award: boom']))
    expect(note).toHaveFocus()
  })

  it('S6 cancelling gives focus back to the row that opened the prompt', async () => {
    stubFetch([])
    renderModal()
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Award' })).toHaveFocus()
  })

  function modalProps(rankings: PlayerRanking[]): ComponentProps<typeof ItemCandidateModal> {
    return {
      open: true, onClose: () => {}, item: ITEM, rankings, priority: null, receivedCharacterIds: new Set(),
      guildSettings: {}, guildId: 'guild-1', isOfficer: true,
    }
  }

  it('S9 the prompt and the record follow a refresh that lands while it is open', async () => {
    const { posts } = stubFetch([])
    const { rerender } = render(<ItemCandidateModal {...modalProps([ranking()])} />)
    await userEvent.click(screen.getByRole('button', { name: 'Award' }))
    rerender(<ItemCandidateModal {...modalProps([
      ranking({ character_id: 'char-jaina', player_name: 'Jaina', loot_score: 14 }),
      ranking({ loot_score: 12, attendance_score: 7 }),
    ])} />)
    await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0].items[0]).toMatchObject({
      character_id: 'char-thrall',
      decision_context: { winner_score: 12, winner_components: { attendanceScore: 7 }, was_score_winner: false },
    })
  })

  it('S10 a recorded award leaves focus in the dialog even when the row has gone', async () => {
    stubFetch([])
    const { rerender } = render(<ItemCandidateModal {...modalProps([ranking()])} />)
    await startAward()
    await waitFor(() => expect(toasts('success')).toEqual([SUCCESS]))
    rerender(<ItemCandidateModal {...modalProps([])} />)
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())
  })

  it('S7 a failed history read says so instead of "not awarded yet", and retries', async () => {
    let fail = true
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(
      url.startsWith('/api/loot-history') && fail
        ? ({ ok: false, status: 500, json: () => Promise.resolve({}) } as Response)
        : ({ ok: true, status: 200, json: () => Promise.resolve({ data: [], characters: {} }) } as Response),
    )))
    renderModal()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load recent awards")
    expect(screen.queryByText("This item hasn't been awarded yet.")).not.toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText("This item hasn't been awarded yet.")).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('S8 a viewer without loot permission gets no award or undo control', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [{ id: 'a1', character_name: 'Jaina', character_class_color: null, awarded_date: '2026-12-01', awarded_by_name: null, notes: null }] }),
    } as Response)))
    render(
      <ItemCandidateModal open onClose={() => {}} item={ITEM} rankings={[ranking()]} priority={null}
        receivedCharacterIds={new Set()} guildSettings={{}} guildId="guild-1" isOfficer={false} />,
    )
    expect(await screen.findByText('Jaina')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Award' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('ItemCandidateModal ties (MS-09)', () => {
  const jaina = (o: Partial<PlayerRanking> = {}) => ranking({ player_name: 'Jaina', character_id: 'char-jaina', ...o })
  const uther = (o: Partial<PlayerRanking> = {}) => ranking({ player_name: 'Uther', character_id: 'char-uther', ...o })
  const places = () => screen.getAllByRole('row').slice(1).map(row => row.querySelector('td')?.textContent)

  it('T1 tied raiders share a place and the next one skips ahead', async () => {
    stubFetch([])
    renderModal([ranking(), jaina(), uther({ loot_score: 5 })])
    expect(places()).toEqual(['1', '1', '3'])
    expect(screen.getByText(/2-way tie at/)).toBeInTheDocument()
  })

  it('T2 the default reason does not claim a score win, and what is saved stays the same', async () => {
    const { posts } = stubFetch([{ index: 0, success: true, id: 'hist-1' }])
    renderModal([ranking(), jaina()])
    await userEvent.click(screen.getAllByRole('button', { name: 'Award' })[1])
    const reason = screen.getByRole('combobox', { name: 'Reason' }) as HTMLSelectElement
    expect(reason.selectedOptions[0].textContent).toBe('No reason given')
    expect([...reason.options].filter(o => /score winner/i.test(o.textContent ?? ''))).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Confirm award' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0].items[0]).toMatchObject({
      reason: null,
      decision_context: { outcome_type: 'score', was_score_winner: true, tied_at_top: true },
    })
  })

  it('T3 a raider who is not eligible makes neither a tie nor a close contest', async () => {
    stubFetch([])
    renderModal([ranking({ is_eligible: false }), jaina(), uther({ loot_score: 5 })])
    expect(screen.queryByText(/-way tie at/)).toBeNull()
    expect(screen.queryByText(/Close contest/)).toBeNull()
  })

  it('T4 a close contest names the eligible pair by the places the table shows', async () => {
    stubFetch([])
    renderModal([ranking({ loot_score: 12, is_eligible: false }), jaina({ loot_score: 10 }), uther({ loot_score: 9.5, attendance_score: 4.5 })])
    const banner = screen.getByText(/Close contest/).closest('div')!.parentElement as HTMLElement
    expect(banner.textContent).toMatch(/#2Jaina10\.00vs#3Uther9\.50/)
    expect(banner.textContent).toContain('for #2)')
    expect(banner.textContent).not.toContain('Thrall')
    expect(places()).toEqual(['1', '2', '3'])
  })

  it('T5 the saved snapshot still counts every raider, eligible or not', async () => {
    const { posts } = stubFetch([{ index: 0, success: true, id: 'hist-1' }])
    renderModal([ranking({ loot_score: 12, is_eligible: false }), jaina({ loot_score: 10 })])
    await startAward(1)
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0].items[0]).toMatchObject({
      decision_context: { was_score_winner: false, tied_at_top: false, gap_to_next: 2 },
    })
  })
})

describe('ItemCandidateModal raider bonus reasons (GH #357)', () => {
  const settingsFor = (characterKey: string) => ({
    single_raider_overall_bonus: true,
    single_raider_modifiers: {
      [characterKey]: [{ amount: 2, label: 'Full enchants', expires_at: '2026-10-12' }],
    },
  })
  beforeEach(() => {
    showNotification.mockReset()
    stubFetch([])
    // Only Date is faked so Testing Library timers stay real. This clock is
    // past the bonus on purpose: the score's own date decides, not the browser's.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 13, 3))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  // D-21 replaced the label and value chips with two sentences, so the reason
  // moved to its own line under them; the reason must stay on screen (#357).
  it('M6 the top candidates list the reason and end date after the raider bonus', async () => {
    renderModal([ranking({ raider_bonus: 2, loot_score: 12 })], vi.fn(), settingsFor('char-thrall'))
    expect(await screen.findByText('Officer bonus (Full enchants: +2 until Oct 12)')).toBeInTheDocument()
  })

  it('M7 the top candidates show no reason line when the entry belongs to another raider', async () => {
    renderModal([ranking({ raider_bonus: 2, loot_score: 12 })], vi.fn(), settingsFor('char-other'))
    expect(await screen.findByText(/^Standing 7: .*officer bonus 2\.$/)).toBeInTheDocument()
    expect(screen.queryByText(/Full enchants/)).toBeNull()
    expect(screen.queryByText(/^Officer bonus \(/)).toBeNull()
  })
})

// Quick task 261026-wpw: the Equipped column shows each candidate's item
// level for the item's slot, read once per open from the guild route, and
// only when the slot is comparable and the read succeeded (T-wpw-06).
describe('ItemCandidateModal equipped item level column', () => {
  const RING: LootItem = { id: 'item-ring', name: 'Band of the Sandworm', boss_name: 'Boss', item_slot: 'Finger', wowhead_id: 1 }
  const MOUNT: LootItem = { id: 'item-mount', name: 'Reins of Something', boss_name: 'Boss', item_slot: 'Mount', wowhead_id: 2 }
  const THRALL = ranking()
  const JAINA = ranking({ player_name: 'Jaina', character_id: 'char-jaina', loot_score: 5 })
  const RECENT_EMPTY = "This item hasn't been awarded yet."

  const rowOf = (playerName: string) => {
    const row = screen.getByText(playerName).closest('tr')
    if (!row) throw new Error(`no row for ${playerName}`)
    return within(row)
  }

  beforeEach(() => {
    showNotification.mockReset()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('E1 a ring shows the Equipped header, the lower ring level for a synced candidate and Not synced for one without data', async () => {
    const { equippedRequests } = stubFetch([], {
      characters: { 'char-thrall': { synced_at: '2026-10-20T12:00:00.000Z', slots: { 'Finger 1': 489, 'Finger 2': 476 } } },
    })
    renderModal([THRALL, JAINA], vi.fn(), {}, RING)

    expect(await screen.findByRole('columnheader', { name: 'Equipped' })).toBeInTheDocument()
    expect(rowOf('Thrall').getByText('476')).toBeInTheDocument()
    expect(rowOf('Jaina').getByText('Not synced')).toBeInTheDocument()
    expect(equippedRequests).toHaveLength(1)
    expect(equippedRequests[0]).toBe(
      `/api/guilds/guild-1/equipped-item-levels?character_ids=${encodeURIComponent('char-thrall,char-jaina')}`,
    )
  })

  it('E2 a mount makes no equipped-item-levels request and shows no Equipped header', async () => {
    const { equippedRequests } = stubFetch([])
    renderModal([THRALL, JAINA], vi.fn(), {}, MOUNT)

    expect(await screen.findByText(RECENT_EMPTY)).toBeInTheDocument()
    expect(equippedRequests).toEqual([])
    expect(screen.queryByRole('columnheader', { name: 'Equipped' })).not.toBeInTheDocument()
  })

  it('E3 a failed read shows no Equipped header instead of Not synced for everyone', async () => {
    const { equippedRequests } = stubFetch([], { status: 500 })
    renderModal([THRALL, JAINA], vi.fn(), {}, RING)

    await waitFor(() => expect(equippedRequests).toHaveLength(1))
    expect(await screen.findByText(RECENT_EMPTY)).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Equipped' })).not.toBeInTheDocument()
    expect(screen.queryByText('Not synced')).not.toBeInTheDocument()
  })
})

// D-21, UI-12: Score stays the total, Standing is new, Rank becomes Interest, and
// the top three read as two officer-voice sentences instead of chips.
describe('ItemCandidateModal standing and interest (D-21)', () => {
  const NINE_KEYS = [
    'attendanceScore',
    'badLuckBonus',
    'donationBonus',
    'itemRank',
    'priorityBonus',
    'raiderBonus',
    'rankModifier',
    'roleBonus',
    'trialPenalty',
  ]

  // Four candidates, highest total first; the fourth is outside the top three.
  const FOUR = [
    ranking({ player_name: 'Thrall', character_id: 'c1', loot_score: 50, rank: 45, attendance_score: 5 }),
    ranking({ player_name: 'Jaina', character_id: 'c2', loot_score: 40, rank: 38, attendance_score: 2 }),
    ranking({ player_name: 'Sylvanas', character_id: 'c3', loot_score: 30, rank: 29, attendance_score: 1 }),
    ranking({ player_name: 'Anduin', character_id: 'c4', loot_score: 20, rank: 20, attendance_score: 0 }),
  ]

  const headers = () => screen.getAllByRole('columnheader').map(th => th.textContent)
  const cellsOf = (playerName: string) => {
    const row = screen.getByText(playerName).closest('tr')
    if (!row) throw new Error(`no row for ${playerName}`)
    return within(row).getAllByRole('cell').map(td => td.textContent)
  }

  beforeEach(() => {
    showNotification.mockReset()
    stubFetch([])
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('D1 the header reads Score, Standing, then Interest in place of Rank, with the Interest title', async () => {
    renderModal(FOUR)
    await screen.findByText("This item hasn't been awarded yet.")
    const names = headers()
    const score = names.indexOf('Score')
    expect(score).toBeGreaterThanOrEqual(0)
    expect(names[score + 1]).toBe('Standing')
    expect(names[score + 2]).toBe('Interest')
    expect(screen.queryByRole('columnheader', { name: 'Rank' })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Interest' })).toHaveAttribute('title', 'How much they want this item')
  })

  it('D2 every row shows its total, standing and interest in that order', async () => {
    renderModal(FOUR)
    await screen.findByText("This item hasn't been awarded yet.")
    const score = headers().indexOf('Score')
    // Anduin is outside the top three, so this also proves Standing is not top-three only.
    expect(cellsOf('Anduin').slice(score, score + 3)).toEqual(['20.00', '0.00', '20'])
    expect(cellsOf('Thrall').slice(score, score + 3)).toEqual(['50.00', '5.00', '45'])
  })

  it('D3 the top three show the two officer-voice sentences and the fourth shows neither', async () => {
    renderModal(FOUR)
    await screen.findByText("This item hasn't been awarded yet.")
    expect(screen.getByText('Interest 45: their number 6 pick.')).toBeInTheDocument()
    expect(screen.getByText('Standing 5: attendance 5 of 4.')).toBeInTheDocument()
    expect(screen.getAllByText(/^Interest \d+: their number/)).toHaveLength(3)
    expect(screen.getAllByText(/^Standing /)).toHaveLength(3)
    expect(screen.queryByText(/your number/)).toBeNull()
    // The chips the sentences replace are gone.
    expect(screen.queryByText(/Item rank:/)).toBeNull()
  })

  it('D4 keeps the component columns on the right', async () => {
    renderModal(FOUR)
    await screen.findByText("This item hasn't been awarded yet.")
    const names = headers()
    for (const name of ['Attend', 'Raids']) expect(names).toContain(name)
    expect(names.indexOf('Attend')).toBeGreaterThan(names.indexOf('Interest'))
  })

  it('D5 the award request still records the same nine components and the winner components', async () => {
    const { posts } = stubFetch([{ index: 0, success: true, id: 'hist-1' }])
    renderModal([
      ranking({
        loot_score: 20.5,
        rank: 10,
        attendance_score: 4,
        role_modifier: 1,
        role_bonus: 0.5,
        priority_bonus: 1,
        bad_luck_bonus: 2,
        trial_penalty: -1,
        donation_bonus: 0.5,
        raider_bonus: 2.5,
      }),
    ])

    await startAward()
    await waitFor(() => expect(posts).toHaveLength(1))
    const context = posts[0].items[0].decision_context as {
      winner_components: Record<string, number>
      winner_score: number
      top_candidates: Array<{ components: Record<string, number> }>
    }
    expect(Object.keys(context.winner_components).sort()).toEqual(NINE_KEYS)
    expect(context.winner_components).toEqual({
      itemRank: 20.5 - 4 - 1 - 0.5 - 1 - 2 + 1 - 0.5 - 2.5,
      attendanceScore: 4,
      rankModifier: 1,
      roleBonus: 0.5,
      priorityBonus: 1,
      trialPenalty: -1,
      badLuckBonus: 2,
      donationBonus: 0.5,
      raiderBonus: 2.5,
    })
    expect(context.winner_score).toBe(20.5)
    expect(Object.keys(context.top_candidates[0].components).sort()).toEqual(NINE_KEYS)
  })
})

// A raider who receives an item leaves the ranking, so an empty table has two
// meanings and the dialog must say which one it is.
describe('ItemCandidateModal with no candidates left', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const renderEmpty = (receivedCount?: number) => {
    stubFetch([])
    render(
      <ItemCandidateModal
        open
        onClose={() => {}}
        item={ITEM}
        rankings={[]}
        priority={null}
        receivedCharacterIds={new Set()}
        receivedCount={receivedCount}
        guildSettings={{}}
        guildId="guild-1"
        isOfficer
      />,
    )
  }

  it('says everyone who ranked the item has received it once the last of them won it', async () => {
    renderEmpty(1)
    expect(await screen.findByText('Everyone who ranked this item has already received it.')).toBeInTheDocument()
    expect(screen.queryByText(/No one has ranked this item/)).not.toBeInTheDocument()
  })

  it.each([undefined, 0])('says no one ranked it when no entry was left out (%s)', async count => {
    renderEmpty(count)
    expect(await screen.findByText('No one has ranked this item.')).toBeInTheDocument()
  })
})
