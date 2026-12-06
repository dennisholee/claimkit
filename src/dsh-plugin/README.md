# DSH plugin surface (placeholder)

Not implemented yet. This directory is intentionally empty of code.

The plugin will be a thin adapter over `src/core`, delivering three capabilities inside DeepSeek
Harness:

- an `attest_verify`-style tool the agent can call,
- a `/claimkit` human command,
- an event hook that captures gate results (`tools/result`) as evidence.

The plugin must contain no verification logic. See the repository README for the sequencing: core and
CLI first, plugin after the resolver is proven against a real repository.
