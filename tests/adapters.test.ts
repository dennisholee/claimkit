import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseCsv } from '../src/adapters/csv.ts'
import { parseEvidenceYaml } from '../src/adapters/evidence-yaml.ts'
import { moduleForTarget } from '../src/adapters/scope.ts'
import { toVerifier } from '../src/adapters/project.ts'

test('csv keeps commas and quotes inside quoted fields', () => {
  const rows = parseCsv('A,B\nAC-1,"key is tenantId, not raw",ok\n')
  assert.equal(rows.length, 2)
  assert.equal(rows[1]?.[1], 'key is tenantId, not raw')
  assert.equal(rows[1]?.[2], 'ok')
})

test('csv unescapes doubled quotes', () => {
  const rows = parseCsv('A\n"say ""hi"""\n')
  assert.equal(rows[1]?.[0], 'say "hi"')
})

test('yaml reader returns claims with their evidence items', () => {
  const yaml = [
    'schema: acceptance-evidence/v1',
    '',
    'acs:',
    '  AC-C1-01:',
    '    owner: lead + owner',
    '    tier: release',
    '    coverage_status: RELEASE_GATED',
    '    decision: D30',
    '    evidence:',
    '      - kind: release-run',
    '        target: D30',
    '  AC-C1-02:',
    '    owner: test-automation',
    '    tier: build',
    '    coverage_status: NOT_RECORDED',
    '    evidence:',
    '      - kind: junit',
    '        target: com.eventhub.aggregation.domain.CorrelationKeyTest',
    '      - kind: e2e',
    '        target: claim',
    '',
  ].join('\n')

  const parsed = parseEvidenceYaml(yaml)
  assert.deepEqual(Object.keys(parsed.acs), ['AC-C1-01', 'AC-C1-02'])
  assert.equal(parsed.acs['AC-C1-01']?.decision, 'D30')
  assert.equal(parsed.acs['AC-C1-01']?.evidence[0]?.kind, 'release-run')
  assert.equal(parsed.acs['AC-C1-02']?.evidence.length, 2)
  assert.equal(
    parsed.acs['AC-C1-02']?.evidence[1]?.target,
    'claim',
  )
})

test('module scope derives from the Java package segment', () => {
  assert.equal(
    moduleForTarget('com.eventhub.aggregation.domain.CorrelationKeyTest'),
    'aggregation-domain',
  )
  assert.equal(
    moduleForTarget('com.eventhub.aggregation.aggregator.aggregate.AggregationProcessorTest'),
    'aggregation-aggregator',
  )
  assert.equal(moduleForTarget('D30'), null)
})

test('package scope policy narrows to the test package and its main sources', () => {
  const { verifier } = toVerifier(
    'junit',
    'com.eventhub.aggregation.domain.CorrelationKeyTest',
    'package',
  )
  assert.deepEqual(verifier.scope, [
    'services/aggregation/aggregation-domain/src/main/java/com/eventhub/aggregation/domain',
    'services/aggregation/aggregation-domain/src/test/java/com/eventhub/aggregation/domain',
  ])
})

test('module scope policy stays the default and stays coarse', () => {
  const { verifier } = toVerifier('junit', 'com.eventhub.aggregation.domain.CorrelationKeyTest')
  assert.deepEqual(verifier.scope, ['services/aggregation/aggregation-domain'])
})
