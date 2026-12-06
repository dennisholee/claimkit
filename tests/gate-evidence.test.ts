import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/project/', import.meta.url))
const SCRIPT = fileURLToPath(new URL('../integrations/claims-evidence.sh', import.meta.url))

function buildFixtureRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'claimkit-gate-'))
  cpSync(FIXTURE, dir, { recursive: true })
  spawnSync('git', ['-C', dir, 'init', '-q', '-b', 'main'])
  spawnSync('git', ['-C', dir, 'add', '-A'])
  spawnSync('git', [
    '-C', dir, '-c', 'user.email=fixture@example.com', '-c', 'user.name=fixture',
    'commit', '-qm', 'fixture',
  ])
  return dir
}

test('the gate helper writes claim evidence and never fails the gate', () => {
  const repo = buildFixtureRepo()
  const evidence = join(repo, 'evidence-out')

  const run = spawnSync('bash', [SCRIPT, evidence, repo])

  assert.equal(run.status, 0, run.stderr.toString())

  const claims = JSON.parse(readFileSync(join(evidence, 'claims.json'), 'utf8'))
  assert.equal(claims.rows.length, 1)
  assert.equal(claims.rows[0]?.verdict, 'MISSING')
  assert.equal(claims.rows[0]?.claim, 'AC-T-01')

  // The CLI exits 1 for an unproven claim; the helper records that but stays 0.
  assert.equal(readFileSync(join(evidence, 'claims.exit'), 'utf8').trim(), '1')

  const table = readFileSync(join(evidence, 'claims.txt'), 'utf8')
  assert.match(table, /AC-T-01/)
  assert.match(table, /MISSING/)
})
