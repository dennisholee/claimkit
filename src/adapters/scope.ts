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
