/**
 * claimkit DSH plugin: exposes `claimkit verify` as a Host tool.
 *
 * The plugin holds no verification logic. It runs this repository's CLI with
 * the running Node binary and shapes the JSON result into a tool response, so
 * the agent can ask whether a claim is still evidenced without shelling out.
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineTool } from '@deepseek-ai/dsh-tools'

import { requireAbsoluteRepo } from './paths.js'

export const name = 'claimkit'
export const inject = ['tools']

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CLI = join(ROOT, 'src', 'cli', 'verify.ts')

const FAILING = new Set(['STALE', 'MISSING', 'UNVERIFIABLE'])

/** Run the CLI and capture its JSON output. */
function runVerify(argv) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...argv], {
      cwd: ROOT,
      timeout: 120_000,
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, stderr }))
  })
}

export function apply(ctx) {
  ctx.effect(function* registerClaimkitTool() {
    yield ctx.tools.register(
      defineTool({
        name: 'claimkit_verify',
        description:
          'Compute closed-world verdicts for a repository whose acceptance claims are bound to recorded evidence. Returns PASS, STALE, MISSING, UNVERIFIABLE, or WAIVED per claim. STALE means a scoped path changed since the evidence was recorded; MISSING means no recorded evidence satisfies the claim; UNVERIFIABLE means the evidence came from a dirty tree. Call it before claiming work is complete, and when a verdict is STALE or MISSING, report the verdict rather than asserting completion.',
        parameters: {
          repo: {
            type: 'string',
            required: true,
            description:
              'Absolute path to the repository root. It must contain docs/team/event-correlation-aggregation/acceptance-matrix.csv and acceptance-evidence.yaml.',
          },
          tier: {
            type: 'string',
            enum: ['all', 'build', 'release', 'non-matrix'],
            description:
              'Restrict the report to one tier recorded in the acceptance matrix. Defaults to all.',
          },
          scope: {
            type: 'string',
            enum: ['module', 'package'],
            description:
              'How far a source change invalidates a claim. `module` is coarse and conservative; `package` is tighter and can pass a claim whose module changed outside the tested package. Defaults to module.',
          },
        },
        output: {
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              head: { type: 'string', required: true },
              total: { type: 'number', required: true },
              verdicts: {
                type: 'object',
                required: true,
                additionalProperties: true,
                properties: {
                  PASS: { type: 'number' },
                  STALE: { type: 'number' },
                  MISSING: { type: 'number' },
                  UNVERIFIABLE: { type: 'number' },
                  WAIVED: { type: 'number' },
                },
              },
              failing: {
                type: 'array',
                required: true,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    claim: { type: 'string', required: true },
                    verdict: { type: 'string', required: true },
                    reason: { type: 'string', required: true },
                  },
                },
              },
            },
          },
          render: (_args, value) => {
            const counts = Object.entries(value.verdicts)
              .filter(([, count]) => count > 0)
              .map(([verdict, count]) => `${verdict}=${count}`)
              .join('  ')
            const lines = [
              `claimkit: ${value.total} claims at ${value.head} — ${counts || 'no claims'}`,
            ]
            for (const row of value.failing) {
              lines.push(`  ${row.claim}  ${row.verdict}  ${row.reason}`)
            }
            if (value.failing.length > 0) {
              lines.push('Report these verdicts as unproven; do not claim completion for them.')
            }
            return [{ type: 'text', text: lines.join('\n') }]
          },
        },
        async execute(args, exec) {
          exec.signal.throwIfAborted()

          const repo = requireAbsoluteRepo(args.repo)
          const argv = ['--repo', repo, '--json']
          if (args.tier !== undefined) argv.push('--tier', args.tier)
          if (args.scope !== undefined) argv.push('--scope', args.scope)

          const result = await runVerify(argv)
          if (result.stdout.trim() === '') {
            throw new Error(
              `claimkit verify produced no output (exit ${result.code}): ${result.stderr.trim().slice(0, 400)}`,
            )
          }

          let parsed
          try {
            parsed = JSON.parse(result.stdout)
          } catch {
            throw new Error(`claimkit verify returned unparseable output: ${result.stdout.slice(0, 400)}`)
          }

          const verdicts = {}
          const failing = []
          for (const row of parsed.rows) {
            verdicts[row.verdict] = (verdicts[row.verdict] ?? 0) + 1
            if (FAILING.has(row.verdict) && failing.length < 20) {
              failing.push({ claim: row.claim, verdict: row.verdict, reason: row.reason })
            }
          }

          return {
            head: String(parsed.head ?? ''),
            total: parsed.rows.length,
            verdicts,
            failing,
          }
        },
      }),
    )
  }, 'claimkit.register')
}
