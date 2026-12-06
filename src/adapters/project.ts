/**
 * Project adapter: read a repository's acceptance matrix, evidence bindings and
 * evidence bundles, then resolve every claim against real git history.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { resolve } from '../core/resolver.ts'
import type { Claim, VerdictRow, Verifier, Waiver } from '../core/model.ts'
import { loadEvidenceBundles } from './bundles.ts'
import { parseCsv } from './csv.ts'
import { changedPathsSince, headCommit } from './git.ts'
import { parseEvidenceYaml } from './evidence-yaml.ts'
import { moduleForTarget, packageForTarget } from './scope.ts'
import { loadScopeConfig, scopeOverride } from './scope-config.ts'

const DOCS = 'docs/team/event-correlation-aggregation'
const SERVICE = 'services/aggregation'
const WAIVER_NO_EXPIRY = '9999-12-31T00:00:00Z'

/**
 * How much a source change counts as invalidating a claim.
 * `module` is coarse and conservative; `package` is tighter and can pass claims
 * whose module changed outside the tested package.
 */
export type ScopePolicy = 'module' | 'package'

export interface ProjectReport {
  head: string
  rows: VerdictRow[]
}

/** Translate one repository verifier into a core verifier and its scope. */
export function toVerifier(
  kind: string,
  target: string,
  policy: ScopePolicy = 'module',
): { verifier: Verifier; scope: string[] } {
  if (kind === 'junit') {
    const module = moduleForTarget(target)
    const step = target.includes('.adapter.out.mongo') || /IT$/.test(target) ? 'mongo-it' : 'unit'
    if (module === null) {
      return { verifier: { kind: 'junit', target: step, scope: [] }, scope: [] }
    }
    if (policy === 'package') {
      const location = packageForTarget(target)
      if (location !== null) {
        const scopes = [
          `${SERVICE}/${module}/src/main/java/${location.pkg}`,
          `${SERVICE}/${module}/src/test/java/${location.pkg}`,
        ]
        return { verifier: { kind: 'junit', target: step, scope: scopes }, scope: scopes }
      }
    }
    const scopes = [`${SERVICE}/${module}`]
    return { verifier: { kind: 'junit', target: step, scope: scopes }, scope: scopes }
  }
  if (kind === 'e2e') {
    // Case names live in the E2E summary, not in index.json steps; verify at step level.
    return { verifier: { kind: 'e2e', target: 'e2e', scope: [SERVICE] }, scope: [SERVICE] }
  }
  // release-run and script evidence is not recorded in bundles: never auto-verifiable.
  return { verifier: { kind: 'manual', target }, scope: [] }
}

function waiverFrom(text: string | undefined): Waiver | undefined {
  const trimmed = (text ?? '').trim()
  if (trimmed === '') return undefined
  return {
    owner: 'unrecorded',
    reason: `acceptance-matrix Waiver column: ${trimmed} (no expiry recorded)`,
    decision: trimmed,
    expiresAt: WAIVER_NO_EXPIRY,
  }
}

/** Resolve all claims of the project at `repoPath`. Read-only. */
export function verifyRepo(
  repoPath: string,
  policy: ScopePolicy = 'module',
  extraEvidenceDirs: readonly string[] = [],
): ProjectReport {
  const docs = join(repoPath, DOCS)
  const matrixFile = join(docs, 'acceptance-matrix.csv')
  const bindingsFile = join(docs, 'acceptance-evidence.yaml')

  if (!existsSync(matrixFile) || !existsSync(bindingsFile)) {
    throw new Error(
      `missing acceptance artifacts under ${docs} (looked for acceptance-matrix.csv and acceptance-evidence.yaml)`,
    )
  }

  const table = parseCsv(readFileSync(matrixFile, 'utf8'))
  const header = table[0] ?? []
  const index = (name: string): number => header.indexOf(name)
  const idAt = index('AC_ID')
  const statementAt = index('Criterion')
  const tierAt = index('Tier')
  const waiverAt = index('Waiver')

  const bindings = parseEvidenceYaml(readFileSync(bindingsFile, 'utf8')).acs
  const scopeConfig = loadScopeConfig(repoPath)
  const evidence = [
    ...loadEvidenceBundles(join(docs, 'evidence')),
    ...extraEvidenceDirs.flatMap((dir) => loadEvidenceBundles(dir)),
  ]
  const head = headCommit(repoPath)

  const claims: Claim[] = []
  for (const row of table.slice(1)) {
    const id = (row[idAt] ?? '').trim()
    if (id === '') continue
    const binding = bindings[id]
    if (binding === undefined) continue

    const scopes = new Set<string>()
    const verifiers: Verifier[] = []
    for (const item of binding.evidence) {
      const mapped = toVerifier(item.kind, item.target, policy)
      const override = scopeOverride(scopeConfig, id, item.target)
      if (override !== undefined) {
        mapped.verifier.scope = [...override]
        for (const prefix of override) scopes.add(prefix)
      } else {
        for (const prefix of mapped.scope) scopes.add(prefix)
      }
      verifiers.push(mapped.verifier)
    }

    claims.push({
      id,
      statement: (row[statementAt] ?? '').trim(),
      tier: (row[tierAt] ?? '').trim() || undefined,
      scope: [...scopes],
      verifiers,
      waiver: waiverFrom(row[waiverAt]),
    })
  }

  const changedPathsByCommit: Record<string, string[]> = {}
  for (const record of evidence) {
    if (record.commit === '' || record.commit in changedPathsByCommit) continue
    changedPathsByCommit[record.commit] = changedPathsSince(repoPath, record.commit)
  }

  const rows = resolve({
    claims,
    evidence,
    head,
    changedPaths: [],
    changedPathsByCommit,
  })

  return { head, rows }
}
