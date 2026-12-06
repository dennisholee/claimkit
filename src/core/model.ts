/**
 * Core vocabulary for claim verification.
 *
 * Five verdict states, closed-world: absence of evidence is a state, never a pass.
 */
export type Verdict = 'PASS' | 'STALE' | 'MISSING' | 'UNVERIFIABLE' | 'WAIVED'

/** How a claim is decided. The verifier names the evidence, never the meaning. */
export interface Verifier {
  /** Evidence family this verifier reads. */
  kind: 'junit' | 'gate' | 'e2e' | 'manual'
  /** Step name, test target, or case name that must appear in the evidence. */
  target: string
  /** Repo-relative path prefixes this verifier is sensitive to. */
  scope?: string[]
}

/** A deliberate, time-boxed exception. Never silent. */
export interface Waiver {
  owner: string
  reason: string
  /** Decision record this waiver cites, e.g. "D132". */
  decision: string
  /** ISO-8601 instant after which the waiver no longer applies. */
  expiresAt: string
}

/** An assertion about work. */
export interface Claim {
  id: string
  statement?: string
  /** Reporting tier, e.g. `build` or `release`. Does not affect the verdict. */
  tier?: string
  /** Repo-relative path prefixes; a change inside one invalidates the claim. */
  scope?: string[]
  verifiers: Verifier[]
  waiver?: Waiver
}

export interface EvidenceStep {
  step: string
  result: 'PASS' | 'FAIL'
  duration_s?: number
}

/** One recorded run, bound to a commit and tree state. */
export interface EvidenceRecord {
  /** Stable id, usually the evidence bundle directory name. */
  id: string
  commit: string
  dirty: boolean
  result?: string
  steps: EvidenceStep[]
  producedAt?: string
}

export interface VerdictRow {
  claim: string
  verdict: Verdict
  reason: string
  evidence?: string
  /** Copied from the claim so callers can group without re-reading input. */
  tier?: string
}
