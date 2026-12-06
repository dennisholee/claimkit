import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolve } from '../src/core/resolver.ts'
import { loadBundle } from './fixtures/load.ts'

test('verdict rows carry the claim tier so callers can report per tier', () => {
  const rows = resolve({
    claims: [
      {
        id: 'AC-C1-01',
        tier: 'release',
        verifiers: [{ kind: 'manual', target: 'D30' }],
      },
    ],
    evidence: [loadBundle('clean')],
    head: 'bbb',
    changedPaths: [],
  })

  assert.equal(rows[0]?.tier, 'release')
})
