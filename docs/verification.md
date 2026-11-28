# House funnel contracts

This registry covers the shared funnel tooling introduced in RES-67 (formerly SMC-175), not every existing house feature. Source inventory is discovered from `tools/verification/`, the pre-commit entry point and shared lint configuration. The adapter is `scripts/verify-funnel.mjs`. Other house tests remain required in `verify`.

Use disposable Git repositories, synthetic JSON and lint snippets. Execute the command below. The tests exercise installed hooks, rejected/accepted lint samples, document boundaries, build-info match/mismatch and registry/evidence failures. No real deployment or browser path is claimed; logs are sufficient for these nonvisual contracts.

```verification
{
  "id": "house.funnel",
  "status": "implemented",
  "interfaces": [
    "tools/dev/pre-commit.mjs",
    "tools/lint/funnel.mjs",
    "tools/lint/react.mjs",
    "tools/verification/build-info.mjs",
    "tools/verification/docs-budget.mjs",
    "tools/verification/evidence.mjs",
    "tools/verification/registry.mjs"
  ],
  "command": ["node", "--test", "--test-reporter=tap", "test/funnel.test.mjs", "test/funnel-lint.test.mjs"],
  "selector": "house funnel public contracts",
  "assertions": [
    "pre-commit checks the staged snapshot, orders gates, propagates failure and preserves foreign hooks",
    "explicit native composition preserves the owned hook and executes its package runner",
    "staged test selection follows source owners without collecting full verification evidence",
    "document budgets reject both line inflation and a single enormous paragraph",
    "deployment proof accepts only the full intended live build-info commit",
    "registry coverage uses an independent inventory and refuses empty or unknown selections",
    "evidence rejects empty proof, weakened assertions, widened selection and stale provenance",
    "evidence validation binds reviewed bytes rather than accepting a manifest alone",
    "source-absence lint rejects source inspections while allowing behavior and redaction assertions",
    "JSDoc rejects name restatements and missing contracts while accepting purpose and constraints",
    "the repository config applies shared policies to test and lint-tool scopes",
    "rendered Node consumers exempt canonical headers across JSDoc rules without exempting declarations",
    "opt-in React lint preserves corrective lifecycle and lexical timer contracts",
    "React opt-in composition retains consumer restrictions and UI-only timer scope"
  ],
  "evidence": ["log"]
}
```

The local collector requires a fully staged working tree and binds its tree SHA as well as HEAD. CI binds the clean checkout tree. Test output is reduced to the allowlisted assertion names, outcomes and counts before publication; raw process output stays in the CI log. A malformed or empty TAP result fails rather than producing an empty success. For a later change outside this bounded feature, the adapter reports not applicable and publishes no feature proof; the normal complete suite still runs.

## Security checks

EVE-330 adds seven shared security checks (`docs/security-checks.md`). The command runs a passing and a failing synthetic case for each check, the baseline ratchet and the scanner CLI in disposable directories. No real secret, database or deployment is used.

```verification
{
  "id": "house.security",
  "status": "implemented",
  "interfaces": ["tools/lint/security.mjs"],
  "command": ["node", "--test", "--test-reporter=tap", "test/security.test.mjs"],
  "selector": "house security checks",
  "assertions": [
    "1. secrets stay on the server: public secret names, client secret reads and server-only imports fail",
    "1. committed and bundled secrets fail the scan without printing their value",
    "2. every PostgreSQL table enables and forces RLS, has a policy, and no role bypasses it",
    "3. sequential keys fail in PostgreSQL and SQLite migrations; random UUIDs pass",
    "4 and 6. admin guards and rate limits are declared on every registration",
    "5. common admin and test credentials fail in code and data; unique fixed identifiers pass",
    "7. public input is decoded on the server, SQL binds parameters and HTML is never raw",
    "the scan baseline accepts only tracked violations and only shrinks",
    "--tracked scans committed files, including data-file credentials",
    "the house repository itself passes its tracked secret scan"
  ],
  "evidence": ["log"]
}
```
