import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { verifyRepo } from '../src/adapters/project.ts'

const FIXTURE = fileURLToPath(new URL('./fixtures/project/', import.meta.url))

function fixtureRepo(): { dir: string; head: string } {
  const dir = mkdtempSync(join(tmpdir(), 'claimkit-ext-'))
  cpSync(FIXTURE, dir, { recursive: true })
  spawnSync('git', ['-C', dir, 'init', '-q', '-b', 'main'])
  spawnSync('git', ['-C', dir, 'add', '-A'])
  spawnSync('git', [
    '-C', dir, '-c', 'user.email=fixture@example.com', '-c', 'user.name=fixture',
    'commit', '-qm', 'fixture',
  ])
  const head = spawnSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' })
    .stdout.trim()
  return { dir, head }
}

/** Write a gate-style bundle into an external evidence directory. */
function externalBundle(dir: string, commit: string): string {
  const bundle = join(dir, '2026-12-06_local-gate')
  mkdirSync(bundle, { recursive: true })
  writeFileSync(
    join(bundle, 'index.json'),
    JSON.stringify({
      commit,
      dirty: false,
      generated_at: '2026-12-06T00:00:00Z',
      result: 'SUMMARY passed=1 failed=0 steps=1 total=120s',
      steps: [{ step: 'unit', result: 'PASS', duration_s: 120 }],
    }),
  )
  return dir
}

test('evidence from an external directory satisfies a claim without being committed', () => {
  const { dir, head } = fixtureRepo()
  const external = externalBundle(mkdtempSync(join(tmpdir(), 'claimkit-ev-')), head)

  const before = verifyRepo(dir, 'package')
  assert.equal(before.rows[0]?.verdict, 'MISSING')

  const after = verifyRepo(dir, 'package', [external])
  assert.equal(after.rows[0]?.verdict, 'PASS')
})
