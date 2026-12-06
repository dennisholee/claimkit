/**
 * Verdict computation. Pure: no filesystem, no git, no network.
 */
import type {
  Claim,
  EvidenceRecord,
  VerdictRow,
  Verifier,
  Waiver,
} from './model.ts'

export interface ResolveInput {
  claims: readonly Claim[]
  evidence: readonly EvidenceRecord[]
  /** Current commit under evaluation. */
  head: string
  /** Repo-relative paths changed since the evidence commits. */
  changedPaths: readonly string[]
  /** Paths changed since each evidence commit; overrides `changedPaths`. */
  changedPathsByCommit?: Readonly<Record<string, readonly string[]>>
  /** Clock override for waiver expiry. */
  now?: Date
}

/** A waiver still applies only while its expiry is in the future. */
function isActive(waiver: Waiver | undefined, now: Date): waiver is Waiver {
  return waiver !== undefined && Date.parse(waiver.expiresAt) > now.getTime()
}

/** Whether one evidence record satisfies one verifier. */
function stepSatisfies(verifier: Verifier, record: EvidenceRecord): boolean {
  if (verifier.kind === 'manual') return false
  return record.steps.some(
    (step) => step.step === verifier.target && step.result === 'PASS',
  )
}

/** Union of claim-level and verifier-level path scopes. */
function scopesOf(claim: Claim): string[] {
  const prefixes = new Set<string>(claim.scope ?? [])
  for (const verifier of claim.verifiers) {
    for (const prefix of verifier.scope ?? []) prefixes.add(prefix)
  }
  return [...prefixes]
}

/** Segment-aware prefix test so `a/b` does not match `a/bc`. */
function withinScope(path: string, scopes: readonly string[]): boolean {
  return scopes.some((prefix) => {
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
    return path === base || path.startsWith(`${base}/`)
  })
}

/** Most recently produced record; ties keep input order. */
function newest(records: readonly EvidenceRecord[]): EvidenceRecord {
  const time = (record: EvidenceRecord): number => {
    const parsed = record.producedAt === undefined ? Number.NaN : Date.parse(record.producedAt)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  let best = records[0]!
  for (const record of records) {
    if (time(record) >= time(best)) best = record
  }
  return best
}

/**
 * Compute one closed-world verdict per claim.
 *
 * Absence of evidence is `MISSING`; a dirty tree is `UNVERIFIABLE`; a change
 * inside the claim's scope makes stale evidence `STALE`.
 */
export function resolve(input: ResolveInput): VerdictRow[] {
  const now = input.now ?? new Date()

  const rows = input.claims.map((claim): VerdictRow => {
    const waiver = claim.waiver
    if (isActive(waiver, now)) {
      return {
        claim: claim.id,
        verdict: 'WAIVED',
        reason: `waived by ${waiver.owner} until ${waiver.expiresAt} (${waiver.decision})`,
      }
    }

    const candidates = input.evidence.filter((record) =>
      claim.verifiers.some((verifier) => stepSatisfies(verifier, record)),
    )
    if (candidates.length === 0) {
      return {
        claim: claim.id,
        verdict: 'MISSING',
        reason: 'no recorded evidence satisfies any verifier',
      }
    }

    const best = newest(candidates)
    if (best.dirty) {
      return {
        claim: claim.id,
        verdict: 'UNVERIFIABLE',
        reason: 'evidence recorded from a dirty tree',
        evidence: best.id,
      }
    }

    const scopes = scopesOf(claim)
    if (scopes.length === 0) {
      return best.commit === input.head
        ? {
            claim: claim.id,
            verdict: 'PASS',
            reason: 'evidence at HEAD',
            evidence: best.id,
          }
        : {
            claim: claim.id,
            verdict: 'STALE',
            reason: 'no scope declared and evidence predates HEAD',
            evidence: best.id,
          }
    }

    const touched = (input.changedPathsByCommit?.[best.commit] ?? input.changedPaths).filter(
      (path) => withinScope(path, scopes),
    )
    if (touched.length > 0) {
      return {
        claim: claim.id,
        verdict: 'STALE',
        reason: `${touched.length} scoped path(s) changed since ${best.commit}`,
        evidence: best.id,
      }
    }

    return {
      claim: claim.id,
      verdict: 'PASS',
      reason: `no scoped changes since ${best.commit}`,
      evidence: best.id,
    }
  })

  return rows.map((row, index) => {
    const tier = input.claims[index]?.tier
    return tier === undefined ? row : { ...row, tier }
  })
}
