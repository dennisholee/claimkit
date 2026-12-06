#!/usr/bin/env node
/**
 * claimkit verify — compute verdicts for a claim manifest.
 *
 * Exit code is 1 when any claim is STALE, MISSING, or UNVERIFIABLE, so the
 * command can gate a pipeline without parsing output.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { resolve } from '../core/resolver.ts'
import type { Claim, EvidenceRecord, Verdict } from '../core/model.ts'

interface Manifest {
  head: string
  changedPaths: string[]
  claims: Claim[]
  evidence: EvidenceRecord[]
}

const FAILING: ReadonlySet<Verdict> = new Set(['STALE', 'MISSING', 'UNVERIFIABLE'])

function usage(): string {
  return [
    'Usage: claimkit verify --manifest <path> [--json]',
    '',
    'Reads a claim manifest:',
    '  { "head", "changedPaths", "claims", "evidence" }',
    '',
    'Exit code 1 when any claim is STALE, MISSING, or UNVERIFIABLE.',
  ].join('\n')
}

function main(): number {
  const { values } = parseArgs({
    options: {
      manifest: { type: 'string', short: 'm' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  if (values.help === true || values.manifest === undefined) {
    process.stdout.write(`${usage()}\n`)
    return values.help === true ? 0 : 2
  }

  const manifest = JSON.parse(readFileSync(values.manifest, 'utf8')) as Manifest
  const rows = resolve({
    claims: manifest.claims,
    evidence: manifest.evidence,
    head: manifest.head,
    changedPaths: manifest.changedPaths,
  })

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify({ head: manifest.head, rows }, null, 2)}\n`)
  } else {
    const header = ['CLAIM', 'VERDICT', 'EVIDENCE', 'REASON']
    const body = rows.map((row) => [
      row.claim,
      row.verdict,
      row.evidence ?? '-',
      row.reason,
    ])
    const widths = header.map((title, index) =>
      Math.max(title.length, ...body.map((cells) => (cells[index] ?? '').length)),
    )
    const line = (cells: string[]): string =>
      cells.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join('  ').trimEnd()

    process.stdout.write(`${line(header)}\n`)
    for (const cells of body) process.stdout.write(`${line(cells)}\n`)
  }

  return rows.some((row) => FAILING.has(row.verdict)) ? 1 : 0
}

process.exitCode = main()
