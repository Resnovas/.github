## Reference source under externals/

Reference source is one submodule per upstream under `externals/<name>`, pinned to the exact release commit, declared in `.gitmodules` with `update = none` (required) and optional repeatable `sparse` paths. Never copy upstream files into the tree or add a subtree. `tools/dev/externals.mjs` owns the workflow and is synced whole:

- `sync` (run by `node --run setup` through `surfaces.mjs install`): for each submodule, `git init`, promisor remote, `fetch --depth 1 --filter=blob:none origin <pin>`, `sparse-checkout set --no-cone`, detached checkout, `submodule absorbgitdirs`. Idempotent; it refuses a non-empty non-checkout directory.
- `check` (run by `surfaces.mjs check`, so `node --run check`): fails on a missing gitlink or url, on `update` other than `none`, on a stale pin or differing sparse paths, and on an empty checkout outside CI. On CI (`CI` set) an empty checkout is a note.

Add one by editing `.gitmodules` and recording the gitlink with `git update-index --add --cacheinfo 160000,<commit>,externals/<name>`; pin peeled tags or npm `gitHead`, never a branch. Workflows keep `actions/checkout` submodules off; a job that needs the source runs `node tools/dev/externals.mjs sync`. Bots, scanners, Graphify and the licence and commit checks keep skipping `externals/`.

```ini
[submodule "typescript"]
	path = externals/typescript
	url = https://github.com/microsoft/TypeScript
	update = none
	sparse = /src/
```

People docs: docs/externals.md. Rule: templates/.agents/skills/coding-preferences/references/vendoring.md. Tests: test/externals.test.mjs.
