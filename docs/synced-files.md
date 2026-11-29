# Synced files

Every file under [`templates/`](../templates) is copied into every repository by the sync.
This page lists each one: what it is for, and whether a repository can add to it.
[Back to the README](../README.md)

Two kinds of file:

- **Whole file.** The sync owns all of it. A pull request that edits it fails the `smartcloud` check. To keep a different version, exclude it (see [The sync](sync.md#exclude)).
- **Extendable.** The file has a managed block the sync owns and a `house:local` line after which the repository adds its own content, which the sync keeps. See [The sync](sync.md#managed-blocks).

"Placeholders" lists the values filled in per repository; [The sync](sync.md#values) says where each comes from.

## <a id="documents"></a>Governance documents

These Markdown documents sit at the root of every repository. GitHub links several of them from its interface (the Contributing, Security and Code of Conduct tabs, and the pages shown when someone opens an issue).

| File | Kind | What it is |
| --- | --- | --- |
| `CONTRIBUTING.md` | Whole file | How to contribute: the DCO sign-off, AI-assisted work, bug reports and feature requests, pull request titles, branch names, commits, descriptions and code standards (tests, coverage of at least `COVERAGE_MIN`%, dependencies, module boundaries). |
| `AI_POLICY.md` | Whole file | The AI contribution policy. Each rule has an id (`AI-01` for the disclosure, `AI-02` for co-author trailers, `AI-03`: an AI never signs off, and so on) that checks and reviewers link to, plus the process labels and sanctions. |
| `APPROVAL_POLICY.md` | Extendable | What an automated approval agent may approve alone, what always needs a human, and which review bot findings block. A repository adds its own rules after `house:local`, for example which generated files may be approved when they match their generator. |
| `GOVERNANCE.md` | Whole file | Roles, how decisions are made, how many approvals a pull request needs, what each review bot does, merging, the repository settings baseline and how synced files work. |
| `CODE_OF_CONDUCT.md` | Whole file | The Contributor Covenant, adapted, with reports going to `CONDUCT_CONTACT`. |
| `DCO.md` | Whole file | The Developer Certificate of Origin text contributors agree to by signing off. |
| `COOPERATION_COMMITMENT.md` | Whole file | How licence breaches are cured before any legal action. |
| `SECURITY.md` | Whole file | How to report a vulnerability privately, and which versions get fixes. |
| `SUPPORT.md` | Whole file | Where to ask questions (Discussions, not the issue tracker). |
| `LICENSE` | Whole file | The FCL-1.0-MIT licence, with `LEGAL_HOLDER` and `COPYRIGHT_YEAR`. A repository whose dependencies need another licence excludes it. |
| `AGENTS.md` | Extendable | The instructions every AI agent host reads (Claude Code, Codex, Cursor, Copilot and others). The house rules are the managed block; the repository's own instructions go after `house:local`. |
| `CLAUDE.md` | Extendable | Imports `AGENTS.md` so Claude Code reads the same copy. Add only what Claude Code alone needs. |

## <a id="github"></a>GitHub configuration

| File | Kind | What it is | Adding your own |
| --- | --- | --- | --- |
| `.github/smartcloud.yml` | Extendable | Tells smartcloud to use the house preset. | The repository's own smartcloud settings, after `house:local`. See [The house preset](preset.md#unset). |
| `.github/CODEOWNERS` | Extendable | Who must review which paths, by role (`OWNERS_ADMIN`, `OWNERS_DOCS`, `OWNERS_QA`, `OWNERS_WORKFLOW`). | Owners for your own directories go **above** the managed block, because in CODEOWNERS the last matching line wins, so the house lines always apply. |
| `.github/dependabot.yml` | Extendable | Weekly dependency updates on Monday at 07:00 London time for GitHub Actions and npm, grouped into one pull request per ecosystem, security updates grouped separately. Version updates wait seven days after a release. | More ecosystems or directories as list items under `updates`. A repository with no `package.json` excludes this file, or the npm update fails. |
| `.github/dependency-review-config.yml` | Extendable | The licences a new dependency may have (permissive ones that FCL-1.0-MIT can ship alongside), read by the dependency review. | `allow-ghsas` for an advisory that does not apply, or `allow-dependencies-licenses` for one package a maintainer cleared. You cannot widen `allow-licenses`. |
| `.github/zizmor.yml` | Extendable | Settings for the zizmor workflow audit: Resnovas actions may follow a branch, every other action must be pinned to a commit. | Comments only. Other rules need your own copy (exclude it). |
| `.github/FUNDING.yml` | Extendable | The Sponsor button, listing `SPONSORS`. | Other funding platforms. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Extendable | The bug report form: version, steps, expected and actual behaviour, environment, logs, evidence, duplicate search, AI level and tools. Labels the issue `bug`. | Extra fields with ids of their own. |
| `.github/ISSUE_TEMPLATE/feature_request.yml` | Extendable | The feature request form: problem, proposal, alternatives, duplicate search, AI level and tools. Labels the issue `enhancement`. | Extra fields with ids of their own. |
| `.github/ISSUE_TEMPLATE/documentation.yml` | Extendable | The documentation form: which page, the kind of problem (inaccurate, out of date, missing or unclear), what is wrong, the proposed correction and its source, duplicate search, AI level and tools. Labels the issue `documentation`. | Extra fields with ids of their own. |
| `.github/ISSUE_TEMPLATE/performance.yml` | Extendable | The performance form: version, the steps measured, the measurements and how they were taken, what was expected, the environment, an optional profile, duplicate search, AI level and tools. Labels the issue `performance`. | Extra fields with ids of their own. |
| `.github/ISSUE_TEMPLATE/config.yml` | Extendable | Turns off blank issues, and links to private security reporting and to Discussions. | More contact links. |
| `.github/PULL_REQUEST_TEMPLATE.md` | Extendable | The pull request description, shaped for a one-second review: summary, visuals, flow diagram, risks, a links line with the closing references, and maintainer needs, then collapsed decisions, security, evidence, changes and the AI disclosure fields smartcloud reads. | Extra sections after `house:local`. |

## <a id="workflows"></a>Workflows

The release workflows (`house-release.yml`, `house-nightly.yml`, `house-release-preview.yml`) are synced too; what they do, and the `release.config.json` a repository writes to use them, are in [Workflows](workflows.md#release).

Each is described in full in [Workflows](workflows.md).

| File | Kind | What it does |
| --- | --- | --- |
| `.github/workflows/smartcloud.yml` | Extendable | Runs smartcloud: pull request checks, the aggregate check, labels, settings and the weekly sync. |
| `.github/workflows/smartcloud-review.yml` | Extendable | Re-runs a pull request's smartcloud check when someone reviews it. |
| `.github/workflows/house-codeql.yml` | Extendable | CodeQL code scanning. |
| `.github/workflows/house-dependency-review.yml` | Extendable | Blocks new dependencies with serious known vulnerabilities or disallowed licences. |
| `.github/workflows/house-scorecard.yml` | Extendable | OpenSSF Scorecard. |
| `.github/workflows/house-workflow-lint.yml` | Extendable | actionlint and zizmor on the workflows. |
| `.github/workflows/house-graphify.yml` | Extendable | Daily main automation proposes signed navigation snapshot PRs and retains revision-labelled artifacts for migrated callers. |

In a workflow you add your own jobs after `house:local`, indented under `jobs:`. A job may not reuse a synced job's name.

## <a id="review-bots"></a>Review bot configuration

Each review bot has one job, and each is configured by a synced file, so every repository gets the same division of labour.
[GOVERNANCE.md](../GOVERNANCE.md#review-bots) sets out the jobs and which findings block a merge.

| File | Bot and its job | Adding your own |
| --- | --- | --- |
| `.coderabbit.yaml` | CodeRabbit: the line-level review and the only pull request summary. | Path instructions after `house:local`, as list items under `reviews.path_instructions`. |
| `.github/copilot-instructions.md` | GitHub Copilot code review: security and permissions. | Instructions after `house:local`. |
| `.github/instructions/house-workflows.instructions.md` | Copilot, for workflow and action files: the workflow security rules. Whole file. | Other `.github/instructions/*.instructions.md` files. |
| `.pr_agent.toml` | Qodo Merge: the change against its ticket, its tests and edge cases. | New tables after `house:local`. TOML cannot define a table twice, so never reuse a synced one. |
| `.cursor/BUGBOT.md` | Cursor Bugbot: logic bugs. | Rules after `house:local`, or a `BUGBOT.md` in a subdirectory for the files under it. |
| `.graphifyignore` | Graphify: what the code graph must never read (secrets, private data, vendored source). | Ignores after `house:local`. |

Every bot skips the same files: vendored source (`externals/`), the code graph (`graphify-out/`), build output (`dist/`), generated schemas (`schema/*.schema.json`), reference pages (`docs/reference/`), lockfiles and `CHANGELOG.md` files.
CodeRabbit and Qodo take the list as path filters and Graphify as ignores; Copilot and Bugbot have no ignore file, so their instructions name it.

A file does nothing until its app is installed, and CodeRabbit only reviews repositories its plan covers, such as open source ones.
Some settings exist only in each app's dashboard, and are set once for the organisation:

- **Qodo Merge:** leave automatic `/describe` and `/improve` off; the synced `pr_commands` runs the review alone.
- **Cursor Bugbot:** pull request summaries off, and draft pull requests not reviewed, since CodeRabbit writes the summary.
- **Copilot code review:** the house ruleset requests it on every push, drafts included. Keep the ignore list in the instructions: content exclusions in the organisation's Copilot settings would hide files from every Copilot feature.

No bot's check is required. A bot's finding blocks through the review rules, not through a status.

### <a id="optional-apps"></a>Optional apps

Worth installing where a repository needs more than the house checks:

- **FOSSA:** licence compliance across the whole dependency tree, beyond what dependency review sees in one pull request.
- **Socket:** supply-chain analysis of new npm packages (install scripts, typosquats, network or shell access) before they merge.
- **Codecov:** coverage on each pull request, for a repository that does not upload coverage to GitHub.

## <a id="surfaces"></a>Editor and agent surfaces

Every repository gets the same one-click tasks, debug configurations and agent actions.
They only call three package scripts every repository has (`setup`, `check` and `test`, run with `node --run` so they work under npm and pnpm) and the synced tools.

| File | Kind | Used by | What it holds |
| --- | --- | --- | --- |
| `.vscode/tasks.json`, `.vscode/launch.json` | Extendable | VS Code, Cursor | Tasks for setup, check, test, the code graph and the agent tools; debug configurations for the current file and the surfaces tool. |
| `.zed/tasks.json`, `.zed/debug.json` | Extendable | Zed | The same tasks and debug configurations. |
| `.run/house-*.run.xml` | Whole file | JetBrains IDEs | Run configurations for setup, check, test, the graph and the agent tools. Add your own as other files in `.run/`. |
| `.codex/environments/environment.toml` | Extendable | Codex desktop | The setup script and actions. |
| `orca.yaml` | Extendable | Orca | Runs `setup` after each new worktree. Add tabs and shared directories after `house:local`. |
| `.agents/surfaces.jsonc` | Extendable | Orca, OpenChamber | The quick commands and project actions. Your own go in the `actions` list. |
| `.agents/prompts/verify.md`, `review.md`, `address-review.md` | Whole file | Every agent host | Agent prompts: run the gate and fix failures; review the branch against the house rules; work through review comments. Add your own prompts as other files beside them. |
| `.claude/commands/verify.md`, `.cursor/commands/verify.md` | Whole file, generated | Claude Code, Cursor | Transport copies of the canonical Verify prompt, derived by the existing surface generator so static sync includes both host mirrors. [Regenerate, never hand-edit](sync.md#verify-prompt-mirrors); repository-only prompts and other host files remain local. |
| `.agents/mcp.jsonc` | Extendable | Every agent host | The MCP servers agents use (Mem0 gateway, the repository's Graphify graph, and Graphify Cloud with its memory). Your own go under `servers`. No credential is ever written: each host reads them from environment variables. |
| `tools/dev/surfaces.mjs` | Whole file | You, and `setup` and `check` | `sync` writes the prompts to `.claude/commands` and `.cursor/commands`, the skills to `.claude/skills`, and the MCP servers to `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json` and a block in `.codex/config.toml`. `check` fails when they are out of date. `install` registers the actions in Orca and OpenChamber, which keep them in per-user settings, installs the commit hook and fetches the `externals/` submodules; outside CI, `check` fails while the hook is missing, and everywhere it fails while a project with a `package.json` lacks `scripts/agent-setup` or `AGENT-SETUP.md`. |
| `tools/dev/externals.mjs` | Whole file | `setup` and `check`, through `tools/dev/surfaces.mjs` | `sync` fetches every submodule under `externals/` at its pinned commit, shallow and without file contents outside its `sparse` paths. `check` fails while one is missing, stale or lacks `update = none`; on CI a missing checkout is only noted. See [Reference source under externals/](externals.md). |
| `tools/dev/open.mjs` | Whole file | The tasks | Opens a file in the default browser on any platform. |
| `tools/dev/commit-check.mjs` | Whole file | git, as the `commit-msg` hook that `setup` installs | Checks conventional subjects, author-matched sign-off/provenance, AI model credit, task references and added-text/source rules. Rejects generated graph content outside the daily main automation contract; source/config commits and legacy output removals pass. Emergency/message-only switches never skip the graph guard. Local context is not authentication; normal GitHub checks and protections remain required. |

JSON files here are JSON with comments, so their markers are `//` lines, and a local entry may not reuse a synced `label`, `name` or `id`.

### Generated Linear mirror source

The commit hook leaves `docs/planning/issues/**` and the exact file `tools/documentation/linear-snapshot.json` out of its staged-text scan. These generated mirrors preserve source text verbatim, including historical em and en dashes. Do not rewrite source punctuation to pass the hook or put human-authored prose in those paths.

For example, a generated `docs/planning/issues/EVE-45.md` may retain its Linear description unchanged, while a new paragraph in `docs/planning/timeline.md` must still use ASCII hyphen-minus. Other JSON files, including `tools/documentation/other.json`, remain scanned. A generated-file comment does not grant an exclusion. The paths are fixed in the canonical template, not configurable through a marker, local setting or environment variable. Commit messages retain all their existing checks.

Run `node --test test/commit-check.test.mjs` in the house repository to check this boundary. Downstream repositories receive the checker through the existing house sync; change the template here rather than patching a managed copy. If a human-authored file fails the dash check, replace its newly authored long dashes with ASCII hyphen-minus. If a generated mirror fails, verify its exact path and that the synchronized checker includes these exclusions; leave the source prose unchanged.

### Development task traceability

Use the lifecycle contract in [AGENTS.md, Issues and handoff](../AGENTS.md#issues-and-handoff). Resolve the owning Linear issue and its GitHub mirror before starting implementation. Verify the integration's link and the target issue; do not create a second issue while an automatic mirror is pending. At actual start, blockage, pause/handoff and verified delivery, update both trackers and the canonical Markdown timeline with the task's Amp thread, bounded scope/owner, actual activity, evidence and remaining whole-issue acceptance. Verify mirrored comments instead of double-posting. An audit remains read-only. Preserve other active slices when changing shared issue state, and never close a whole issue for partial delivery.

For mapped repositories, set `sync.values.TASK_LINEAR_PREFIX` in the local section of `.github/smartcloud.yml` to the verified uppercase Linear team key. Its default is `none`, which preserves existing commit behavior for repositories without Linear mappings. The normal accepted house sync renders this value into `tools/dev/commit-check-linear-prefix.txt`, read as data by `tools/dev/commit-check.mjs`; configuration is never inserted into executable JavaScript. Merely setting the value does not activate an older checker. Sync both files together; a missing data file fails closed. Do not copy an unaccepted upstream checker into a downstream managed file. No new dependency, network call or environment variable is involved.

With the verified Eventiva team key, the configuration is:

```yaml
sync:
  values:
    TASK_LINEAR_PREFIX: EVE
```

Then every ordinary task commit, including generated docs/graph commits, needs the owning `EVE-N` and a qualified GitHub issue reference. For this rollout the verified non-closing reference is `Refs: EVE-266, Resnovas/Eventiva#1053`. A full `https://github.com/Resnovas/Eventiva/issues/1053` URL also works; a bare `#1053`, a pull request URL, an unrelated prefix or references only in git comments/verbose diff do not. Existing git-generated merge/revert/fixup/squash handling, signing, attribution and staged-text checks are unchanged. The hook checks syntax only: it cannot prove the pair is linked, trackers were updated or whole-issue acceptance passed. Agents must verify that evidence even in repositories without the opt-in.

If a commit fails the paired-reference check, resolve and cite the real mapping; do not insert example IDs or disable checks. An invalid configured prefix fails explicitly. If access or mapping is missing, record the exact pending update and report it promptly. Normal human acceptance, draft pull requests and downstream sync still apply. The cross-repository rollout is tracked on [EVE-266](https://linear.app/resnovas/issue/EVE-266), [Eventiva#1053](https://github.com/Resnovas/Eventiva/issues/1053) and the [canonical Eventiva timeline](https://github.com/Resnovas/Eventiva/blob/main/docs/planning/timeline.md); proposed house source is not accepted downstream behavior.

## <a id="tools"></a>Repository tools

Plain scripts every repository runs the same way, synced whole. They need only Node and the house stack (Nx, Vitest, Mintlify); none carries a licence header, because the sync would overwrite it, and each starts with a "Synced from" line so the header check skips it. Wire them up as package scripts with these names, so the editor tasks, the docs and the agents find them:

| File | Package script | What it does |
| --- | --- | --- |
| `tools/dev/commit-check-linear-prefix.txt` | none (commit-hook data) | The rendered `TASK_LINEAR_PREFIX` value, default `none`. The hook reads and validates this plaintext rather than executing it; quotes, backticks and embedded newlines are rejected as invalid prefixes. Delivered with `tools/dev/commit-check.mjs` through normal house sync. |
| `tools/license/check-headers.mjs`, `tools/license/header.txt` | `headers`, `headers:fix` (`--fix`) | Every source file (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs` and their variants) starts with the FCL-1.0-MIT header from `header.txt`, with its own path in the `@file` line and the current year in the copyright line. `headers` fails on a missing or outdated header; `headers:fix` writes it. Each January the check fails until `headers:fix` has moved every file to the new year: one commit, then green. Generated and vendored directories, `.d.ts` files and synced files are skipped; a repository lists further paths in `tools/license/ignore`, one regular expression a line. Run `headers` from `check`. |
| `tools/ci/coverage-goal.ts` | none (a Vitest reporter) | Warns, as a CI annotation, when a test project covers less than the goal (100%) while still passing the enforced minimum ({{COVERAGE_MIN}}%), so a gap is never silent. Add it to the reporters in the shared Vitest config. |
| `tools/ci/flaky-tests.ts` | none (a Vitest reporter) | Reports every test that failed and then passed on a retry, as an annotation and a job summary table, so a retry never hides a flaky test. |
| `tools/test-process/process.mjs`, `tools/test-process/process.d.mts` | none (shared process boundary) | Dependency-free asynchronous process ownership, mandatory numeric timing, bounded output, child deadlines and cancellation through actual close. The declaration describes the same Node API without importing an application framework. |
| `tools/test-process/{windows.mjs,windows-supervisor.cs,build-windows.mjs,.gitignore}` | build prerequisite | [Native Windows Job acquisition](test-process-security.md#windows-native-acquisition); compile locally, never sync the executable. |
| `tools/test/file.ts` | `test:file` | Runs the tests for one file, for the editors' "debug the current test" configurations: a spec under `tests/<name>/src`, or a source file whose mirrored spec runs. Coverage off. |
| `tools/typecheck/tests.ts` | `typecheck:tests` | Type-checks every test project under `tests/`, which Nx does not, after building the packages they reference. |
| `tools/dev/docs.ts` | `docs:dev` | Serves the Mintlify docs under `docs/` locally, fetching the pinned Mintlify CLI once into pnpm's cache. |
| `tools/release/*.ts` | `release:dry-run` (`release.ts --dry-run`), `release:preview` (`release-preview.ts`) | The release tooling the house release workflows run: `config.ts` reads `release.config.json`, `release.ts` and `nightly.ts` cut a release or a nightly, `bundle.ts` bundles an app with esbuild, `sourcemaps.ts` uploads source maps to error tracking, `changelog-renderer.ts` renders the notes in the house style, `preview.ts` and `release-preview.ts` make the pull request preview. See [Workflows: Release](workflows.md#release). |

### Test subprocess timing

After merge/sync, both launchers use one dependency-free Node owner. Synchronous children block runner watchdogs. `childBudgetIssue(budgets, testMs)` rejects nonpositive/noninteger limits and serial plans whose children plus 100 ms grace each do not fit strictly below the test limit. Preserve justified enclosing limits; measure and shorten children instead of increasing timeouts.

```js
import { childBudgetIssue, runChild } from './tools/test-process/process.mjs'

const issue = childBudgetIssue([1000], 3000)
if (issue) throw new Error(issue)
const result = await runChild(process.execPath, ['--eval', 'process.stdout.write("ready")'], {
  budgetMs: 1000,
})
if (result.error || result.status !== 0) throw new Error('The child did not complete successfully.')
console.log(result.stdout)
```

`runChild(command, args, options)` awaits close. `startChild` returns IPC `child`, `completed` and awaitable `cancel`; await completion/cancellation before release. `signal` rejects pre-aborted launches and cancels active children. Required: `budgetMs`. Defaults: ordinal1, current env/cwd, no input, 65536 captured bytes, piped output, no IPC/journal/nesting. Options: `cwd`, `env`, `input`, `ipc`, `journal` (fd3), `maxBuffer`, `inheritOutput`. `nested:true` enables [Node delegation and recursive close evidence](test-process-security.md#nested-ownership-survives-an-intermediate-process). No shell or timing opt-out.

Timing goes to stderr, preserving JSON stdout. Records contain only `code`, child ordinal, start timestamp, budget, closed phase and elapsed milliseconds, never command/environment/error/stream/IPC payloads. Results retain bounded streams and nonzero exits. Deadlines send SIGTERM then SIGKILL after reserved grace; cancellation sends SIGKILL and awaits close. Launch errors, expiry and output floods are explicit result errors.

POSIX launches own an isolated group. Deadline/output-limit/cancel and normal leader exit signal remaining members; escalation survives leader close. Results preserve the leader's status/signal and await actual descriptors plus escalation. Deliberately detached groups are excluded.

Windows native roots require `node tools/test-process/build-windows.mjs` first (installed .NET Framework 4 compiler/system assemblies; no downloads). The [native contract](test-process-security.md#windows-native-acquisition) defines suspended non-breakaway Job acquisition and empty-Job/actual-close release. Node roots retain libuv cleanup; IPC/fd3 remain Node-only.

Typecheck reserves 120000 ms for build and 60000 ms per compiler, deriving its whole-command budget from the vector plus cleanup. The editor reserves 600000 ms for a complete project; Vitest deadlines and coverage-off behavior are unchanged. These are safety ceilings, not universal performance acceptance. Measure slow phases; do not suppress timing.

Both launchers execute installed Node `bin` entries through `process.execPath`, without shebangs or shells. Exact-launcher fixtures use ordinary modules/manifests, not platform shims. Windows SIGTERM forcibly terminates rather than delivering a catchable signal; assertions preserve its actual result while requiring expiry and close.

Partial owner: [EVE-261](https://linear.app/resnovas/issue/EVE-261) / [Eventiva#1035](https://github.com/Resnovas/Eventiva/issues/1035). Native adoption waits for green house merge/sync and downstream proof.

## <a id="graphify"></a>Code graph (Graphify)

A [Graphify](https://github.com/Graphify-Labs/graphify) graph of the code is ignored in `graphify-out/graph.json`; only daily main automation updates the separate tracked snapshot through a signed PR. See [migration and local lifecycle](graphify.md).
Building it uses local parsers only: no model, no network, no cost.

| File | Kind | What it is |
| --- | --- | --- |
| `tools/graphify/graphify` | Whole file | `setup` installs Graphify and post-event hooks; queries refresh ignored local output. `check` diagnoses freshness, never merge readiness. |
| `tools/graphify/local.py` | Whole file | Atomic source snapshots, fingerprinting, lifecycle hooks and per-read MCP freshness. |
| `graphify-out/.gitignore` | Whole file | Ignores all generated output and preserved semantic caches; configuration stays tracked. |
| `graphify-out/.gitattributes` | Whole file | Marks output generated; no graph merge driver. |
| `.agents/skills/graphify/` | Whole file | Teaches agents when and how to query the graph. See [House skills](#skills) for the rest of the skills and how they reach Claude Code. |
| `.graphifyignore` | Extendable | See [Review bot configuration](#review-bots). |

## <a id="skills"></a>House skills

Every directory under `templates/.agents/skills/` is a skill in the [Agent Skills](https://agentskills.io) format (`SKILL.md` plus reference files), synced whole into `.agents/skills/` of every repository. `tools/dev/surfaces.mjs sync` mirrors the whole of `.agents/skills/` to `.claude/skills/`, so Claude Code reads the same copy, and `check` fails while the mirror is out of date. A repository adds its own skills beside the house ones; a house skill is changed in this repository, never in a copy.

The `coding-preferences` architecture reference uses colon-separated Nx tags. Read the receiving repository's `eslint.config.mjs` before adding an import: every matching type, layer and capability constraint must allow it. For example, Eventiva permits same-type integration dependencies when their other tags allow them, but a backend test cannot import frontend code just because its type is `type:test`. Its 16-row baseline is recorded in the reference, not installed as lint configuration by house sync. There is no database type-import or `devDependencies` bypass. Keep the separate cycle and external-import checks; if lint rejects a dependency, move the responsibility or inject an implementation through an allowed contract rather than weakening the rule. See [EVE-22](https://linear.app/resnovas/issue/EVE-22) for the reconciliation evidence. On the next sync these corrections reach both agent skill copies and the generated house standards summary. Markdown remains canonical; this change adds no AsciiDoc pointers.

The house skills, by what they are for:

| Group | Skills |
| --- | --- |
| House standards | `coding-preferences`, `commits-and-rd-evidence`, `commit`, `creating-pull-requests`, `no-em-or-en-dashes`, `whitelabel-customer-facing-copy`, `feature-flags`, `extendable-module-architecture`, `project-dev-surfaces`, `documentation-writing-standards`, `writing-specifications`, `gitbutler`, `gitbutler-instead-worktrees`, `graphify`, `graphify-vendor`, `correction-to-lint` |
| Changing code | `investigate-first`, `surgical-patch`, `safe-refactor`, `migration`, `lean-build`, `build-error-resolver`, `react-build-resolver` |
| Reviewing | `code-review`, `silent-failure-hunter`, `type-design-analyzer`, `typescript-reviewer`, `python-reviewer`, `database-reviewer`, `react-reviewer`, `agent-self-evaluation`, `eval-harness`, `harness-optimizer`, `gan-planner`, `gan-generator`, `gan-evaluator` |
| Thinking and writing | `research`, `eli5`, `archify`, `grilling`, `cross-critique`, `frontend-design-hard-rules`, `convert-documents-to-markdown`, `skills-spec`, `skills-best-practices` |
| Vendors | `odoo-enterprise`, `odoo-module-separation`, `twilio`, `neon-vendor`, `clerk-vendor`, `convex-vendor`, `terraform-vendor`, `apify-vendor`, `cloudflare-workers`, `ai-sdk-vendor`, `chat-sdk-vendor`, `workflow-sdk-vendor`, `flags-sdk-vendor`, `vendor-llms-indexes` |

Skills that apply only on one host, or only to this repository's own jobs, live in [`skills/`](../skills/) and are published to the catalogue without syncing.

## <a id="ai-docs"></a>AI docs

See [AI docs](ai-docs.md) for how to use them.

| File | Kind | What it is |
| --- | --- | --- |
| `tools/ai-docs/docgen.mjs` | Whole file | Builds `LLMS.md` from `ai-docs/src`; `--check` fails when it is stale. |
| `ai-docs/README.md` | Extendable | How to write ai-docs: layout, conventions, commands. |
| `ai-docs/src/05_house-standards/index.md` | Extendable | The house coding, testing, commit and documentation standards, for agents. Add the repository's own standards after `house:local`. |

## <a id="prettier"></a>Formatting

| File | Kind | What it is |
| --- | --- | --- |
| `.prettierignore` | Extendable | Lists every synced file, and the generated `LLMS.md`, so Prettier never reformats them: a reformatted managed block would fail the sync check. Add your own ignores after `house:local`. |

## Agent worktree defaults

Agents use a dedicated Git worktree and task branch, with ordinary Git for commits and pushes. This isolates concurrent edits and works across T3, Orca, Codex, Claude Code, OpenCode and other hosts. Jonathan can continue using GitButler in his personal checkout.

The synced `.agents/skills/git-worktrees/SKILL.md` is a whole-file skill. `AGENTS.md` carries the same default for hosts that do not load skills. Reuse a task worktree the host already created. For a new task, choose worktree mode in T3, create a worktree in Orca, or use the host's native worktree support. A plain Git fallback is:

```sh
git worktree add -b agents/example ../repo-example origin/main
cd ../repo-example
```

Replace `origin/main` with the verified base branch. Run the repository's setup in the new checkout. Keep the primary checkout and other agents' work intact, and specify the intended PR base explicitly. GitButler-specific skills are only for an explicit request to help with GitButler.
