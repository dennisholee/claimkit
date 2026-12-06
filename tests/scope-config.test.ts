import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { verifyRepo } from '../src/adapters/project.ts'
import { loadScopeConfig, scopeOverride } from '../src/adapters/scope-config.ts'

const FIXTURE = fileURLToPath(new URL('./fixtures/project/', import.meta.url))

function git(dir: string, args: string[]): string {
  return spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).stdout.trim()
}

function fixtureRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'claimkit-scope-'))
  cpSync(FIXTURE, dir, { recursive: true })
  git(dir, ['init', '-q', '-b', 'main'])
  git(dir, ['add', '-A'])
  git(dir, ['-c', 'user.email=f@example.com', '-c', 'user.name=f', 'commit', '-qm', 'fixture'])
  return dir
}

function externalBundle(commit: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'claimkit-scope-ev-'))
  const bundle = join(dir, 'gate')
  mkdirSync(bundle, { recursive: true })
  writeFileSync(
    join(bundle, 'index.json'),
    JSON.stringify({
      commit,
      dirty: false,
      generated_at: '2026-12-06T00:00:00Z',
      steps: [{ step: 'unit', result: 'PASS' }],
    }),
  )
  return dir
}

test('a missing scope config yields empty overrides', () => {
  const repo = fixtureRepo()
  const config = loadScopeConfig(repo)
  assert.deepEqual(config, { targets: {}, claims: {} })
  assert.equal(scopeOverride(config, 'AC-T-01', 'any'), undefined)
})

test('claim overrides take precedence over target overrides', () => {
  const repo = fixtureRepo()
  mkdirSync(join(repo, '.claimkit'), { recursive: true })
  writeFileSync(
    join(repo, '.claimkit', 'scope.json'),
    JSON.stringify({
      targets: { T1: ['docs'] },
      claims: { 'AC-T-01': ['services'] },
    }),
  )

  const config = loadScopeConfig(repo)
  assert.deepEqual(config.targets['T1'], ['docs'])
  assert.deepEqual(scopeOverride(config, 'AC-T-01', 'T1'), ['services'])
  assert.deepEqual(scopeOverride(config, 'AC-OTHER', 'T1'), ['docs'])
})

test('an override changes the verdict for a claim whose scope is not derivable', () => {
  const repo = fixtureRepo()
  mkdirSync(join(repo, '.claimkit'), { recursive: true })
  writeFileSync(
    join(repo, '.claimkit', 'scope.json'),
    JSON.stringify({
      targets: { 'com.eventhub.aggregation.domain.FixtureTest': ['docs'] },
    }),
  )
  const evidence = externalBundle(git(repo, ['rev-parse', '--short', 'HEAD']))

  // Nothing under docs has changed since the evidence commit.
  assert.equal(verifyRepo(repo, 'package', [evidence]).rows[0]?.verdict, 'PASS')

  // A change inside the override scope invalidates the claim.
  writeFileSync(join(repo, 'docs', 'team', 'note.md'), 'changed\n')
  git(repo, ['add', '-A'])
  git(repo, ['-c', 'user.email=f@example.com', '-c', 'user.name=f', 'commit', '-qm', 'docs'])
  assert.equal(verifyRepo(repo, 'package', [evidence]).rows[0]?.verdict, 'STALE')
})
