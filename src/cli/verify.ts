#!/usr/bin/env node
/**
 * claimkit verify — compute verdicts for a claim manifest or a real repository.
 *
 * Exit code is 1 when any claim is STALE, MISSING, or UNVERIFIABLE, so the
 * command can gate a pipeline without parsing output.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { resolve } from '../core/resolver.ts'
import type { Claim, EvidenceRecord, Verdict, VerdictRow } from '../core/model.ts'
import { verifyRepo } from '../adapters/project.ts'

interface Manifest {
  head: string
  changedPaths: string[]
  claims: Claim[]
  evidence: EvidenceRecord[]
}

const FAILING: ReadonlySet<Verdict> = new Set(['STALE', 'MISSING', 'UNVERIFIABLE'])

function usage(): string {
  return [
    'Usage:',
    '  claimkit verify --repo <path>            verify a repository',
    '  claimkit verify --manifest <path>        verify a manifest file',
    '',
    'Options:',
    '  -r, --repo <path>        repository root',
    '  -m, --manifest <path>    manifest JSON: { head, changedPaths, claims, evidence }',
    '      --evidence-dir <p>   extra evidence bundle directory (repeatable), e.g. a gate run',
    '      --scope <mode>       module (default, conservative) or package (tighter)',
    '      --tier <name>        all (default), build, release, or non-matrix',
    '      --json               emit JSON instead of a table',
    '      --summary            print verdict counts after the table',
    '  -h, --help               show this help',
    '',
    'Exit code 1 when any claim is STALE, MISSING, or UNVERIFIABLE.',
  ].join('\n')
}

function printTable(rows: readonly VerdictRow[]): void {
  const header = ['CLAIM', 'VERDICT', 'EVIDENCE', 'REASON']
  const body = rows.map((row) => [row.claim, row.verdict, row.evidence ?? '-', row.reason])
  const widths = header.map((title, index) =>
    Math.max(title.length, ...body.map((cells) => (cells[index] ?? '').length)),
  )
  const line = (cells: string[]): string =>
    cells.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join('  ').trimEnd()

  process.stdout.write(`${line(header)}\n`)
  for (const cells of body) process.stdout.write(`${line(cells)}\n`)
}

function tally(rows: readonly VerdictRow[]): string {
  const counts = new Map<Verdict, number>()
  for (const row of rows) counts.set(row.verdict, (counts.get(row.verdict) ?? 0) + 1)
  const order: Verdict[] = ['PASS', 'STALE', 'MISSING', 'UNVERIFIABLE', 'WAIVED']
  return order
    .filter((verdict) => counts.has(verdict))
    .map((verdict) => `${verdict}=${counts.get(verdict) ?? 0}`)
    .join('  ')
}

function printSummary(rows: readonly VerdictRow[]): void {
  process.stdout.write(`\n${rows.length} claims: ${tally(rows)}\n`)

  const tiers = new Map<string, VerdictRow[]>()
  for (const row of rows) {
    const key = row.tier ?? '(no tier)'
    tiers.set(key, [...(tiers.get(key) ?? []), row])
  }
  if (tiers.size > 1) {
    for (const [tier, group] of [...tiers].sort()) {
      process.stdout.write(`  ${tier.padEnd(12)} ${group.length} claims: ${tally(group)}\n`)
    }
  }
}

function main(): number {
  const { values } = parseArgs({
    options: {
      repo: { type: 'string', short: 'r' },
      manifest: { type: 'string', short: 'm' },
      scope: { type: 'string', default: 'module' },
      tier: { type: 'string', default: 'all' },
      'evidence-dir': { type: 'string', multiple: true },
      json: { type: 'boolean', default: false },
      summary: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  if (values.help === true) {
    process.stdout.write(`${usage()}\n`)
    return 0
  }
  if (values.repo === undefined && values.manifest === undefined) {
    process.stderr.write(`${usage()}\n`)
    return 2
  }

  let head = ''
  let rows: VerdictRow[]

  if (values.repo !== undefined) {
    const policy = values.scope === 'package' ? 'package' : 'module'
    const report = verifyRepo(values.repo, policy, values['evidence-dir'] ?? [])
    head = report.head
    rows = report.rows
  } else {
    const manifest = JSON.parse(readFileSync(values.manifest as string, 'utf8')) as Manifest
    head = manifest.head
    rows = resolve({
      claims: manifest.claims,
      evidence: manifest.evidence,
      head: manifest.head,
      changedPaths: manifest.changedPaths,
    })
  }

  if (values.tier !== undefined && values.tier !== 'all') {
    rows = rows.filter((row) => row.tier === values.tier)
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify({ head, rows }, null, 2)}\n`)
  } else {
    printTable(rows)
    if (values.summary === true) printSummary(rows)
  }

  return rows.some((row) => FAILING.has(row.verdict)) ? 1 : 0
}

process.exitCode = main()
