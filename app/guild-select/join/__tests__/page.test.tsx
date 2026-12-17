import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import JoinGuildPage from '../page'

const nav = vi.hoisted(() => ({ query: '', replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.query),
}))

beforeEach(() => nav.replace.mockClear())

describe('JoinGuildPage', () => {
  it('carries the invite code to the login page', async () => {
    nav.query = 'code=EMBERWAT'
    render(<JoinGuildPage />)
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/?next=%2Fguild-select%2Fjoin%3Fcode%3DEMBERWAT'))
  })

  it('goes home without a code, instead of asking to come back here', async () => {
    nav.query = ''
    render(<JoinGuildPage />)
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/'))
  })
})
