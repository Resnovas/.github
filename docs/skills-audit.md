# Skills audit

`tools/skills-audit/skills-audit.mjs` takes stock of the agent skills and rule files (`AGENTS.md`, `CLAUDE.md`) on a machine or in a repository. It shows which ones are used, which are copies, and which to keep, fold into `AGENTS.md`, or archive. It runs on Linux and macOS with Node 24 and has no dependencies. It was built for RES-95 so that RES-92 (Resnovas workstation), RES-93 (MacBook Pro) and RES-94 (this repository's house skills) can run it directly.

## Run it

The tool is synced from `Resnovas/.github` `templates/tools/skills-audit/` into every repository, so run it from any checkout:

| Audit | Command |
| --- | --- |
| This machine (RES-92) | `node tools/skills-audit/skills-audit.mjs` |
| A personal machine, ignoring plugin and lockfile-managed skills (RES-93) | `node tools/skills-audit/skills-audit.mjs --personal-only` |
| A repository (RES-94) | `node tools/skills-audit/skills-audit.mjs --repo .` |
| Machine-readable output | add `--json` |
| Only the problems, like a linter (exits 1 on any error) | `node tools/skills-audit/skills-audit.mjs lint` (add `--repo .` for a repository) |
| Put this machine's skills where they belong | `node tools/skills-audit/skills-audit.mjs --collapse` |
| Archive the candidates | `node tools/skills-audit/skills-audit.mjs --archive` |
| Check the skills staged for commit (the pre-commit hook runs this) | `node tools/skills-audit/skills-audit.mjs check --staged` |
| Settle a placement Drex was unsure of | `node tools/skills-audit/skills-audit.mjs decide <skill folder> <location> --reason "..."` |
| Skip the Drex review | add `--no-drex` |
| List every distinct skill this computer can load, plus the house's, to sort through | `node tools/skills-audit/skills-audit.mjs list` (`--csv` adds an empty `decision` column) |

Options: `--since <days>` sets the usage window (default 90). `--budget <chars>` sets the total description budget per platform (default 15000, an assumption: set it to each platform's documented cap when you know it).

## The three locations

A skill lives in exactly one of three places. If it fits none of them, it should not exist.

| Location | Holds | Where |
| --- | --- | --- |
| This computer | Skills that only make sense on this machine, such as `cachyos-system` | `~/.agents/skills` only. Other agent folders (`~/.claude/skills`, `~/.codex/skills` and so on) only link into it. Never copied anywhere else. |
| The house | Skills every repository uses often | `Resnovas/.github` `templates/.agents/skills`, synced into repositories. Never installed in a computer's global folders. Coding preferences are reference files inside the single `coding-preferences` skill, never skills of their own. |
| This repository | Skills only this repository uses, and uses often | The repository's own `.agents/skills`. `.claude/skills` holds generated links to it; other host folders are generated from it. |

The tool checks every skill against this and reports each problem as `file:line: severity [rule] message`. Any error makes the command exit 1, so an agent running it knows it has to act. In `Resnovas/.github` the house skill list comes from `templates/.agents/skills`. Other repositories read `tools/skills-audit/house-skills.json`, which `node tools/skills-audit/skills-audit.mjs house-list --write` refreshes in `Resnovas/.github` (a test fails when it is stale).

| Rule | Severity | Meaning and fix |
| --- | --- | --- |
| `house-in-global` | error | A house skill is installed on this computer. `--collapse` archives it. |
| `outside-global` | error | A skill on this computer is outside `~/.agents/skills`. `--collapse` moves it there and links it back, or archives the copy and links it to the existing one. If the copies differ, the message says to compare them first. |
| `dangling-link` | error | A link points nowhere. `--collapse` removes it. |
| `not-a-skill` | warning | A folder in `~/.agents/skills` has no `SKILL.md`, so agents ignore it. Move it out. |
| `plugin-skill` | warning | One per plugin: its skills sit outside the three locations. Uninstall the plugin, or adopt the skills you use in one of the three locations. |
| `host-only`, `host-drift` | error | A repository's host folder has a skill that has no `.agents/skills` source, or differs from its source. Edit the source and run `node tools/dev/surfaces.mjs sync`. |
| `preference-skill` | error | A house skill has the same name as a `coding-preferences` reference. Fold it into that reference. |
| `wrong-place` | error | Drex, or the agent it escalated to, places the skill somewhere else: another location, a `coding-preferences` reference, or nowhere (archive it). |
| `placement-unsure` | error | Drex (or the local model) was unsure and no Claude or Codex agent could settle it. Run `decide`. |
| `drex-unavailable` | warning | Drex could not be reached, so the local model checked the skills. |
| `repo-skill-unused` | warning | A repository's own skill was not used in the window. Archive it, or make it a house skill. |
| `extra-location` | warning | `Resnovas/.github` `skills/` is not one of the three locations. Move each skill, or remove it. |

### Descriptions

Every skill must be invokable by the agent and must say when to trigger it. The description lint finds the trigger in any of these shapes:

- `Trigger this if the user says 'catch up' or 'catch me up'.`
- `Take over existing work. Use when the user asks to take over a PR, branch, or agent thread, or requests a takeover.`
- `... when the user asks ...`, `Load it whenever you ...`, or `... only when explicitly requested.`

| Rule | Meaning |
| --- | --- |
| `description-missing`, `description-length` | No description, or longer than 120 characters (`--max-description` changes it). Agents load every description on every turn, so it says only what the skill does and when to trigger it; detail goes in the body. |
| `description-budget` | Repository mode only: one platform's descriptions together exceed `--budget` (default 15000 characters). Shorten descriptions or remove skills. |
| `front-matter`, `front-matter-key` | `SKILL.md` has no `---` front matter block (error), or a key agents do not read (warning). |
| `description-trigger` | Nothing says when to trigger the skill. |
| `description-trigger-vague` | The trigger names nothing concrete, such as `Use when needed.` |
| `description-person` | The description starts in the first or second person. Write it in the third person. |
| `agent-invokable` | `disable-model-invocation` is set. |
| `name-format`, `name-folder` | The name is not lower-case words joined by hyphens, or does not match its folder. |

In a synced repository, the house skills the sync put there are ignored: no lint, no Drex review, and the report keeps them. `Resnovas/.github` checks them at their templates. A skill counts as the house's when its folder, or else its front-matter name, is in the house list.

### Collapsing this computer

`--collapse` turns the machine-mode problems into a plan: archive house skills, move machine skills into `~/.agents/skills` and link them back, archive extra copies, and remove dangling links. It prints the plan and asks for confirmation. Without a terminal it needs `--yes`. Everything goes to `~/.agents/skills-archive/<date>/` with a `manifest.jsonl`, and nothing is deleted. Run `lint` again afterwards to see what is left, which is usually descriptions to rewrite.

## Drex placement review

The text lint can tell whether a description names a trigger. Whether a skill is really machine-only, house-wide, a coding preference, specific to one repository, or not worth keeping is a judgement, so the tool asks [Drex](https://console.nace.ai), Nace.AI's decision model, as a five-way choice: `computer`, `house`, `coding-preference`, `repository` or `none`. The skill's location is where it sits now: `~/.agents/skills` is `computer`, `templates/.agents/skills` in `Resnovas/.github` is `house`, and a repository's own `.agents/skills` is `repository`. Plugin skills, host copies and house skills synced into a repository are not reviewed.

- **Key.** The tool reads `DREX_API_KEY` (or `NACE_API_KEY`), then `api_key` in `~/.drex/config.toml`, then the `API Key` field of the `Drex Key` item in the `AI Agents Vault` Proton Pass vault (`SKILLS_AUDIT_DREX_VAULT`, `SKILLS_AUDIT_DREX_ITEM` and `SKILLS_AUDIT_DREX_FIELD` change the names). It never writes the key anywhere.
- **What is sent.** The skill's name, description, current location and the first 2000 characters of its body, with the rules and recent precedents. Nothing else from the repository.
- **Cache.** Settled answers are kept in `~/.local/state/skills-audit/drex-cache.json`, keyed by the skill's content, its location and the prompt version. Each run sends only new or changed skills.
- **Unsure.** Drex is sure when its top answer reaches 0.70 and leads the next by 0.20. Otherwise the tool asks a local agent: `claude -p --safe-mode --strict-mcp-config --tools ""` (no tools, plugins or MCP servers), then `codex exec --sandbox read-only`. `SKILLS_AUDIT_AGENT=claude`, `codex` or `none` picks one. If neither answers, the skill fails with `placement-unsure` until someone runs `decide`.
- **Without Drex** (no key, or Drex fails), a local naive Bayes model answers. It trains on every settled placement: the seed, agent and `decide` precedents, and every answer Drex was sure of (`~/.local/state/skills-audit/examples.jsonl`). Each run it measures itself on examples it has not seen, and it answers alone only once its sure answers are right 90% of the time over at least 10; until then its answers go to an agent like an unsure Drex answer. Local answers are asked of Drex again once Drex is reachable. A `drex-unavailable` warning reports the fallback and the model's score.
- **Learning.** Drex has no fine-tuning API, so it learns from precedents in the request. Every agent or `decide` answer is appended to `~/.local/state/skills-audit/precedents.jsonl`, and the newest 24 precedents, after the shared seed in `tools/skills-audit/precedents.jsonl`, go with every later request. To share a lesson with every machine, add it to the seed in `Resnovas/.github` `templates/tools/skills-audit/precedents.jsonl`.

### The pre-commit hook

`node --run setup` installs the house pre-commit hook. After `verify:static` and `test:affected`, it runs `check --staged` whenever a commit adds or changes files under `.agents/skills/<name>/` or `skills/<name>/`: the description lint plus the Drex review, for those skills only. Any error stops the commit, so no skill lands without Drex agreeing it is in the right place. A repository whose pre-commit hook is its own, such as the one that holds `~/.agents`, can call `node <checkout of Resnovas/.github>/tools/skills-audit/skills-audit.mjs check --staged` from it.

## What it scans

- **Machine mode** looks in `~/.agents/skills`, `~/.config/agents/skills`, `~/.config/amp/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, `~/.cursor/skills`, `~/.config/opencode/skills` and `~/.copilot/skills`, and in plugins: Claude Code's installed plugins, the newest generation (`<id>~gN`) of each plugin synced from claude.ai (`~/.claude/plugins/synced`), the newest cached version of each Codex and Cursor plugin (Codex plugins not enabled in `~/.codex/config.toml` are marked), and Antigravity's built-in skills. Plugin skills may be nested in category folders. Marketplace clones, staging and trash folders are not loaded by any agent, so they are skipped. It reads the user-level rule files `~/.claude/CLAUDE.md`, `~/.agents/AGENTS.md`, `~/.codex/AGENTS.md`, `~/.config/amp/AGENTS.md` and `~/.gemini/GEMINI.md`.
- **Repo mode** looks in `.agents/skills`, `.claude/skills`, `.cursor/skills` and `.opencode/skills`, and reads the root `AGENTS.md` and `CLAUDE.md`.
- Only `<root>/<name>/SKILL.md` counts. Agents load nothing deeper, so the audit skips nested catalogues such as `~/.agents/skills/upstream/`.
- `--personal-only` drops plugin skills and any skill named in `~/.agents/.skill-lock.json` or `~/.agents/skills-lock.json`.

## Usage data

Usage comes from local logs only, and covers the `--since` window:

- Claude Code transcripts (`~/.claude/projects/**/*.jsonl`): `Skill` tool calls and `/name` commands.
- Codex sessions (`~/.codex/sessions/`) and Antigravity transcripts (`~/.gemini/antigravity*/brain/*/transcript.jsonl`): reads of `skills/<name>/SKILL.md`, counted once per session.
- The hook log `~/.local/state/skills-audit/usage.jsonl` (below). A call that is in both the log and a transcript counts once.

Amp threads are not read yet. If no usage data is found at all, usage is scored as unknown instead of zero.

## Keep usage history

Claude Code deletes old transcripts after `cleanupPeriodDays`. To keep a permanent record, add this `PostToolUse` hook to `~/.claude/settings.json`. Use the absolute path of your checkout:

```json
{
  "hooks": {
    "PostToolUse": [
      { "matcher": "Skill", "hooks": [{ "type": "command", "command": "node /path/to/Resnovas/.github/tools/skills-audit/skills-audit.mjs log-usage" }] }
    ]
  }
}
```

The hook appends one line per call: time, skill, session, tool-use ID and working directory. It always exits 0, so it never blocks the agent.

## Scores and recommendations

Each skill gets a score from 0 to 100, modelled on Anthropic's `claude-md-improver` rubric: trigger clarity 20, non-overlap 15, usage 20, conciseness 15, currency 15 and actionability 15. Rule files are scored on the `claude-md-improver` criteria themselves: commands 20, architecture 20, non-obvious patterns 15, conciseness 15, currency 15 and actionability 15. Findings include:

- broken file references (backticked paths with a known extension or trailing slash, and `@` imports, that resolve nowhere),
- generic filler and template boilerplate,
- lines repeated across rule files,
- descriptions over 1024 characters, and platforms whose descriptions together exceed the budget.

How skills relate:

| Flag | Meaning |
| --- | --- |
| `duplicate` | Same content as another skill on the same platform. The copy other roots link to is kept. |
| `shadowed` | Same name as an earlier skill on the same platform, with different content. |
| `mirror` | Same content on another platform, such as a `.claude/skills` link to `.agents/skills`. This is expected. |
| `diverged` | Same name on another platform, with different content. |
| `overlap` | The descriptions share at least half their key words, so they may trigger on the same requests. |

Symlinks, such as `npx skills` installs, are the same skill and are not flagged.

The recommendation is **archive** for a duplicate or shadowed copy, or for a skill that was not used in the window and scored under 50. It is **fold** for a skill with fewer than 20 lines and no supporting files. Everything else is **keep**. These are heuristics for a person to review. They say nothing about whether a skill's advice is right.

## Archiving

`--archive` works in machine mode only. It shows the plan, asks for confirmation (or takes `--yes`) and moves each candidate to `~/.agents/skills-archive/<YYYY-MM-DD>/<platform>/<name>`, recording each move in that day's `manifest.jsonl`. Nothing is deleted. To restore a skill, move it back. Plugin skills are never moved: uninstall the plugin instead. To remove a skill from a repository, change it at its source and render, because `.claude/skills` copies are generated.

## Not done yet

RES-95 also asks for these. They are still open:

- adopting `npx skills` as the standard installer, which is a new dependency and needs approval,
- trigger evaluation tests for the kept house skills,
- a monthly digest in `nod` (n8n).
