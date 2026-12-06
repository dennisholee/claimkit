# claimkit

Verification ledger for agent-produced work: **bind claims to recorded evidence and compute a verdict.**

Every agent reports "done". claimkit makes that a checkable statement instead of a greeting.

```text
CLAIM            VERDICT       EVIDENCE                 REASON
AC-C1-02         PASS          2026-11-28_local-gate    no scoped changes since 8b2ebd1
AC-MT-M4-O7-02   STALE         2026-11-28_local-gate    1 scoped path(s) changed since 8b2ebd1
AC-S4-CLOSE-02   MISSING       -                        no recorded evidence satisfies any verifier
```

## Closed-world verdicts

| Verdict | Meaning |
|---|---|
| `PASS` | Required evidence present, fresh, in scope for this commit |
| `STALE` | Evidence exists but a scoped path changed since it was recorded |
| `MISSING` | A required evidence target was never recorded |
| `UNVERIFIABLE` | The matching evidence came from a dirty tree |
| `WAIVED` | A time-boxed exception with an owner, reason, and cited decision |

Absence of evidence is a state, never a pass.

## Scope-aware freshness

A commit moving is not automatically a problem. A claim declares path `scope`; evidence stays valid as long as **no path inside that scope changed** since the evidence commit. Docs churn does not invalidate an identity claim. A source change in the covered module does.

A claim with no declared scope is treated conservatively: evidence predating `HEAD` is `STALE`.

### Scope policy

`--scope module` (default) invalidates a claim when anything in its module changed. It is coarse and
conservative: it can produce false `STALE`.

`--scope package` narrows to the test class's own package under `src/main/java` and `src/test/java`.
It is tighter and can produce a false `PASS` when the change is in a dependency outside the package.
Choose it only when you accept that trade-off.

Measured on one Java repository with the same evidence: module scope gave `PASS=1 STALE=51`, package
scope gave `PASS=20 STALE=32`. The 19-verdict difference is the concrete cost of the coarse rule.

### Tiers

Claims carry the tier recorded in the source matrix (`build`, `release`, `non-matrix`). The tier
never affects a verdict; it only groups the report so an expected gap does not drown the real one.

```text
80 claims: PASS=20  STALE=32  MISSING=25  WAIVED=3
  build        47 claims: PASS=19  STALE=21  MISSING=4   WAIVED=3
  non-matrix   13 claims: STALE=9   MISSING=4
  release      20 claims: PASS=1   STALE=2   MISSING=17
```

`--tier build` prints only the build tier. Release claims are `MISSING` because no release-run
evidence is recorded in the repository, which is a fact about the evidence corpus rather than a
defect in the tool.

### Checking a fresh gate without committing its evidence

A gate writes its bundle to a temporary directory. Point claimkit at it instead of waiting for the
bundle to be committed:

```bash
scripts/ci/local-gate.sh --quick --evidence-dir /tmp/gate-$$
node /path/to/claimkit/src/cli/verify.ts \
  --repo . --evidence-dir /tmp/gate-$$ --scope package --summary
```

Run that after a full gate at `HEAD` and every claim should read `PASS` or `WAIVED`. Anything else is
a genuine finding: either the evidence is stale or the resolver's scope is wrong.

### Supplying scope for claims that cannot derive it

Some targets have no derivable path scope: an end-to-end case named `f2b` covers several modules, and
the adapter can only see its name. Add `<repo>/.claimkit/scope.json` to supply the mapping:

```json
{
  "targets": {
    "f2b": ["services/aggregation/aggregation-rekey", "services/aggregation/aggregation-close"]
  },
  "claims": {
    "AC-C3-01": ["services/aggregation"]
  }
}
```

`claims` takes precedence over `targets`; a missing file or an empty array leaves the derived scope
unchanged. A copy-paste starting point with the real e2e case names is in
`integrations/scope.json.example`.

## Quick start

Requires Node 22.18+ (native TypeScript, built-in test runner). The test suite needs no
dependencies; `npm install` only adds TypeScript for type checking.

```bash
node --test                                    # run the suite (no install needed)
npm install && npm run typecheck               # type check
node src/cli/verify.ts --repo ../EventAggregatorWS --summary
node src/cli/verify.ts --repo ../EventAggregatorWS --tier build --scope package --summary
node src/cli/verify.ts --manifest tests/fixtures/manifests/example.json
node src/cli/verify.ts -m tests/fixtures/manifests/example.json --json
```

Exit code is `1` when any claim is `STALE`, `MISSING`, or `UNVERIFIABLE`, so it can gate a pipeline without parsing output.

Manifest shape:

```jsonc
{
  "head": "9ec9e87",
  "changedPaths": ["services/aggregation/aggregation-rekey/src/main/..."],
  "claims": [
    {
      "id": "AC-C1-02",
      "scope": ["services/aggregation/aggregation-domain"],
      "verifiers": [{ "kind": "junit", "target": "unit" }]
    }
  ],
  "evidence": [
    {
      "id": "2026-11-28_local-gate",
      "commit": "8b2ebd1",
      "dirty": false,
      "steps": [{ "step": "unit", "result": "PASS", "duration_s": 169 }]
    }
  ]
}
```

## Status

Early. The core resolver and CLI work against synthetic manifests. Not yet implemented: adapters that read a real repository's acceptance matrix and evidence bundles, git-derived `changedPaths`, OIDC issuer identity, and the DSH plugin.

## Layout

```text
src/core/        pure model + resolver (no I/O)
src/cli/         claimkit verify
plugin/          DSH Host plugin exposing claimkit_verify (no verification logic)
integrations/    gate helper that records claim verdicts beside gate evidence
tests/           node:test suites + synthetic fixtures
```

`src/core` has no filesystem, git, or network access so it can be unit-tested and reused by every surface.

## DSH plugin

`plugin/` is a Host bundle that exposes `claimkit_verify` as a tool inside DeepSeek Harness. It shells
out to `src/cli/verify.ts` and returns verdict counts plus up to twenty failing claims. It carries no
verification logic, so the rules live in one place.

Prepare it for install with **Plugins → Add plugin** pointing at `plugin/`, or
`plugin_manager` `install_bundle` with that directory. Installation is a profile-level change and is
not required to use the CLI.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Copyright 2026 Dennis Lee. This license was chosen for the repository; confirm it matches your
employment or client agreements before publishing a package or accepting contributions.
