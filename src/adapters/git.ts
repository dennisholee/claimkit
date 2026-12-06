/** Git access. The only adapter that leaves the process. */
import { execFileSync } from 'node:child_process'

function git(repo: string, args: readonly string[]): string {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
}

/** Short HEAD sha, matching the short shas recorded in evidence bundles. */
export function headCommit(repo: string): string {
  return git(repo, ['rev-parse', '--short', 'HEAD']).trim()
}

/** Whether the working tree has uncommitted changes. */
export function isDirty(repo: string): boolean {
  return git(repo, ['status', '--porcelain']).trim() !== ''
}

/** Repo-relative paths changed between `commit` and HEAD. */
export function changedPathsSince(repo: string, commit: string): string[] {
  try {
    return git(repo, ['diff', '--name-only', `${commit}..HEAD`])
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
  } catch {
    return []
  }
}
