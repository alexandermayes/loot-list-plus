import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import ScoreComparisonModal from '../ScoreComparisonModal'

// D-21 and UI-12: the modal shows each person as split tiles and groups the
// breakdown under Standing and Interest. The fixtures are invented so the
// subtotals are easy to check by hand.

type Ranking = NonNullable<React.ComponentProps<typeof ScoreComparisonModal>['userRanking']>

function ranking(overrides: Partial<Ranking>): Ranking {
  return {
    player_name: 'Tester',
    class_name: 'Warrior',
    class_color: '#C79C6E',
    loot_score: 0,
    rank: 0,
    attendance_score: 0,
    role_modifier: 0,
    role_bonus: 0,
    priority_bonus: 0,
    bad_luck_bonus: 0,
    trial_penalty: 0,
    donation_bonus: 0,
    raider_bonus: 0,
    is_trial: false,
    character_id: 'char-test',
    ...overrides,
  }
}

// You: interest 45 (number 6 pick), standing 3 + 2 = 5, total 50.
const YOU = ranking({
  player_name: 'Youname',
  loot_score: 50,
  rank: 45,
  attendance_score: 3,
  bad_luck_bonus: 2,
})

// The raider in the lead: interest 50 (number 1 pick), standing 4 + 1.5 + 2 = 7.5, total 57.5.
const WINNER = ranking({
  player_name: 'Winname',
  loot_score: 57.5,
  rank: 50,
  attendance_score: 4,
  role_bonus: 1.5,
  priority_bonus: 2,
})

function renderModal(props: Partial<React.ComponentProps<typeof ScoreComparisonModal>> = {}) {
  return render(
    <ScoreComparisonModal
      open
      onClose={() => {}}
      itemName="Test Item"
      userRanking={YOU}
      winnerRanking={WINNER}
      {...props}
    />,
  )
}

afterEach(cleanup)

describe('ScoreComparisonModal split tiles', () => {
  it('C1 renders each person as tiles with the Your score and Leading score labels', () => {
    renderModal()
    const you = screen.getByRole('region', { name: 'Your score breakdown' })
    const winner = screen.getByRole('region', { name: "Leading raider's score breakdown" })

    expect(within(you).getByText('Your score')).toBeInTheDocument()
    expect(within(you).getByText('Standing')).toBeInTheDocument()
    expect(within(you).getByText('Interest')).toBeInTheDocument()
    expect(within(you).getByText('50.00')).toBeInTheDocument()
    expect(within(you).getByText('Youname')).toBeInTheDocument()

    expect(within(winner).getByText('Leading score')).toBeInTheDocument()
    expect(within(winner).getByText('57.50')).toBeInTheDocument()
    expect(within(winner).getByText('Winname')).toBeInTheDocument()
  })

  it('C2 writes your sentences in your voice and the leader\'s in their voice', () => {
    renderModal()
    const you = screen.getByRole('region', { name: 'Your score breakdown' })
    const winner = screen.getByRole('region', { name: "Leading raider's score breakdown" })

    expect(within(you).getByText('Interest 45: your number 6 pick.')).toBeInTheDocument()
    expect(within(you).getByText('Standing 5: attendance 3 of 4, bad luck protection 2.')).toBeInTheDocument()
    expect(within(winner).getByText('Interest 50: their number 1 pick.')).toBeInTheDocument()
    expect(
      within(winner).getByText('Standing 7.5: attendance 4 of 4, role 1.5, officer priority 2.'),
    ).toBeInTheDocument()
  })

  it('C3 stacks the cards on a phone and puts them side by side from sm', () => {
    renderModal()
    const you = screen.getByRole('region', { name: 'Your score breakdown' })
    const container = you.parentElement as HTMLElement

    expect(container.className).toContain('flex-col')
    expect(container.className).toContain('sm:flex-row')
    expect(you.className).toContain('min-w-0')
  })

  it('C4 follows the guild decimal places in the tiles', () => {
    renderModal({ decimalPlaces: 0 })
    const winner = screen.getByRole('region', { name: "Leading raider's score breakdown" })

    expect(within(winner).getByText('58')).toBeInTheDocument()
  })

  it('C5 reads the attendance maximum from the guild config', () => {
    renderModal({ config: { max_attendance_bonus: 10 } })
    const you = screen.getByRole('region', { name: 'Your score breakdown' })

    expect(within(you).getByText('Standing 5: attendance 3 of 10, bad luck protection 2.')).toBeInTheDocument()
  })
})

describe('ScoreComparisonModal wording (MS-08)', () => {
  // The dialog opens from the rankings, before anything is awarded.
  it('calls the top score a lead, never a win', () => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 50, rank: 50 }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 55, rank: 50, priority_bonus: 5 }),
    })

    expect(screen.getByRole('columnheader', { name: 'Leading' })).toBeInTheDocument()
    expect(screen.getByText(/The leading raider matched a priority/)).toBeInTheDocument()
    expect(screen.getByRole('dialog').outerHTML).not.toMatch(/winner/i)
  })

  it('asks why you are behind, not why you did not get the item (MS-21)', () => {
    renderModal()
    expect(screen.getByRole('heading', { name: 'Why am I behind on this item?' })).toBeInTheDocument()
  })

  it('speaks of a close score as still open (MS-21)', () => {
    renderModal({ winnerRanking: ranking({ player_name: 'Topname', loot_score: 50.5, rank: 45, attendance_score: 3.5, bad_luck_bonus: 2 }) })
    expect(screen.getByText(/You're neck and neck/)).toBeInTheDocument()
    expect(screen.queryByText(/were neck and neck/)).toBeNull()
  })
})

describe('ScoreComparisonModal tie (MS-09)', () => {
  it('says tied, and nothing in it claims a lead or a gap', () => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 54, rank: 50, attendance_score: 4 }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 54, rank: 49, attendance_score: 4, priority_bonus: 1 }),
    })

    expect(screen.getByRole('heading', { name: 'Why are we tied on this item?' })).toBeInTheDocument()
    expect(screen.getByText('Tied')).toBeInTheDocument()
    expect(screen.getByText('Your scores are equal. Ties go to a roll.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Their score breakdown' })).getByText('Their score')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Them' })).toBeInTheDocument()
    expect(screen.getByRole('dialog').textContent).not.toMatch(/behind|leading|-0\.00/i)
  })

  it('a small gap is still a gap', () => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 53.98, rank: 50, attendance_score: 3.98 }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 54, rank: 50, attendance_score: 4 }),
    })
    expect(screen.getByRole('heading', { name: 'Why am I behind on this item?' })).toBeInTheDocument()
    expect(screen.getByText('-0.02 points behind')).toBeInTheDocument()
  })
})

// MS-23: a raider who is not eligible has no roll to win, so the dialog never
// says tied or mentions a roll when either of the two is not eligible.
describe('ScoreComparisonModal eligibility (MS-23)', () => {
  const equalPair = (you: Partial<Ranking>, them: Partial<Ranking>) => renderModal({
    userRanking: ranking({ player_name: 'Youname', loot_score: 54, rank: 50, attendance_score: 4, ...you }),
    winnerRanking: ranking({ player_name: 'Topname', loot_score: 54, rank: 49, attendance_score: 4, priority_bonus: 1, ...them }),
  })

  it('a raider who is not eligible, with the same score, is not tied and has no roll', () => {
    equalPair({ is_eligible: false }, { is_eligible: true })
    const text = screen.getByRole('dialog').textContent ?? ''
    expect(screen.getByRole('heading', { name: 'Why am I behind on this item?' })).toBeInTheDocument()
    expect(screen.getByText('Same score')).toBeInTheDocument()
    expect(screen.getByText("You aren't eligible for this item, so a close score doesn't go to a roll.")).toBeInTheDocument()
    expect(text).not.toMatch(/\btied\b|Ties go to a roll|comes down to the roll|-0\.00/i)
  })

  it('the same score as a raider who is not eligible is not a tie either', () => {
    equalPair({ is_eligible: true }, { is_eligible: false })
    expect(screen.queryByText('Tied')).toBeNull()
    expect(screen.getByText("They aren't eligible for this item, so a close score doesn't go to a roll.")).toBeInTheDocument()
    expect(screen.getByRole('dialog').textContent).not.toMatch(/Ties go to a roll|comes down to the roll|-0\.00/i)
  })

  it('a close score with a raider who is not eligible does not promise a roll', () => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 53.5, rank: 50, attendance_score: 3.5, is_eligible: false }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 54, rank: 50, attendance_score: 4 }),
    })
    expect(screen.getByText('-0.50 points behind')).toBeInTheDocument()
    expect(screen.getByText("You aren't eligible for this item, so a close score doesn't go to a roll.")).toBeInTheDocument()
    expect(screen.getByRole('dialog').textContent).not.toMatch(/neck and neck/)
  })

  it('two eligible raiders with the same score are still tied', () => {
    equalPair({ is_eligible: true }, { is_eligible: true })
    expect(screen.getByRole('heading', { name: 'Why are we tied on this item?' })).toBeInTheDocument()
    expect(screen.getByText('Your scores are equal. Ties go to a roll.')).toBeInTheDocument()
  })
})

describe('ScoreComparisonModal tip (MS-22)', () => {
  // explainScore leaves out a part that is zero, so none of these are in the
  // raider's own lines. Attendance is a smaller gap and must not take the credit.
  it.each([
    ['priority', { priority_bonus: 5 }, /The leading raider matched a priority/],
    ['raid role', { role_bonus: 5 }, /Their raid role/],
    ['guild rank', { role_modifier: 5 }, /Guild rank contributed to their score/],
  ])('names a %s only the leading raider has', (_name, part, tip) => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 52, rank: 50, attendance_score: 2 }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 59, rank: 50, attendance_score: 4, ...part }),
    })
    expect(screen.getByText(tip)).toBeInTheDocument()
    expect(screen.queryByText(/Attendance made the difference/)).toBeNull()
  })

  it('still names attendance when that is the biggest gap', () => {
    renderModal({
      userRanking: ranking({ player_name: 'Youname', loot_score: 51, rank: 50, attendance_score: 1 }),
      winnerRanking: ranking({ player_name: 'Topname', loot_score: 55, rank: 50, attendance_score: 4, priority_bonus: 1 }),
    })
    expect(screen.getByText(/Attendance made the difference/)).toBeInTheDocument()
  })
})

describe('ScoreComparisonModal grouped breakdown', () => {
  function rowNamed(name: string): HTMLElement {
    const table = screen.getByRole('table', { name: 'Component comparison' })
    const rows = within(table).getAllByRole('row')
    const row = rows.find(r => within(r).queryByRole('rowheader', { name }))
    if (!row) throw new Error(`no row named ${name}`)
    return row
  }

  function cells(row: HTMLElement): string[] {
    return within(row).getAllByRole('cell').map(c => c.textContent ?? '')
  }

  it('C6 shows the Standing group header with the standing subtotals for You, Leading and Diff', () => {
    renderModal()
    expect(cells(rowNamed('Standing'))).toEqual(['5.00', '7.50', '+2.50'])
  })

  it('C7 shows the Interest group header with the interest subtotals', () => {
    renderModal()
    expect(cells(rowNamed('Interest'))).toEqual(['45.00', '50.00', '+5.00'])
  })

  it('C8 keeps the component rows unchanged, standing ones before the interest one', () => {
    renderModal()
    const table = screen.getByRole('table', { name: 'Component comparison' })
    const order = within(table)
      .getAllByRole('rowheader')
      .map(h => h.textContent)

    // Rows keep the order the existing merge gives: your lines first, then any the winner adds.
    expect(order).toEqual([
      'Standing',
      'Attendance',
      'Bad luck protection',
      'Role bonus',
      'Priority bonus',
      'Interest',
      'Item rank',
    ])

    expect(cells(rowNamed('Attendance'))).toEqual(['3.00', '4.00', '+1.00'])
    expect(cells(rowNamed('Bad luck protection'))).toEqual(['2.00', '0.00', '-2.00'])
    expect(cells(rowNamed('Item rank'))).toEqual(['45.00', '50.00', '+5.00'])
  })

  it('C9 shows a zero diff as a plain 0 and a negative standing with its minus sign', () => {
    renderModal({
      userRanking: ranking({ loot_score: 48.5, rank: 50, attendance_score: -1.5 }),
      winnerRanking: ranking({ loot_score: 52, rank: 50, attendance_score: 2 }),
    })

    expect(cells(rowNamed('Interest'))[2]).toBe('0')
    expect(cells(rowNamed('Standing'))[0]).toBe('-1.50')
  })

  it('C10 leaves the tip and the behind badge in place', () => {
    renderModal()

    expect(screen.getByText('Tip')).toBeInTheDocument()
    expect(screen.getByText('-7.50 points behind')).toBeInTheDocument()
  })

  it('C11 renders nothing when either ranking is missing', () => {
    const { container } = renderModal({ userRanking: null })
    expect(container.innerHTML).toBe('')
    expect(screen.queryByText('Tip')).toBeNull()
  })

  it('C12 writes no em dash', () => {
    renderModal()
    expect(document.body.textContent).not.toContain(String.fromCharCode(0x2014))
  })
})
