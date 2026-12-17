import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { ListRankLine } from '../ListRankLine'

// MS-09: Overview's place counts loot list rank, while the Master Sheet orders
// by Loot Score, so the words name list rank.

const char = (name: string) => ({ character_id: `char-${name}`, name, class_color: '#0070DE' })

afterEach(cleanup)

describe('ListRankLine', () => {
  it('says the place is by list rank, and #1 stays green', () => {
    render(<ListRankLine rank={1} sameRank={[]} />)
    const place = screen.getByText("you're #1 by list rank")
    expect(place.className).toContain('text-success')
  })

  it('any other place is not green', () => {
    render(<ListRankLine rank={4} sameRank={[]} />)
    expect(screen.getByText("you're #4 by list rank").className).not.toContain('text-success')
  })

  it('names who listed it at the same rank, two at most, and counts the rest', () => {
    const { container } = render(<ListRankLine rank={2} sameRank={[char('Jaina'), char('Uther'), char('Rexxar'), char('Thrall')]} />)
    expect(container.textContent).toBe("you're #2 by list rank•Same list rank:Jaina,Uther+2 others")
    expect(screen.queryByText(/Tied with/)).toBeNull()
  })

  it('shows the same-rank list without a place, and nothing when there is neither', () => {
    const { container } = render(<ListRankLine rank={null} sameRank={[char('Jaina')]} />)
    expect(container.textContent).toBe('Same list rank:Jaina')
    cleanup()
    const empty = render(<ListRankLine rank={undefined} sameRank={[]} />)
    expect(empty.container.textContent).toBe('')
  })
})
