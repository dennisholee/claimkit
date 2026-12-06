import assert from 'node:assert/strict'
import { test } from 'node:test'

import { requireAbsoluteRepo } from '../plugin/paths.js'

test('absolute repo paths pass through unchanged', () => {
  assert.equal(requireAbsoluteRepo('/Users/dennislee/Devs/EventAggregatorWS'), '/Users/dennislee/Devs/EventAggregatorWS')
})

test('a relative repo path is rejected with an actionable message', () => {
  assert.throws(
    () => requireAbsoluteRepo('.'),
    /absolute path/,
  )
})

test('an empty repo path is rejected', () => {
  assert.throws(() => requireAbsoluteRepo('   '), /repo is required/)
})
