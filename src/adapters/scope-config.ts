/**
 * Optional per-repository scope overrides, read from `.claimkit/scope.json`.
 *
 * Some claims cannot derive their path scope from a target name: an end-to-end
 * case covers several modules, or a claim spans the whole service. This file
 * lets a repository supply the mapping without changing code.
 *
 * ```json
 * {
 *   "targets": { "f2b": ["services/aggregation/aggregation-rekey"] },
 *   "claims":  { "AC-C3-01": ["services/aggregation"] }
 * }
 * ```
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface ScopeConfig {
  /** Overrides keyed by the repository's own verifier target (e.g. an e2e case). */
  targets: Record<string, readonly string[]>
  /** Overrides keyed by claim id; takes precedence over `targets`. */
  claims: Record<string, readonly string[]>
}

function emptyConfig(): ScopeConfig {
  return { targets: {}, claims: {} }
}

function toScopeMap(value: unknown): Record<string, readonly string[]> {
  if (typeof value !== 'object' || value === null) return {}
  const out: Record<string, readonly string[]> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(entry)) continue
    const paths = entry.filter(
      (item): item is string => typeof item === 'string' && item.trim() !== '',
    )
    if (paths.length > 0) out[key] = paths
  }
  return out
}

/** Read `.claimkit/scope.json`; a missing file means no overrides. */
export function loadScopeConfig(repoPath: string): ScopeConfig {
  const file = join(repoPath, '.claimkit', 'scope.json')
  if (!existsSync(file)) return emptyConfig()

  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'))
  } catch (cause) {
    throw new Error(`invalid .claimkit/scope.json in ${repoPath}: ${(cause as Error).message}`)
  }
  if (typeof parsed !== 'object' || parsed === null) return emptyConfig()

  const record = parsed as Record<string, unknown>
  return { targets: toScopeMap(record.targets), claims: toScopeMap(record.claims) }
}

/** Claim-level override, else target-level override, else undefined. */
export function scopeOverride(
  config: ScopeConfig,
  claimId: string,
  target: string,
): readonly string[] | undefined {
  return config.claims[claimId] ?? config.targets[target]
}
