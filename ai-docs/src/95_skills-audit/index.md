## Skills audit

`node scripts/skills-audit.mjs` inventories agent skills and `AGENTS.md`/`CLAUDE.md` rule files, scores each from 0 to 100 on a `claude-md-improver`-style rubric, and recommends keep, fold into `AGENTS.md`, or archive. It runs on Linux and macOS with no dependencies.

- Machine mode (default) scans the user's skill roots (`~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.config/amp/skills`, `~/.gemini/config/skills`, `~/.cursor/skills`, installed Claude Code plugins). `--repo <dir>` scans `.agents`, `.claude`, `.cursor` and `.opencode` skills plus the root rule files. `--personal-only` drops plugin and lockfile-managed skills.
- Only `<root>/<name>/SKILL.md` is a live skill. Symlinks are one skill. Identical copies on another platform are `mirror` (expected), and identical copies on the same platform are `duplicate`. The copy other roots link to is kept.
- Usage comes from local Claude Code, Codex and Antigravity transcripts and `~/.local/state/skills-audit/usage.jsonl`, which the `log-usage` subcommand writes when run as a Claude Code `PostToolUse` hook on `Skill`. With no usage data, usage is unknown, not zero.
- `--archive` (machine mode only, confirmation or `--yes`) moves candidates to `~/.agents/skills-archive/<date>/` with a `manifest.jsonl`. It never deletes, and it never moves plugin skills.
- Three locations only: this computer (`~/.agents/skills`, linked from other agent folders, machine-unique skills only), the house (`templates/.agents/skills`, synced, never installed globally; coding preferences are references inside `coding-preferences`), and the repository's own `.agents/skills`. `lint` reports violations and description problems as `file:line: severity [rule] message` and exits 1 on any error. `--collapse` (confirmation or `--yes`) archives house skills from the computer, moves machine skills into `~/.agents/skills` and links them back, and removes dangling links.
- A description must say when to trigger: `Trigger this if the user says '...'`, `<what>. Use when ...`, `... when the user asks ...`, `Load it whenever you ...` or `only when explicitly requested`. When you add or change a skill, run `node scripts/skills-audit.mjs lint --repo .` and fix every error.
- Scores are text heuristics for a person to review, not a judgement of correctness. Do not delete skills on the score alone.

People docs: docs/skills-audit.md. Libraries: scripts/lib/skills-audit.mjs, scripts/lib/skills-placement.mjs. Tests: test/skills-audit.test.mjs, test/skills-placement.test.mjs.
