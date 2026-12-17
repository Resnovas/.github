## Skills audit

`node scripts/skills-audit.mjs` inventories agent skills and `AGENTS.md`/`CLAUDE.md` rule files, scores each from 0 to 100 on a `claude-md-improver`-style rubric, and recommends keep, fold into `AGENTS.md`, or archive. It runs on Linux and macOS with no dependencies.

- Machine mode (default) scans the user's skill roots (`~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.config/amp/skills`, `~/.gemini/config/skills`, `~/.cursor/skills`, installed Claude Code plugins). `--repo <dir>` scans `.agents`, `.claude`, `.cursor` and `.opencode` skills plus the root rule files. `--personal-only` drops plugin and lockfile-managed skills.
- Only `<root>/<name>/SKILL.md` is a live skill. Symlinks are one skill. Identical copies on another platform are `mirror` (expected), and identical copies on the same platform are `duplicate`. The copy other roots link to is kept.
- Usage comes from local Claude Code, Codex and Antigravity transcripts and `~/.local/state/skills-audit/usage.jsonl`, which the `log-usage` subcommand writes when run as a Claude Code `PostToolUse` hook on `Skill`. With no usage data, usage is unknown, not zero.
- `--archive` (machine mode only, confirmation or `--yes`) moves candidates to `~/.agents/skills-archive/<date>/` with a `manifest.jsonl`. It never deletes, and it never moves plugin skills.
- Scores are text heuristics for a person to review, not a judgement of correctness. Do not delete skills on the score alone.

People docs: docs/skills-audit.md. Library: scripts/lib/skills-audit.mjs. Tests: test/skills-audit.test.mjs.
