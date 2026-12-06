/** Read `evidence/<bundle>/index.json` records into core evidence. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { EvidenceRecord, EvidenceStep } from '../core/model.ts'

interface RawBundle {
  commit?: unknown
  dirty?: unknown
  result?: unknown
  generated_at?: unknown
  steps?: unknown
}

function toSteps(value: unknown): EvidenceStep[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry: unknown): EvidenceStep[] => {
    if (typeof entry !== 'object' || entry === null) return []
    const record = entry as Record<string, unknown>
    const step = typeof record.step === 'string' ? record.step : ''
    if (step === '') return []
    return [
      {
        step,
        result: record.result === 'PASS' ? 'PASS' : 'FAIL',
        duration_s: typeof record.duration_s === 'number' ? record.duration_s : undefined,
      },
    ]
  })
}

/** Load every evidence bundle under `directory`; missing directory yields none. */
export function loadEvidenceBundles(directory: string): EvidenceRecord[] {
  if (!existsSync(directory)) return []

  const records: EvidenceRecord[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(directory, entry.name, 'index.json')
    if (!existsSync(file)) continue

    const raw = JSON.parse(readFileSync(file, 'utf8')) as RawBundle
    records.push({
      id: entry.name,
      commit: typeof raw.commit === 'string' ? raw.commit : '',
      dirty: raw.dirty === true,
      result: typeof raw.result === 'string' ? raw.result : undefined,
      steps: toSteps(raw.steps),
      producedAt: typeof raw.generated_at === 'string' ? raw.generated_at : undefined,
    })
  }
  return records
}
