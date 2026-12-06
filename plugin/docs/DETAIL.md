# Claimkit verification

Exposes `claimkit verify` to an agent as the Host tool `claimkit_verify`.

## What it does

Given a repository root, the tool computes a verdict for every acceptance claim recorded in that
repository:

| Verdict | Meaning |
|---|---|
| `PASS` | Required evidence present, fresh, and in scope for this commit |
| `STALE` | Evidence exists, but a scoped path changed since it was recorded |
| `MISSING` | No recorded evidence satisfies the claim |
| `UNVERIFIABLE` | The matching evidence came from a dirty tree |
| `WAIVED` | A time-boxed exception with an owner, reason, and cited decision |

The plugin contains no verification logic. It runs `src/cli/verify.ts` from this repository with the
running Node binary and returns the verdict counts plus up to twenty failing claims.

## Usage

```
claimkit_verify(repo: "/absolute/path/to/repository")
claimkit_verify(repo: "...", tier: "build", scope: "package")
```

- `tier` restricts the report to one tier recorded in the acceptance matrix (`build`, `release`,
  `non-matrix`).
- `scope` selects how far a source change invalidates a claim. `module` (default) is coarse and
  conservative; `package` is tighter and can pass a claim whose module changed outside the tested
  package.

## Limitations

- `repo` must be an absolute path. The plugin runs the CLI with its own working directory, so a
  relative path would resolve to the claimkit checkout instead of your session; relative input is
  rejected with an explanatory error.
- The repository must expose `docs/team/event-correlation-aggregation/acceptance-matrix.csv` and
  `acceptance-evidence.yaml`; the adapter is specific to that layout.
- `release-run` and `script` verifiers are never auto-verifiable, so those claims report `MISSING`.
- Java test targets are mapped to a module, and under `--scope package` to the test class's package;
  other languages are not mapped.
- The tool does not run your tests. It reads evidence your gate already recorded.
