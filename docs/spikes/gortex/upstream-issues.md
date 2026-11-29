# Draft upstream issues for zzet/gortex (not filed)

Drafted for [HOUSERULES-4](../gortex.md). Nothing here has been filed. Jonathan decides whether to file, and from which account. Each draft was checked against the open issue list on 2026-11-29: no existing issue covers Effect-TS or pnpm workspace package resolution. #1685 already covers `semantic:` being read only from the daemon's own `.gortex.yaml`.

## 1. Contract detection for Effect-TS (`@effect/platform` HttpApi, `@effect/rpc`, `@effect/cluster`, `@effect/workflow`)

**Title:** Contracts: detect Effect-TS HttpApi, Rpc, cluster Entity and Workflow providers and consumers

**Observed (v0.64.11, linux/amd64, pinned and cosign-verified):** On an Effect-TS monorepo (Nx + pnpm), `contracts`, `contracts {action: "check"}` and `analyze kind=routes` report none of the service's real endpoints. The hand-built baseline has 14 endpoints: 3 HTTP provider routes, 3 HTTP client consumers, 4 RPCs on 2 cluster entities with 2 entity-client consumers, and 1 workflow with 1 activity family. Gortex detects 0 of them. `analyze kind=routes` returns 0 routes with the caveat `contract_tier_unbuilt`. That caveat persists after both documented remedies: restarting with `GORTEX_WARMUP_FULL_RETRACK=1`, and untrack then track.

**Expected:** Effect's declarative API surfaces become contracts with canonical IDs, so `contracts check` can pair providers and consumers:

| Effect construct | Role | Suggested canonical ID |
| --- | --- | --- |
| `HttpApiEndpoint.post('name', path)` inside `HttpApiGroup.make(...)` / `HttpApi.make(...)` | provider | `http::POST::<path>` |
| `HttpRouter.post(router, path, handler)` / `HttpRouter.get(...)` | provider | `http::<METHOD>::<path>` |
| `HttpApiClient.make(api)` / `HttpApiClient.endpoint(api, ...)`, `HttpClient` `.get/.post(url)` | consumer | `http::<METHOD>::<path>` |
| `Rpc.make('Name', {...})` in `RpcGroup.make(...)` or `Entity.make('Entity', [...])` | provider | `rpc::<Entity or group>::<Name>` (reuse the gRPC matcher's per-RPC granularity) |
| `Entity.client` / `RpcClient.make(group)` call of `.Name(...)` | consumer | `rpc::<Entity or group>::<Name>` |
| `Workflow.make({ name })`, `Activity.make({ name })` | provider | `workflow::<name>`, `activity::<name>` (mirrors the Temporal taxonomy) |
| `Workflow.execute` / `.poll` callers | consumer | `workflow::<name>` |

Template-literal paths (for example `` `${prefix}/actions/${action.id}` `` where `prefix` is `` `/tenants/${tenant.id}` ``) should normalise to `{p}` segments, as `http_alias.go` already does for consumers.

**Reproduction:** Any repository that defines `HttpApi.make('api').add(HttpApiGroup.make('g').add(HttpApiEndpoint.post('x', '/x')))` and serves it with `HttpApiBuilder` or `HttpRouter`, plus an `HttpApiClient` caller. Track it and run `gortex call contracts --arg action=check`.

**Fix direction:** Add a `FrameworkRoutePass` in `internal/contracts/framework_registry.go` for `@effect/platform` HttpApi/HttpRouter, keyed on import markers from `@effect/platform`, `@effect/rpc`, `@effect/cluster` and `@effect/workflow`. Add an RPC/entity extractor that emits the gRPC-style per-RPC contract type. Consumer-side `index.http_client_aliases` does not reach providers, and there is no configuration-driven route extension, so this needs a code change rather than configuration.

## 2. pnpm workspace packages resolve as `external::` (package.json `exports` with custom conditions)

**Title:** TS resolver: workspace package imports via package.json `exports` custom conditions become `external::` stubs

**Observed:** In a pnpm workspace, packages import each other through their package names, for example `import { CallerIdentity } from '@eventiva/contracts/caller'`. The package's `exports` map `./caller` to `./src/caller.ts` under a custom condition (`"@eventiva/source"`, listed in `tsconfig.base.json` `customConditions`). Gortex binds 3,900 such edges to `external::@eventiva/...` nodes and leaves 35,228 of 118,494 edges `unresolved`. For one contract symbol, `relations.dependents` returns 7 of 69 referencing files, and `change.impact` reports `0 direct dependents ... risk: LOW`. Enabling tsgo with `GORTEX_LSP_RESOLVE_PASS_BUDGET=off` raises recall to 38 of 69, but warmup grows from 40 s to 8 min 36 s and the 3,900 external stubs remain.

**Expected:** Workspace members (`workspace_member` edges already exist) resolve through their `exports` map, honouring `customConditions` from the nearest tsconfig, before falling back to `external::`.

**Fix direction:** Resolve bare specifiers whose package name matches a workspace member through that member's `package.json` `exports` (and `typesVersions`), using the tsconfig `customConditions`, then the default conditions.

## 3. Smaller reports

- **Effect `Context.Tag` / `Layer` services:** `class X extends Context.Tag('id')<X, S>() {}` produces no `extends` edge, and `Layer.effect(X, make)` / `Layer.succeed(X, ...)` produce no `provides` edge. A service's providers cannot be found.
- **`export const X = Schema.Struct(...)` plus `export type X = typeof X.Type`:** only the variable node exists. Artifact reference scanning indexes only functions, methods, types and interfaces, so docs naming such a contract never link (0 of 7 docs).
- **Markdown in PR risk:** `gortex prs` counts every Markdown heading and code block in a changed file as a changed symbol (177 for a 3-fixture change, 168 for a 53-line change), which drives `risk HIGH`. Changed symbols should follow diff hunks.
- **`review_pack` on TypeScript:** it returns `APPROVE` with 0 findings and `verification_command: go test ./...` for a pnpm/Nx TypeScript repository.
- **`gortex export --format mermaid --scope architecture`** is not byte-stable across two runs on an unchanged store (317 changed lines), so committed diagrams churn.
- **Notebook docs:** `features.md` still says notebook entries are Markdown committed to git. v0.64.11 stores them in a SQLite sidecar (`.gortex/sidecar.sqlite`, 30-day TTL), and a CLI save landed under `$XDG_DATA_HOME/gortex/notebook-cache`.
- **`process.on('message')` / `process.on('SIGTERM')`** in Node tests are reported as WebSocket contracts `ws::message` / `ws::SIGTERM`.
- **Daemon rewrites the global config:** after `untrack --confirm` and `daemon reload`, the daemon rewrote `config.yaml`, dropping comments, `mcp:` and the untracked entry. A later `track` then failed with `internal repository mutation coordinator is closed`.
