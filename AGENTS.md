# Working rules

## Test-first

Any change in behaviour is test-first:

1. **RED.** Add the smallest test that describes the behaviour, run it, and show the failure. The
   failure must be your assertion — not an import error, type error, or fixture error.
2. **GREEN.** Make the minimum change that passes. Run it and show the pass.
3. **REFACTOR.** Clean up while green; run the tests again.

The primary rule for this repo went RED then GREEN. Later cases in the same suite are
characterization tests of an already-implemented resolver; if one fails, treat it as a defect, not as
a reason to weaken it.

## Verification

Never report a change as done without the command and its output.

```bash
node --test
```

No runtime dependencies: Node 22.18+ runs TypeScript natively and provides the test runner. Do not
add a build step or a test framework. `typescript` and `@types/node` are devDependencies used only by
`npm run typecheck`; the test suite must stay runnable without `npm install`.

## Boundaries

- `src/core` stays pure: no filesystem, git, network, or environment access. I/O belongs in callers.
- Verdicts are closed-world. Never turn an unrecorded or unverifiable claim into `PASS`.
- `UNVERIFIABLE` and `MISSING` are first-class outcomes, not errors to be smoothed away.
- Exit code 1 means "a claim could not be proven", not "the tool crashed".
