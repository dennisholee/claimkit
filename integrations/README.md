# Gate integration

Records claim verdicts next to a gate's own evidence, so an evidence bundle answers both
"did the tests pass?" and "is that evidence still valid for this commit?".

## What it writes

`integrations/claims-evidence.sh <evidence-dir> <repo> [scope]`

| File | Contents |
|---|---|
| `claims.json` | Verdicts from `claimkit verify --json` |
| `claims.txt` | The same verdicts as a table |
| `claims.exit` | The CLI's exit code: `1` means at least one claim is unproven |
| `claims.err` | Anything the CLI wrote to stderr |

The helper **always exits 0**. An unproven claim is recorded as data, not treated as a gate failure,
so adding it cannot turn a green gate red on day one. `claims.exit` carries the truth.

## Applying it to a gate

The patch targets `scripts/ci/local-gate.sh` in the EventAggregator repository and adds one
`run_step` before the summary is written:

```bash
cd ~/Devs/EventAggregatorWS
git apply /path/to/claimkit/integrations/local-gate.patch
```

The step is skipped when the helper is absent, so the gate still runs on a machine without claimkit.
Override the helper location with `CLAIMKIT_HELPER=/path/to/claims-evidence.sh`.

The step appears in the gate summary as `claims-advisory`, next to `unit`, `mongo-it`, and `e2e`.

## Making it strict

Once you trust the verdicts, drop the advisory framing by asserting `claims.exit` inside the gate
step, for example:

```bash
run_step claims "bash '${CLAIMKIT_HELPER}' '${EVIDENCE_DIR}' '$(pwd)' package && \\"
  "test \"\$(cat '${EVIDENCE_DIR}/claims.exit')\" = 0"
```

That is a deliberate change of policy, not a tool change: it makes an unproven claim block the gate.
Treat it as its own change with its own test.

## Scope

`package` is the default because it is the setting that produced a usable report on a real
repository (19 pass, 21 stale) rather than an almost entirely stale one. Pass `module` for the
conservative reading.

## Scope overrides

Claim scope is derived from a Java test class or defaulted to the whole service. When neither is
right — an end-to-end case that covers two modules, a claim that spans a service — copy
`scope.json.example` to `<repo>/.claimkit/scope.json` and fill in the paths:

```json
{ "targets": { "f2b": ["services/aggregation/aggregation-rekey"] } }
```

Empty arrays are inert, so an unmodified copy changes nothing. `claims` entries take precedence over
`targets` entries.
