import { readFileSync } from 'node:fs'

import type { EvidenceRecord } from '../../src/core/model.ts'

/** Load one synthetic evidence bundle from `tests/fixtures/bundles`. */
export function loadBundle(name: string): EvidenceRecord {
  const url = new URL(`./bundles/${name}.json`, import.meta.url)
  return JSON.parse(readFileSync(url, 'utf8')) as EvidenceRecord
}
