# Skills audit

`scripts/skills-audit.mjs` takes stock of the agent skills and rule files (`AGENTS.md`, `CLAUDE.md`) on a machine or in a repository. It shows which ones are used, which are copies, and which to keep, fold into `AGENTS.md`, or archive. It runs on Linux and macOS with Node 24 and has no dependencies. It was built for RES-95 so that RES-92 (Resnovas workstation), RES-93 (MacBook Pro) and RES-94 (this repository's house skills) can run it directly.

## Run it

From a checkout of `Resnovas/.github`:

| Audit | Command |
| --- | --- |
| This machine (RES-92) | `node scripts/skills-audit.mjs` |
| A personal machine, ignoring plugin and lockfile-managed skills (RES-93) | `node scripts/skills-audit.mjs --personal-only` |
| A repository (RES-94) | `node scripts/skills-audit.mjs --repo .` |
| Machine-readable output | add `--json` |
| Archive the candidates | `node scripts/skills-audit.mjs --archive` |

Options: `--since <days>` sets the usage window (default 90). `--budget <chars>` sets the total description budget per platform (default 15000, an assumption: set it to each platform's documented cap when you know it).

## What it scans

- **Machine mode** looks in `~/.agents/skills`, `~/.config/agents/skills`, `~/.config/amp/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, `~/.cursor/skills` and the skills of installed Claude Code plugins (from `~/.claude/plugins/installed_plugins.json`). It reads the user-level rule files `~/.claude/CLAUDE.md`, `~/.agents/AGENTS.md`, `~/.codex/AGENTS.md`, `~/.config/amp/AGENTS.md` and `~/.gemini/GEMINI.md`.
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
      { "matcher": "Skill", "hooks": [{ "type": "command", "command": "node /path/to/Resnovas/.github/scripts/skills-audit.mjs log-usage" }] }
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
| `mirror` | Same content on another platform, such as a generated `.claude/skills` copy. This is expected. |
| `diverged` | Same name on another platform, with different content. |
| `overlap` | The descriptions share at least half their key words, so they may trigger on the same requests. |

Symlinks, such as `npx skills` installs, are the same skill and are not flagged.

The recommendation is **archive** for a duplicate or shadowed copy, or for a skill that was not used in the window and scored under 50. It is **fold** for a skill with fewer than 20 lines and no supporting files. Everything else is **keep**. These are heuristics for a person to review. They say nothing about whether a skill's advice is right.

## Archiving

`--archive` works in machine mode only. It shows the plan, asks for confirmation (or takes `--yes`) and moves each candidate to `~/.agents/skills-archive/<YYYY-MM-DD>/<platform>/<name>`, recording each move in that day's `manifest.jsonl`. Nothing is deleted. To restore a skill, move it back. Plugin skills are never moved: uninstall the plugin instead. To remove a skill from a repository, change it at its source and render, because `.claude/skills` copies are generated.

## Not done yet

RES-95 also asks for these. They are still open:

- adopting `npx skills` as the standard installer, which is a new dependency and needs approval,
- trigger evaluation tests on `eval-harness`,
- a monthly digest in `nod` (n8n).
