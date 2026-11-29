## Reusable workflows

Repositories call these from thin synced callers (`templates/.github/workflows/house-*.yml`)
that follow `main`: they reference `Resnovas/.github/.github/workflows/<name>.yml@main`,
so a change here reaches every repository on its next run.

| Reusable workflow | Synced caller | Triggers (caller) | Inputs and secrets |
| --- | --- | --- | --- |
| `codeql.yml` | `house-codeql.yml` | pull_request, merge_group, push to main, weekly, manual | none |
| `dependency-review.yml` | `house-dependency-review.yml` | pull_request, merge_group | none |
| `scorecard.yml` | `house-scorecard.yml` | push to main, branch_protection_rule, weekly, manual | none |
| `workflow-lint.yml` | `house-workflow-lint.yml` | pull_request, merge_group, push to main | none |
| `graphify-snapshot.yml` | migrated `house-graphify.yml` | daily, manual main only | workflow-configured publication contract and existing App credentials; signed snapshot PR, normal checks, seven-day revision-labelled artifact |
| `attest.yml` | none: a release workflow calls it | workflow_call only | inputs `artifact`, `subject-path` (required), `sbom-path`, `release`, `release-assets` |

`smartcloud.yml` and `smartcloud-review.yml` are synced workflows, not
reusable ones: the first runs the smartcloud action with the preset, the second
re-runs a pull request's smartcloud run when it is reviewed.

The required `smartcloud` job executes on `merge_group`. The synced workflow-lint caller accepts the unconditional published-action profile or, only in `Resnovas/smartcloud`, the exact `tools/ci/smartcloud-native.yml` recipe checked by `smartcloud-native-contract.cjs`. Native builds/config use main, queue metadata and checkRunId fail closed, installs exclude lifecycle scripts, and split tokens follow the build; full app tokens never reach queue/comment/open-PR runs. Preserve authorized comments. `node --test test/workflows.test.mjs` exercises both profiles, rejected mutations and runtime guard/token fixtures. Copy/adoption and rollback commands are in `docs/house-funnel.md#adopt-smartclouds-native-queue-profile`. This static contract cannot prove branch protection or hosted aggregation. Runtime v2.1.1 is released; exact queued-SHA execution and retained aggregate checks still require live proof.

The managed dependency policy syncs all-version exceptions for exactly `spdx-exceptions`, `uri-js` and `parse-statements` for RES-67, with no exact-version guard. Evidence and migration steps are in `docs/workflows.md#house-lint-dependency-review-2026-11-20`. Land the policy-only sync before adding JSDoc dependencies, then rebase adoption onto that accepted base. Remove only a duplicate local three-package list; preserve unrelated policy and escalate lists containing other packages instead of silently dropping them. Retain the licence allowlist, vulnerability checks and base-commit policy loading; dependency-adding PRs cannot approve their own exceptions.

For a dependency update to a synced workflow, update the matching source in
`templates/.github/workflows/` and run `npm run render`, `npm test` and
`npm run check`. For example, keep both `actions/create-github-app-token`
pins and release comments aligned in `templates/.github/workflows/smartcloud.yml`.
A rendered-file mismatch means the template still needs the reviewed update;
do not skip the gate or discard the update by rendering an older template.

The pnpm setup pin intentionally remains v6.1.0: v6.1.1 intermittently failed
to provide a working `pnpm store path` in Eventiva run 44298210070, attempt 1.
The canonical Dependabot template excludes only 6.1.1, not later releases.
Keep the preview template and reusable release/nightly pins aligned.

The tooling under `templates/tools/` is canonical, including its JSDoc for
helpers, callbacks, reporters and release operations. Preserve behavior when
editing documentation, then render the root copies. In a release-enabled
repository, `node tools/release/release.ts --dry-run` previews Nx version and
changelog changes without writing them, but still builds configured bundles
when a version is proposed, deletes maps and strips map comments with uploads
disabled. It creates no release commit or tag and pushes or publishes nothing;
GitHub Actions outputs may still be appended. Do not describe this flag
(default false) as read-only or confuse it with nightly's early dry-run exit.

`node tools/release/release-preview.ts` instead skips bundle builds and asks
Nx for version/changelog previews without applying those changes. Its CI
squash simulation creates a local commit and moves HEAD when the PR merge
parents, title and number are available; configured summary/output files are
appended too. It creates or pushes no tags, but is not a read-only Git check.

`npm test` enforces these rules on every workflow here and under
`templates/.github/workflows`, so follow them when editing one:

- Top-level `permissions: {}`; each job declares only the scopes it uses; never
  `read-all` or `write-all`. A caller grants no more than the called jobs need.
- Every third-party action pinned to a full commit SHA with its release as a
  trailing comment (`@<sha> # v1.2.3`), the same SHA everywhere; only
  `./` and `Resnovas/...` references may follow a ref. Every `uses:` is a
  block-style line.
- Every job that runs steps sets `timeout-minutes`.
- A workflow that runs on `pull_request` (except Graphify) also runs on
  `merge_group`, and none filters those events by `paths`.
- A matrix job sets `fail-fast: false`; a job that runs Nx caches `.nx/cache`.
- Every reusable workflow a caller references exists here.
- A job checks out the repository once; it checks out sparsely only when it
  never checks out again (a full checkout over a sparse one left files missing).
  To read one file before deciding to check out, use `gh api` on the contents.
- A path glob leaves out `**/node_modules/**` and `**/externals/**`, never only
  the root ones: pnpm links every workspace package's `node_modules`.

The synced callers also pass actionlint and zizmor (`.github/zizmor.yml` lets
`Resnovas/*` follow a branch). Untrusted input reaches `run:` only through
`env:`, and `actions/checkout` sets `persist-credentials: false` unless a later
step pushes.

Graphify's migrated caller runs only daily/manual main publication, initially
in Eventiva and the house repository. No PR generation, publishing, freshness
gate or graph commits. `graphify.yml` remains unchanged for legacy callers;
do not silently migrate other repositories. `docs/graphify.md` owns local
lifecycle, semantic cache preservation and in-flight branch migration.

CodeQL's `languages` job unions the repository's GitHub languages (default
branch) with the extensions of the files a pull request or merge queue entry
adds or changes (compare API, `base...head`), skipping `externals/`,
`vendor/`, `node_modules/` and `dist/`, and always adds `actions`. A failed
comparison warns and falls back to the repository languages; never let it fail
the scan. Keep the extension map in step with the language map above it.
The analysis checkout uses a non-cone sparse pattern to omit every
`externals/` directory. This keeps reference source off disk for both
source extraction and autobuild while preserving each consumer's trusted
config and queries.

The `quality` job replaces managed GitHub Code Quality, which has no path
filter. It reuses the `languages` matrix minus `actions`, the same sparse
checkout, and the managed scan's query set (`queries: code-quality` with an
inline `disable-default-queries: true`) and no repository config, so the
queries match. Analyze runs with `upload: never`: custom workflows cannot
upload to the Code Quality endpoint (`analysis-kinds: code-quality` is
internal to the CodeQL Action and refused outside dynamic workflows), and
code scanning must not gain quality alerts. Findings go to the job summary
and the `house-quality-sarif-<language>` artifact. Keep the managed scan where
`settings.ruleset.codeQuality` is set; that rule reads only managed results.

Release-tool rationale is maintained in `templates/tools/release/`: output helpers
do not write when the workflow destination is absent/empty; Nx owns changelog links
and change text; multiline squash bodies retain breaking-change markers; truncated
notes prefer complete lines with a notice outside the budget. These are existing
contracts, not permission to run or activate releases. Render downstream copies
from these canonical templates rather than adding local exceptions.

`sourcemaps.ts` preserves executable shebangs around vendor instrumentation.
It leaves the original first newline in place during injection, restores the
header as a new first line and prepends an unmapped generated line to esbuild's
flat source map before upload. This keeps body positions accurate and retains
the vendor's chunk metadata. Instrumented JavaScript must pass `node --check`
before upload; no-key processing keeps its original header and strips maps.
The regression test checks LF/CRLF headers, non-executable bundles and uploaded
source positions without sending data to the provider. This does not authorize
a downstream patch publication or rewriting an existing release.
