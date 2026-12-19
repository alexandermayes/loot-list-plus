import { describe, expect, it } from 'vitest'
import { mainCheckoutRoot } from '../main-checkout'

describe('mainCheckoutRoot', () => {
  it('finds the main checkout from a worktree on Windows', () => {
    expect(mainCheckoutRoot('C:\\code\\loot-list-plus\\.claude\\worktrees\\some-task')).toBe('C:\\code\\loot-list-plus')
  })

  it('finds the main checkout from a worktree on macOS and Linux', () => {
    expect(mainCheckoutRoot('/code/loot-list-plus/.claude/worktrees/some-task')).toBe('/code/loot-list-plus')
  })

  it('finds it from a folder inside the worktree', () => {
    expect(mainCheckoutRoot('C:\\code\\loot-list-plus\\.claude\\worktrees\\some-task\\scripts')).toBe('C:\\code\\loot-list-plus')
  })

  it('returns any other folder unchanged', () => {
    expect(mainCheckoutRoot('C:\\code\\loot-list-plus')).toBe('C:\\code\\loot-list-plus')
    expect(mainCheckoutRoot('/code/loot-list-plus')).toBe('/code/loot-list-plus')
    expect(mainCheckoutRoot('/code/loot-list-plus/.claude')).toBe('/code/loot-list-plus/.claude')
  })
})
