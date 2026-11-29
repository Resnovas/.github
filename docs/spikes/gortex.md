# Spike: Gortex alongside Graphify (HOUSERULES-4)

Trial of [zzet/gortex](https://github.com/zzet/gortex) (Apache-2.0) against the house Graphify setup, run on 2026-11-29 in `Resnovas/.github` and `Resnovas/Eventiva`. This is evidence and a recommendation, not an adoption. Nothing in `templates/`, `.github/workflows/`, hooks or the Graphify snapshot changes here.

**Recommendation: reject for now and keep Graphify unchanged. Do not run Gortex alongside it in the house setup.** For Eventiva's Effect-TS services, Gortex detects none of the API surface. Its default impact analysis misses about 90% of cross-package dependents, and it has no documentation-to-code linkage worth the name. Nothing it produces can be committed and loaded the way the Graphify snapshot is. Its genuine strengths do not offset those gaps for this stack: one multi-repo daemon, compiler-tier edge labels via tsgo, and a broad PR and review surface. Revisit when the two upstream gaps in [upstream-issues.md](gortex/upstream-issues.md) are fixed.

## Scores

Scale 1 (absent or misleading) to 5 (best in class). The Graphify column scores the current house setup on the same evidence, for comparison.

| # | Goal | Gortex | Graphify today | Decisive evidence |
| --- | --- | --- | --- | --- |
| 1 | Reduce token usage | 2 | 4 | Where both tools gave a usable answer, Graphify used fewer tokens every time: 429 vs 1,219, 210 vs 349, 138 vs 739, 92 vs 3,703. Gortex's natural-language and PR tools return 2,500 to 14,500 tokens. Its own dashboard claims 88% saved, measured against reading whole files. |
| 2 | Docs and impact tracing across services | 1 | 4 | Gortex `change.impact` on a shared contract: "0 direct dependents, risk LOW". Grep finds 69 referencing files and Graphify finds 68. Docs are not linked by default. |
| 3 | Cross-repository support | 2 | 2 | One Gortex workspace holds both repos and `repo:"*"` searches across them, but there are 0 cross-repo edges. Neither tool models house sync or reusable-workflow coupling. |
| 4 | Contract tracking | 1 | 1 | Gortex detects 0 of Eventiva's 14 Effect endpoints. Its 71 detected contracts are 66 env reads, 2 test fetches, 1 GraphQL test fixture and 2 false WebSocket events. |
| 5 | PR analysis | 2 | 2 | `gortex prs` rates a 3-fixture change risk HIGH from Markdown code blocks, and reports "no detected dependents" for a runtime change. `review_pack` approves TypeScript with `go test ./...`. Graphify has no PR tool, but `affected` on the changed files was right both times. |
| 6 | LSP support | 3 | 1 | tsgo integrates, and edges carry an `origin` tier. With the default 15 s budget only 381 edges become `lsp_resolved`; unbounded gives 11,377, but warmup goes from 40 s to 8 min 36 s. |
| 7 | Best-in-class TypeScript | 2 | 3 | Gortex leaves 3,900 workspace imports as `external::@eventiva/*`. `Context.Tag` classes get no `extends` edge and `Layer` gets no `provides` edge. Graphify resolves workspace packages; neither tool knows Effect services. |
| 8 | API connections (GraphQL, OpenAPI, gRPC, RPC, HTTP, WS, Effect) | 1 | 1 | Gortex has no Effect detector and the generic detectors miss Effect's `HttpClient`. Only consumer aliases are configurable; providers need upstream Go code. |
| 9 | Repo-local notebooks and memory | 1 | 2 | The Gortex notebook is now a SQLite sidecar with a 30-day TTL, and a CLI save landed in `$XDG_DATA_HOME`. Memories are machine-local. Graphify memory is hosted (graphify-cloud), also not in the repo. |
| 10 | Fully committable setup | 1 | 5 | Disproved for Gortex. The store is a 405 MB binary bound to the absolute checkout path. Exports are one-way (83 to 112 MB), and the Mermaid output is not byte-stable. |

## What was run

- **Gortex v0.64.11** (latest tag, `c7abb9b`). The release is 2,964 commits behind main `5b9017a`, where the desk review was done. sha256 `dc137254...` matched `checksums.txt`, and `cosign verify-blob` (cosign v3.1.4, itself checksum-verified) passed for the tarball and `checksums.txt` against identity `zzet/gortex/.github/workflows/release.yml@refs/tags/v0.64.11`.
- **Isolation:** everything ran under `/tmp/gortex-spike` with throwaway `HOME`, `XDG_*` and `XDG_RUNTIME_DIR`. The first daemon start put its socket in `/run/user/1000`, so I stopped it and moved the runtime dir into `/tmp`. Telemetry was off, there was no LLM provider, embeddings were the built-in GloVe, and the tools preset was `readonly` in `hide` mode. `gortex init` and `install` ran only with `--dry-run --json`.
- **Same code for both tools:** each repo was cloned into `/tmp` at the commit its committed Graphify snapshot names: Eventiva `fe52da2`, .github `1a0ff38`. Graphify 0.9.123 (the house install) queried those committed `graphify-snapshot/graph.json` files (generator 0.9.122). Gortex indexed the clones in one workspace, `resnovas` (projects `platform` and `house`), set through the throwaway global config with the `.graphifyignore` exclusions mirrored. No `.gortex.yaml` was committed. A temporary one, in the Eventiva clone only, enabled tsgo and the doc artifacts.
- **Tokens** were counted with tiktoken `cl100k_base` on the exact bytes each call returned. This is a proxy: the Claude tokenizer is not public. Gortex output used `--format gcx`, which Claude Code receives by default.
- **GitHub access:** `gortex prs` used the existing `gh` login token, passed only to that CLI process for read-only API calls. Nothing was posted.
- **Not run:** `gortex bench tokens` needs a Go toolchain on `PATH` (error: `exec: "go": executable file not found`). `pr.impact` needs `GH_TOKEN` inside the long-running daemon, and I did not put the token there; `gortex prs` covers the same impact from the CLI.

## Five identical tasks

✓ means correct and complete against grep ground truth; ✗ means wrong or missing. Token counts are for the call shown.

| Task | Repo | Graphify | Gortex |
| --- | --- | --- | --- |
| (a) Definition and callers of an Effect service (`ClusterActions`, a `Context.Tag`); for .github, `renderAll` | Eventiva | `explain`: **429**. ✓ 11/11 consumer files, plus 3 doc sections that reference it | `search.symbols` + `relations.usages`: **249 + 970**. ✓ 11/11 files, no docs. `explore.localize` (natural language): 4,406. ✗ wrong top candidates |
| | .github | `explain`: **210**. ✓ 4/4 | `symbols` + `usages`: **87 + 262**. ✓ 4/4 |
| (b) Blast radius of a shared contract (`CallerIdentity`, an Effect `Schema.Struct` in `packages/contracts`); for .github, `loadValues` | Eventiva | `affected --depth 1`: **1,674**. ✓ 68/69 files, plus 6 docs | `change.impact`: 129. ✗ "0 direct dependents, risk LOW". `relations.dependents`: 484, 7/69. With unbounded tsgo: 5,027, 38/69 |
| | .github | `affected`: **138**. ✓ 5/5 | `change.impact`: 129. ✗ "0 direct". `relations.dependents`: 739. ✓ 5/5 |
| (c) Which docs describe a module, and which code a doc references | Eventiva | `explain docs/cluster.md`: **135** (3 doc links). `explain ClusterActions` adds the 3 doc sections | `explore.localize`: 4,828. ✗ code only. `search.text`: 8,429, grep-level (`path_prefix` ignored). Opt-in artifacts link 7 docs, but `search.artifacts` returned nothing |
| | .github | `explain docs/sync.md`: **229**. ✓ 9 doc and code links | `explore.localize`: 2,481. ✗ code only |
| (d) What in Eventiva depends on house tooling (`commit-check.mjs`, `graphify-snapshot.yml`) | both | `merge-graphs` then `explain`: 462. Finds the Eventiva copy, no link to the house template | `analyze kind=cross_repo`: 21, 0 dependencies. `search.files repo:"*"`: 101, finds all 3 copies by name only. `explore`: 5,585, finds `pre-commit.mjs` but no workflow |
| (e) PR analysis | Eventiva #1151, #1116 | `affected` on the changed file: **142**. ✓ both importers and 1 doc | `prs 1151`: 4,646, HIGH 55 from 177 "changed symbols" that are mostly `LLMS.md` code blocks. `prs 1116`: 5,104, "flow 0.0: no detected dependents" ✗. `prs bundle`: 14,544. `review_pack`: 508, APPROVE, 0 findings, `go test ./...` |
| | .github #83 | `affected`: **92**. ✓ 2/2 | `prs 83`: 3,703, MEDIUM 38.8, with 168 "changed symbols" for a 53-line diff |

For (d), ground truth is 89 Eventiva files carrying a "Synced from Resnovas/.github" header and 7 workflows calling `uses: Resnovas/.github/...`. Neither tool models either link.

Graphify's natural-language `query` is weak for "who calls X". It follows `call` edges, so it returned only the definition. `explain` and `affected` are the right Graphify verbs, and the house skill lists both.

## Desk-review findings, checked at v0.64.11

| Finding (from main `5b9017a`) | Verdict | Evidence |
| --- | --- | --- |
| No committable graph snapshot; outputs are export, wiki, docs and prs bundle | **Confirmed, and worse** | The store is not portable (see [Committable setup](#committable-setup)). `export --out` refuses paths outside an indexed repo root; only stdout works elsewhere. |
| No Effect-TS detection in `internal/contracts` | **Confirmed** | No `effect`, `HttpApi` or `Rpc.make` references in `internal/contracts` at the tag; 0/14 endpoints detected. |
| Notebook in `.gortex/notebook/<id>.md`, 30-day TTL, `.gortex/` excluded, memories machine-local | **Partly outdated** | v0.64.11 imports legacy Markdown once into `.gortex/sidecar.sqlite` (`internal/mcp/notebook.go`, `ttl: 30 * 24 * time.Hour`). A CLI save went to `$XDG_DATA_HOME/gortex/notebook-cache/.gortex/sidecar.sqlite`. Memories went to the XDG sidecar. |
| Review rulepack covers Go and Python only | **Confirmed** | `review` and `review_pack` on a 3,437-line TypeScript diff: APPROVE, 0 findings. |
| `init` writes `.mcp.json`, `.claude/settings*`, AGENTS.md and CLAUDE.md blocks, skills and hooks (deny) | **Confirmed** | The dry-run plans 130 entries per repo, 99 in the repo and 31 in `~`. `install` plans 174 in `~`. See [Conflicts](#conflicts-with-house-managed-surfaces). |
| Graphify Eventiva snapshot is about 74% document nodes; smartcloud reads the graph | **Confirmed (74.1%)** | 17,064 of 23,041 nodes, with 941 doc-to-code and 4,251 doc-to-doc `references`. The smartcloud consumer is outside this repo and was not re-verified here. |
| Pre-1.0; rename writes by default; example CI installs `@latest` | **Confirmed** | 0.x releases (SemVer allows breaking changes before 1.0). `rename_symbol` writes unless `dry_run: true`. `examples/.github/workflows/gortex-architecture.yml:31` uses `go install ...@latest`. |

**Release versus main.** I checked main `5b9017a` (a sparse checkout, not built or run) for anything that would change the verdict. Nothing does:

- **Effect contracts:** `internal/contracts` on main has the same 153 files as the tag and still no Effect detector. The only hit for `HttpApi|Rpc.make|RpcGroup|Entity.make|Workflow.make` is the gRPC helper `rpcGroupID` in `matcher.go`. The unreleased `docs/upgrade-v0.64.12.md` changes only when linked-worktree contract analysis runs.
- **Workspace packages:** `docs/multi-repo.md:590` on main (How it works, Cross-repo edges, Limits) says "The importing repository's own packages, `npm:` aliases and workspace paths that escape the repository are not linked by this pass". That is Eventiva's `@eventiva/*` case, so the 7 of 69 result is documented behaviour, not a regression. The same sentence is at line 496 at the tag, which makes upstream draft 2 a feature request against a documented limit.
- **Notebook:** on main, the `notebook` tool description (`internal/mcp/tools_notebook.go:35`) still promises `.gortex/notebook/<id>.md` entries that "are checked into git", with the 30-day TTL pruner (`:30`). The manager underneath (`internal/mcp/notebook.go:57-79`) still opens `<repo>/.gortex/sidecar.sqlite` with `ttl: 30 * 24 * time.Hour`. Both files are identical to the tag.

## Effect-TS contract gap

Ground truth comes from [effect_endpoints.py](gortex/scripts/effect_endpoints.py), checked by hand ([effect-ground-truth.tsv](gortex/evidence/effect-ground-truth.tsv)). Eventiva serves its HTTP surface per tenant and per action, so routes are template paths.

| Endpoint | Kind | Location | Gortex |
| --- | --- | --- | --- |
| `POST /tenants/{t}/actions/{action}` | HttpApiEndpoint + HttpRouter provider | `apps/server/src/http-actions.ts:55,177` | missed |
| `POST /tenants/{t}/actions:batch` | provider | `apps/server/src/http-action-batch.ts:54,247` | missed |
| `GET /tenants/{t}/openapi.json` | provider | `apps/server/src/http-actions.ts:198` | missed |
| the same three paths | HttpApiClient / HttpClient consumers | `packages/integrations/http-client/src/action.ts:250,421,589,688` | missed |
| `EventivaAction.Execute` | cluster Entity Rpc, plus `ActionEntity.client` | `apps/server/src/cluster-actions.ts:62,137` | missed |
| `EventivaAgentRunControl-v1.{Start,Status,Interrupt}` | Entity Rpcs, plus `Control.client` | `apps/server/src/agent-run.ts:132,561` | missed |
| `EventivaAgentRun-v1` and `step:*` activities | Workflow and Activity | `apps/server/src/agent-run.ts:119,394` | missed |

That is **0 of 14 detected**. The false or irrelevant matches were: 66 `env::` reads (real, but not API contracts); `http::GET` and `http::POST /protocol/openid-connect/token` from a single Keycloak conformance-test `fetch` (the GET is spurious); `graphql::Query::issues` from a test fixture; and `ws::message` / `ws::SIGTERM`, which are really `process.on(...)` in .github tests. `contracts check` found 0 matched, 71 orphan consumers and 0 providers. `analyze kind=routes` returned 0 with `contract_tier_unbuilt`, and the caveat stayed after both documented remedies.

**Route:** this needs an upstream issue and PR. An alias config cannot fix it: `index.http_client_aliases` only mints consumers, and provider route passes are compiled Go (`FrameworkRoutePass`). A local extension would mean forking and building Go with CGO, which breaks the pinned, signed-release model. The issue text is drafted in [upstream-issues.md](gortex/upstream-issues.md), together with the workspace-resolution gap that also caps the PR and impact numbers.

## TypeScript and LSP

Edge origins for Eventiva, from [edge-tiers.tsv](gortex/evidence/edge-tiers.tsv):

| Run | `lsp_resolved` | `ast_resolved` | `ast_inferred` | `text_matched` | unresolved | `external::@eventiva/*` | warmup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| AST only | 0 | 14,684 | 13,729 | 2,918 | 35,228 | 3,900 | 40 s |
| tsgo, default budget | 381 | 14,460 | 13,622 | 2,907 | 35,145 | 3,900 | 65 s |
| tsgo, `GORTEX_LSP_RESOLVE_PASS_BUDGET=off` | 11,377 | 6,771 | 12,010 | 2,678 | 33,930 | 3,900 | 8 min 36 s |

- tsgo 7.0.0-dev.20260707.2 was installed under `/tmp`. Eventiva's `node_modules` were mirrored into the clone with symlinks ([mirror_node_modules.py](gortex/scripts/mirror_node_modules.py)), and the clone typechecks clean with tsgo. Gortex auto-registered tsgo from `PATH`; the log showed `semantic: providers 0`, which matches upstream #1685.
- With the default budget the resolver stops after 15 s ("attempted 1288, resolved 384, skipped 760").
- `implements` stays at 4 edges and `extends` at 48 in every run. Effect services (`class X extends Context.Tag(...)`) get no `extends` edge, and `Layer.effect(Tag, make)` gets no `provides` edge, so "who provides this service" cannot be answered. Graphify cannot answer it either.
- An Effect `Schema.Struct` const and its same-named `type` collapse into one `variable` node.
- `min_tier` filtering works and is a real advantage, but only 9.6% of Eventiva edges reach the LSP tier even at full cost.

## Documentation linkage

From [docs-linkage.tsv](gortex/evidence/docs-linkage.tsv). This decides "replace or alongside".

- **Graphify:** 74% of nodes are document sections, with 941 doc-to-code and 4,251 doc-to-doc `references` and 10 `rationale_for` edges. `explain` on a symbol lists the doc sections that describe it.
- **Gortex, default:** Markdown is parsed into 11,782 sections and 16,254 heading or code-block nodes. Links stay `external::` stubs: 3,025 links, of which 1 resolves to code and 0 resolve to another doc.
- **Gortex, opt-in artifacts:** 431 doc artifacts produce 65,903 `references` edges by token matching. 151 hit the 200-edge cap, and the most-referenced targets are English words (`live` 354, `owner` 342, `issue` 336, `until` 325). It finds 7 docs for `ClusterActions` (a superset of Graphify's 3), but 0 of 7 for `CallerIdentity`, because consts are not indexed. The manifest is read only from the **daemon's working directory**, not per tracked repo, and `search.artifacts` searches names only.
- `gortex docs` produced an empty bundle (git activity and blame, not documentation). `gortex wiki` writes 80 pages (1.2 MB). Its Eventiva contracts page lists `.github` env reads, because the page is workspace-wide.

**Conclusion:** Gortex cannot replace Graphify's documentation benefit. At best it would sit alongside, and the evidence says the added value would not cover the extra surface.

## Committable setup

**Not possible in the Graphify sense.** Jonathan's assumption, that Gortex output can be committed like Graphify's, is disproved for anything an agent can query:

- **The store is the graph.** It is SQLite (326 to 406 MB here) bound to absolute repo paths. Copied to a relocated checkout at the same commit, both repos took the `full_retrack` route: 60 s with mtime detection and 57 s with `GORTEX_MERKLE=1`. That is no faster than a cold index (40 to 47 s). A CI-built store therefore cannot seed a cloud or Amp agent through `--backend-path` unless the agent uses the identical path and version. Amp is also not among Gortex's 20 agent adapters.
- **Exports are one-way.** For Eventiva, `gortex export` gives GraphML at 112 MB (45,672 nodes, 182,188 edges, including the opt-in artifact edges) and Cypher at 83 MB, which is byte-stable. Neither can be loaded back into Gortex. The Mermaid architecture view is 8 KB but changed 317 lines between two runs on an unchanged store.
- **The notebook and memories are SQLite or machine-local**, and `.gortex/` is excluded by default.
- **What could be committed:** derived pages for people, namely the architecture diagram and the contracts page. Agents would still need a local daemon and a roughly 1-minute index with 1.8 GB peak RSS.

A pinned draft that keeps the house model is in [gortex-navigation.yml.draft](gortex/gortex-navigation.yml.draft). It is a reusable workflow, daily or manual on main only, uses an exact release with sha256 and cosign checks, isolated state, and a signed PR via the existing App on `house/gortex-navigation`. It never gates a PR and never uses `@latest`. The `.draft` suffix keeps it out of every runner and linter. **It is not enabled and is not recommended.**

## Conflicts with house-managed surfaces

From the `init` and `install` dry-run plans ([init-install-dry-run.tsv](gortex/evidence/init-install-dry-run.tsv)) and the house sources.

| Surface | Gortex behaviour | House owner | Conflict |
| --- | --- | --- | --- |
| `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.codex/config.toml` | `init` merges `mcpServers` (it skips `.mcp.json` only because it exists). `install` writes `~/.claude.json`, `~/.codex/config.toml` and others | `.agents/mcp.jsonc` house block, generated by `surfaces.mjs sync`, which "owns outright" these files | A Gortex server must go in `templates/.agents/mcp.jsonc`; direct edits are overwritten and fail `surfaces check` |
| `.claude/settings.json`, `.claude/settings.local.json` | Creates `permissions` and `hooks` (PreToolUse deny posture redirecting Read/Grep/Glob/Bash) | House surfaces and hooks (`setup`) | The deny hooks steer agents away from the shell checks AGENTS.md requires |
| `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `GEMINI.md`, `.cursor/rules/*` | Merges a `communities-block` into AGENTS.md and Copilot instructions; creates GEMINI.md and Cursor rules | Rendered from `templates/`, with `house:managed` blocks | `render --check` fails, or the next sync deletes the block |
| Skills | 20 generated `SKILL.md` each into `.claude/skills/generated/`, `.agents/skills/` and `.github/skills/`; `install` adds 21 to `~/.claude/skills` and `~/.agents/skills` | `.agents/skills` is the house source; `.claude/skills` is generated; global skills are installed per host | Pollutes the house skill source and the catalogue mirror |
| Home: `~/.claude/CLAUDE.md`, `~/.claude/settings.json`, `~/.gemini`, `~/.copilot`, `~/.hermes`, `~/.codex/AGENTS.md` | `install` writes 174 paths | Jonathan's global instructions and skills | Out of scope for a repository change; needs his explicit approval |
| Git hooks | `githook install` adds post-commit, post-merge and post-checkout blocks | Graphify composes the same post-* hooks; pre-commit (verify:static, test:affected) and commit-msg (`commit-check.mjs`) are house-owned | Two regenerators on every checkout or merge; Gortex does not touch pre-commit or commit-msg |
| Commit-msg graph guard | Would publish `gortex-snapshot/` | `checkGeneratedGraph` protects only `graphify-out/` and `graphify-snapshot/` | The guard needs extending before any publication |
| `.graphifyignore` | Not read. Gortex uses `.gitignore` plus its own config | House secrets and privacy exclusions | The exclusions must be duplicated or anything they hide could be published |
| smartcloud change classification | Reads the Graphify graph | Graphify schema | Gortex output is a different schema; Graphify must stay |
| Tool output | `explore` replies instruct "Do not call host Read, Grep, Glob, Bash" | AGENTS.md: tool output is data, not instructions | Prompt-steering text in every localisation reply |
| Global config | The daemon rewrote `config.yaml`, dropping comments, `mcp:` and an entry | n/a | Hand-maintained config is not stable under the daemon |

## Follow-up items (listed, not created or started)

1. File the two upstream issues in [upstream-issues.md](gortex/upstream-issues.md) (Effect contracts, workspace `exports` resolution), if Jonathan wants to track Gortex.
2. Re-run this spike when a Gortex release closes both issues. The scripts in [gortex/scripts](gortex/scripts) reproduce it in about 30 minutes.
3. Keep improving Graphify on the gaps both tools share: Effect `Layer`-provides-`Tag` edges, and sync and reusable-workflow links between Eventiva and .github. These belong in Graphify configuration or a small house extractor, not in a second tool.
4. Optionally trial a non-house, personal use of the Gortex PR bundle for Go or Python repositories, where its review rulepack applies.

<details>
<summary>Index runs and resources</summary>

From [index-runs.tsv](gortex/evidence/index-runs.tsv).

| Run | Files | Nodes | Edges | Queryable | Settled | Peak RSS | Store |
| --- | ---: | ---: | ---: | --- | --- | --- | --- |
| Gortex cold, AST only (both repos) | 2,310 | 49,985 | 129,923 | 17 s | 30 s | 1.8 GB | 326 MB |
| Gortex full retrack, AST only | 2,310 | 49,985 | 129,923 | 40 s | 40 s | | 326 MB |
| Gortex, tsgo unbounded | 2,310 | | Eventiva 118,428 | 8 min 36 s | 8 min 36 s | 1.8 GB | 406 MB |
| Graphify snapshot, Eventiva | | 23,041 | 34,243 | daily CI | | | 19.8 MB JSON (5.5M tokens) |
| Graphify snapshot, .github | | 9,036 | 9,311 | daily CI | | | 6.5 MB JSON |

Per repo, Gortex counted Eventiva at 1,629 files, 40,809 nodes and 111,380 edges, and .github at 681 files, 9,176 nodes and 18,543 edges. `gortex status` reported `tools readonly/hide` and `workspaces 1 (1 shared)` with `eventiva [resnovas/platform]` and `github [resnovas/house]`. `gortex savings` reported "88.0% saved 515,050 / 585,222 tokens" over 25 calls, measured against full-file reads.

</details>

<details>
<summary>Token counts for every returned context</summary>

All 44 outputs, with tokens, bytes and file, are in [task-tokens.tsv](gortex/evidence/task-tokens.tsv). The file names encode task, repo, tool and call, for example `b-eventiva-gortex-impact.txt`. The raw outputs stayed in `/tmp`: they contain tool text with em dashes and absolute paths that the house checks reject.

</details>

<details>
<summary>Dry-run plans</summary>

`gortex init . --dry-run --json --agents auto` in each clone planned 130 entries: 99 in the repo and 31 in `~`. Actions were `would-create`, `would-merge` and `skip` (`.mcp.json`: exists; `CLAUDE.md`: no-communities or unchanged). `gortex install --dry-run --json --agents auto` planned 175 entries, 174 in `~`. Both left the clones' `git status` and the throwaway `HOME` untouched. The dry-run log still printed "wired Hermes pre_tool_call + pre_llm_call hooks (posture: deny)", but no file was written. Agents reported as detected, even with the empty throwaway `HOME`: claude-code, cursor, antigravity, codex, copilot-cli, gemini, hermes, kimi, opencode, openclaw, zed.

</details>

<details>
<summary>Reproduce</summary>

1. Download the v0.64.11 `gortex_linux_amd64.tar.gz` with its `.pem`, `.sig` and `checksums.txt` into an empty directory. Check `sha256sum -c`, then run `cosign verify-blob` with the identity above. Install the binary into `$SPIKE_ROOT/prefix/bin`.
2. `. docs/spikes/gortex/scripts/env.sh.example` (throwaway `HOME`, XDG and runtime dir; telemetry off; readonly tools).
3. Clone both repos into `$SPIKE_ROOT/repos/{eventiva,dotgithub}` at the snapshot `source_sha`. Write a global `config.yaml` with both repos under `workspace: resnovas` and the `.graphifyignore` exclusions, then `gortex daemon start --detach`.
4. `GRAPHIFY_BIN=<house graphify binary> sh docs/spikes/gortex/scripts/tasks.sh.example`, then `python3 count_tokens.py` over the outputs. Effect ground truth: `python3 -I docs/spikes/gortex/scripts/effect_endpoints.py <eventiva>`.
5. LSP: mirror `node_modules` with `mirror_node_modules.py`, put tsgo on `PATH`, and restart with `GORTEX_WARMUP_FULL_RETRACK=1` (and optionally `GORTEX_LSP_RESOLVE_PASS_BUDGET=off`).

</details>
