/**
 * The main checkout's root when cwd is inside .claude/worktrees/<name>/, and
 * cwd itself anywhere else. Scripts use it to find gitignored files such as
 * .env.local, which git does not copy into a worktree.
 *
 * Takes either separator: process.cwd() has backslashes on Windows.
 */
export function mainCheckoutRoot(cwd: string): string {
  return cwd.split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0]
}
