/**
 * Minimal reader for the `acceptance-evidence.yaml` subset used by the
 * EventAggregator project: nested mappings plus a list of `kind`/`target` items.
 * Not a general YAML parser.
 */
export interface YamlEvidenceItem {
  kind: string
  target: string
  reference?: string
}

export interface YamlClaim {
  owner?: string
  tier?: string
  coverage_status?: string
  decision?: string
  evidence: YamlEvidenceItem[]
}

export interface EvidenceYaml {
  acs: Record<string, YamlClaim>
}

function setClaimField(claim: YamlClaim, key: string, value: string): void {
  if (key === 'owner') claim.owner = value
  else if (key === 'tier') claim.tier = value
  else if (key === 'coverage_status') claim.coverage_status = value
  else if (key === 'decision') claim.decision = value
}

function setItemField(item: YamlEvidenceItem, key: string, value: string): void {
  if (key === 'kind') item.kind = value
  else if (key === 'target') item.target = value
  else if (key === 'reference') item.reference = value
}

export function parseEvidenceYaml(text: string): EvidenceYaml {
  const acs: Record<string, YamlClaim> = {}
  let claim: YamlClaim | null = null
  let item: YamlEvidenceItem | null = null
  let inEvidence = false

  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '')
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue

    const indent = line.length - line.trimStart().length

    if (indent === 0) {
      claim = null
      item = null
      inEvidence = false
      continue
    }

    if (indent === 2 && trimmed.endsWith(':')) {
      claim = { evidence: [] }
      acs[trimmed.slice(0, -1).trim()] = claim
      item = null
      inEvidence = false
      continue
    }

    if (claim === null) continue

    if (trimmed.startsWith('- ')) {
      item = { kind: '', target: '' }
      claim.evidence.push(item)
      const rest = trimmed.slice(2)
      const split = rest.indexOf(':')
      if (split > 0) {
        setItemField(item, rest.slice(0, split).trim(), rest.slice(split + 1).trim())
      }
      continue
    }

    if (trimmed === 'evidence:') {
      inEvidence = true
      item = null
      continue
    }

    const split = trimmed.indexOf(':')
    if (split < 0) continue
    const key = trimmed.slice(0, split).trim()
    const value = trimmed.slice(split + 1).trim()

    if (inEvidence && item !== null) {
      setItemField(item, key, value)
    } else {
      inEvidence = false
      setClaimField(claim, key, value)
    }
  }

  return { acs }
}
