import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PrioritySummary } from '../PrioritySummary'

const SPEC = '11111111-1111-4111-8111-111111111111'
const LISTED = '22222222-2222-4222-8222-222222222222'
const UNLISTED = '33333333-3333-4333-8333-333333333333'

const specRead = vi.hoisted(() => vi.fn())
vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ from: () => ({ select: () => ({ in: specRead }) }) }),
}))

const priority = {
  role_priorities: {},
  class_priorities: { [SPEC]: 2 },
  character_priorities: { [LISTED]: 5, [UNLISTED]: 1 },
}

describe('PrioritySummary', () => {
  it('names specs and raiders, shows points as points, and never shows an id', async () => {
    specRead.mockResolvedValue({ data: [{ id: SPEC, name: 'Fury', class: { name: 'Warrior' } }] })
    const { container } = render(<PrioritySummary priority={priority} raiderNames={new Map([[LISTED, 'Tessaly']])} />)

    expect(await screen.findByText(/Fury Warrior \(\+2\)/)).toBeTruthy()
    expect(container.textContent).toContain('Tessaly (+5), 1 other raider')
    expect(container.textContent).not.toMatch(/[0-9a-f]{8}-/)
    expect(container.textContent).not.toContain('#')
  })

  it('counts specs when their names cannot be read', async () => {
    specRead.mockRejectedValue(new Error('offline'))
    const { container } = render(<PrioritySummary priority={priority} raiderNames={new Map()} />)

    expect(container.textContent).toContain('1 spec')
    expect(container.textContent).not.toMatch(/[0-9a-f]{8}-/)
  })
})
