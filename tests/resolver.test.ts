import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolve } from '../src/core/resolver.ts'
import type { Claim } from '../src/core/model.ts'
import { loadBundle } from './fixtures/load.ts'

const clean = loadBundle('clean')
const dirty = loadBundle('dirty')

const claim: Claim = {
  id: 'AC-C1-02',
  scope: ['services/aggregation/aggregation-domain'],
  verifiers: [{ kind: 'junit', target: 'unit' }],
}

const scopedChange = 'services/aggregation/aggregation-domain/src/main/Key.java'
const outsideChange = 'docs/team/event-correlation-aggregation/design.md'

test('STALE when a scoped path changed after the evidence commit', () => {
  const rows = resolve({
    claims: [claim],
    evidence: [clean],
    head: 'bbb',
    changedPaths: [scopedChange],
  })

  assert.equal(rows.length, 1)
  assert.equal(rows[0]?.verdict, 'STALE')
})

test('PASS when changes fall outside every declared scope', () => {
  const rows = resolve({
    claims: [claim],
    evidence: [clean],
    head: 'bbb',
    changedPaths: [outsideChange],
  })

  assert.equal(rows[0]?.verdict, 'PASS')
})

test('PASS when evidence is recorded at HEAD with no changes', () => {
  const rows = resolve({
    claims: [claim],
    evidence: [{ ...clean, commit: 'head-sha' }],
    head: 'head-sha',
    changedPaths: [],
  })

  assert.equal(rows[0]?.verdict, 'PASS')
})

test('MISSING when no recorded evidence satisfies the verifier', () => {
  const rows = resolve({
    claims: [
      {
        id: 'AC-S4-CLOSE-02',
        scope: ['services/aggregation/aggregation-monitor'],
        verifiers: [{ kind: 'e2e', target: 'close' }],
      },
    ],
    evidence: [clean],
    head: 'head-sha',
    changedPaths: [],
  })

  assert.equal(rows[0]?.verdict, 'MISSING')
})

test('UNVERIFIABLE when the matching evidence came from a dirty tree', () => {
  const rows = resolve({
    claims: [
      {
        id: 'AC-S3-PUB-01',
        scope: ['services/aggregation/aggregation-publisher'],
        verifiers: [{ kind: 'gate', target: 'e2e' }],
      },
    ],
    evidence: [dirty],
    head: 'head-sha',
    changedPaths: [],
  })

  assert.equal(rows[0]?.verdict, 'UNVERIFIABLE')
})

test('WAIVED while the waiver has not expired', () => {
  const rows = resolve({
    claims: [
      {
        ...claim,
        waiver: {
          owner: 'd.lee',
          reason: 'chaos proof needs a cluster',
          decision: 'D132',
          expiresAt: '2999-01-01T00:00:00Z',
        },
      },
    ],
    evidence: [],
    head: 'head-sha',
    changedPaths: [scopedChange],
    now: new Date('2026-12-06T00:00:00Z'),
  })

  assert.equal(rows[0]?.verdict, 'WAIVED')
})

test('an expired waiver no longer suppresses the verdict', () => {
  const rows = resolve({
    claims: [
      {
        ...claim,
        waiver: {
          owner: 'd.lee',
          reason: 'temporary',
          decision: 'D132',
          expiresAt: '2026-01-01T00:00:00Z',
        },
      },
    ],
    evidence: [clean],
    head: 'bbb',
    changedPaths: [scopedChange],
    now: new Date('2026-12-06T00:00:00Z'),
  })

  assert.equal(rows[0]?.verdict, 'STALE')
})

test('STALE conservatively when no scope is declared and evidence predates HEAD', () => {
  const rows = resolve({
    claims: [{ id: 'D137', verifiers: [{ kind: 'gate', target: 'e2e' }] }],
    evidence: [clean],
    head: 'bbb',
    changedPaths: [],
  })

  assert.equal(rows[0]?.verdict, 'STALE')
})
