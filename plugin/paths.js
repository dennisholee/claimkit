/**
 * Path rules for the DSH plugin, kept dependency-free so they can be unit
 * tested without the Harness runtime.
 */

/**
 * Validate the `repo` tool argument.
 *
 * The plugin runs the CLI with its own working directory, so a relative path
 * would resolve against this repository rather than the caller's session. It is
 * rejected explicitly instead of silently pointing at the wrong tree.
 */
export function requireAbsoluteRepo(repo) {
  const value = typeof repo === 'string' ? repo.trim() : ''
  if (value === '') {
    throw new Error('repo is required: pass the absolute path to the repository root.')
  }
  if (!value.startsWith('/')) {
    throw new Error(
      `repo must be an absolute path; got "${value}". The tool runs the CLI with its own working directory, so a relative path resolves to the claimkit checkout instead of your session. Pass e.g. /Users/<you>/Devs/EventAggregatorWS.`,
    )
  }
  return value
}
