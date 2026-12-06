/**
 * Map a verifier target from a repository's own vocabulary onto a module
 * directory. Pure string logic; callers decide whether the module exists.
 */
const JAVA_PREFIX = 'com.eventhub.aggregation.'

export function moduleForTarget(target: string): string | null {
  if (!target.startsWith(JAVA_PREFIX)) return null
  const segment = target.slice(JAVA_PREFIX.length).split('.')[0]
  if (segment === undefined || segment === '') return null
  return `aggregation-${segment}`
}

export interface TargetLocation {
  /** Module directory name, e.g. `aggregation-domain`. */
  module: string
  /** Package path with slashes, e.g. `com/eventhub/aggregation/domain`. */
  pkg: string
}

/**
 * Split a fully qualified test class into its module and package path.
 * Returns `null` for targets that are not Java classes.
 */
export function packageForTarget(target: string): TargetLocation | null {
  if (!target.startsWith(JAVA_PREFIX)) return null
  const parts = target.split('.')
  if (parts.length < 5) return null
  const segment = parts[3]
  if (segment === undefined || segment === '') return null
  return {
    module: `aggregation-${segment}`,
    pkg: parts.slice(0, -1).join('/'),
  }
}
