# Reference source under externals/

Agents read the real source of the libraries a project leans on. That source lives under `externals/<name>`, as one Git submodule per upstream repository, pinned to the exact commit of the version in use. Only the paths agents need are checked out.

The upstream code stays in its own repository. The project stores a commit pointer per upstream, not a copy of the files. Clones stay small, and CI checkouts and code scanners never see code that is not the project's own.

## Set up a checkout

1. Clone the repository normally. `git clone --recurse-submodules` also works; it skips the reference submodules.
2. Run `node --run setup`. It fetches every submodule under `externals/` at its pin.
3. Run `node --run check` to confirm. It fails while a submodule is missing or at the wrong commit.

Orca, T3 and Codex desktop run setup for every new worktree, so a worktree they create starts with `externals/` ready.

## Add a reference repository

This example adds TypeScript 6.0.3 and checks out only its compiler source.

1. Find the commit for the version you use. For a release tag, use the commit the tag points to:

   ```sh
   git ls-remote https://github.com/microsoft/TypeScript 'refs/tags/v6.0.3^{}'
   ```

2. Add the entry to `.gitmodules`:

   ```ini
   [submodule "typescript"]
   	path = externals/typescript
   	url = https://github.com/microsoft/TypeScript
   	update = none
   	sparse = /src/
   ```

3. Record the pin:

   ```sh
   git update-index --add --cacheinfo 160000,050880ce59e30b356b686bd3144efe24f875ebc8,externals/typescript
   ```

4. Run `node --run setup`, then `node --run check`.
5. Commit `.gitmodules` and `externals/typescript` together.

## Options

Each submodule under `externals/` is a `[submodule "<name>"]` section in `.gitmodules`.

| Key | Required | Default | What it does |
| --- | --- | --- | --- |
| `path` | Yes | None | Where the source goes. It must be under an `externals/` directory. |
| `url` | Yes | None | The upstream's public Git URL. |
| `update` | Yes | None | Must be `none`. This stops `git submodule update` and recursive clones from fetching the whole upstream. `check` fails without it. |
| `sparse` | No | The whole repository | A path to check out, in Git's non-cone sparse-checkout syntax, such as `/src/` or `/packages/core/`. Repeat the key for more paths. |

## Update a pin

1. Move the pointer: run the `git update-index` command from step 3 above with the new commit.
2. If the upstream layout changed, update the `sparse` lines.
3. Run `node --run setup` and `node --run check`, then commit.

The project's diff shows only the pointer. Review the upstream change in the upstream repository, between the old and new commits.

## How setup fetches the source

`node tools/dev/externals.mjs sync` runs as part of `node --run setup`. For each submodule it fetches only the pinned commit, with no history and no file contents, then checks out the `sparse` paths. Git downloads only the files in those paths. TypeScript's `src` takes about 4 seconds and 40 MB, against several gigabytes for a full clone.

`node tools/dev/externals.mjs sync --dry-run` lists what it would fetch.

## On CI

CI checkouts leave submodules out, and they should. `check` notes that `externals/` is not checked out and passes. A job that does need the source runs `node tools/dev/externals.mjs sync` after checkout.

## Common problems

| Message | Cause | Fix |
| --- | --- | --- |
| `externals/<name>: not checked out; run node --run setup` | A fresh clone or worktree. | Run `node --run setup`. |
| `externals/<name>: at <commit>, pinned to <commit>` | Someone moved the pin. | Run `node --run setup`. |
| `set submodule.<name>.update = none` | The `.gitmodules` entry lacks `update = none`. | Add it. |
| `sparse paths differ from .gitmodules` | The `sparse` lines changed. | Run `node --run setup`. |
| `holds files but is not a checkout` | Files sit where the submodule goes, for example an old copied subtree. | Move or delete them, then run setup. |
| `externals/<name>` has the whole upstream | It was fetched with `git submodule update --init` before `update = none` was set. | Delete the directory, then run setup. |
