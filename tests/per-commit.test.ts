import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolve } from '../src/core/resolver.ts'
import { loadBundle } from './fixtures/load.ts'

const claim = {
  id: 'AC-C1-02',
  scope: ['services/aggregation/aggregation-domain'],
  verifiers: [{ kind: 'junit' as const, target: 'unit' }],
}

test('per-commit changed paths take precedence over the shared list', () => {
  const old = { ...loadBundle('clean'), id: 'old', commit: 'aaa', producedAt: '2026-11-01T00:00:00Z' }
  const fresh = { ...loadBundle('clean'), id: 'fresh', commit: 'bbb', producedAt: '2026-12-01T00:00:00Z' }

  const rows = resolve({
    claims: [claim],
    evidence: [old, fresh],
    head: 'ccc',
    changedPaths: ['services/aggregation/aggregation-domain/src/main/Key.java'],
    changedPathsByCommit: {
      aaa: ['services/aggregation/aggregation-domain/src/main/Key.java'],
      bbb: ['docs/readme.md'],
    },
  })

  assert.equal(rows[0]?.evidence, 'fresh')
  assert.equal(rows[0]?.verdict, 'PASS')
})
