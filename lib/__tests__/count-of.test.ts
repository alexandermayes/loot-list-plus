import { describe, expect, it } from 'vitest'
import { countOf } from '../count-of'

describe('countOf', () => {
  it('drops the s only for one', () => {
    expect([0, 1, 2].map(count => countOf(count, 'member'))).toEqual(['0 members', '1 member', '2 members'])
  })
})
