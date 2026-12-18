/**
 * @file test/skills-audit.test.mjs
 *
 * Copyright 2026 Jonathan Stevens trading as Resnovas. All rights reserved.
 * Licensed under the Fair Core License, Version 1.0, MIT Future License
 * (FCL-1.0-MIT); see LICENSE. You may not move, change, disable or circumvent
 * the licence key functionality, or modify any part of the software that the
 * licence key protects.
 *
 * Contributions are made under the Developer Certificate of Origin (DCO.md) and
 * the Contributing Guidelines (CONTRIBUTING.md), subject to the Code of Conduct
 * (CODE_OF_CONDUCT.md) and the Cooperation Commitment (COOPERATION_COMMITMENT.md).
 *
 * DELETING THIS NOTICE AUTOMATICALLY VOIDS YOUR LICENSE.
 */

// The audit runs against a synthetic home and repository, never the real machine.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  formatInventory,
  inventory,
  applyArchive, archivePlan, audit, brokenPaths, budgetProblems, descriptionBudget, discoverSkills, display, fillerPhrases, formatReport, lockedSkills,
  logUsage, overlap, parseFrontMatter, relateSkills, ruleFiles, scoreRuleFile, scoreSkill, skillRoots, usageEvents,
} from '../tools/skills-audit/lib/audit.mjs'
/** Paths with forward slashes, so assertions read the same on Windows. */
const posix = (path) => path.replaceAll('\\', '/')

const cli = fileURLToPath(new URL('../tools/skills-audit/skills-audit.mjs', import.meta.url))
const now = Date.parse('2026-12-17T12:00:00Z')
const since = now - 90 * 86400000
const recentTs = '2026-12-10T00:00:00.000Z'
const houseDir = join(mkdtempSync(join(tmpdir(), 'skills-audit-house-')), 'templates/.agents/skills')
mkdirSync(houseDir, { recursive: true })
// The CLI never reaches Drex or Proton Pass from these tests; the Drex tests mock both.
const offline = { SKILLS_AUDIT_PASS_CLI: '', DREX_API_KEY: '', NACE_API_KEY: '' }

const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const skill = (directory, fields, body = 'Body\n') => write(join(directory, 'SKILL.md'), `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join('\n')}\n---\n${body}`)
const steps = (count) => `1. Run \`npm test\`.\n${Array.from({ length: count }, (_, index) => `- step ${index}`).join('\n')}\n`
const used = 'Use when deploying preview builds to the staging cluster before release.'

/** A home with skills on two platforms, a plugin, rule files and every usage log source. */
const fixture = () => {
  const home = mkdtempSync(join(tmpdir(), 'skills-audit-home-'))
  const repo = mkdtempSync(join(tmpdir(), 'skills-audit-repo-'))
  skill(join(home, '.agents/skills/deploy'), { name: 'deploy', description: used }, steps(25))
  skill(join(home, '.agents/skills/tiny'), { name: 'tiny', description: 'Use when naming branches in any repository for consistent history.' }, 'Name branches `type/topic`.\n')
  skill(join(home, '.agents/skills/stale'), { name: 'stale', description: 'Old.' }, `${'filler line\n'.repeat(30)}Always follow best practices. See \`references/gone.md\`.\n`)
  // Sorted before `deploy`, but `deploy` is the linked copy and must be the one kept.
  mkdirSync(join(home, '.agents/skills/copy'), { recursive: true })
  writeFileSync(join(home, '.agents/skills/copy/SKILL.md'), readFileSync(join(home, '.agents/skills/deploy/SKILL.md')))
  mkdirSync(join(home, '.claude/skills'), { recursive: true })
  symlinkSync(join(home, '.agents/skills/deploy'), join(home, '.claude/skills/deploy'))
  skill(join(home, '.claude/skills/tiny'), { name: 'tiny', description: 'Different content here, used when naming branches.' }, steps(25))
  skill(join(home, '.codex/skills/tiny'), { name: 'tiny', description: 'Codex copy.' }, steps(25))
  skill(join(home, '.codex/skills/tiny-two'), { name: 'tiny', description: 'Shadowed codex copy.' }, steps(26))
  write(join(home, '.agents/skills/.hidden/SKILL.md'), 'ignored')
  write(join(home, '.agents/skills/upstream/nested/SKILL.md'), '---\nname: nested\n---\n')
  const plugin = join(home, '.claude/plugins/cache/market/tool/1.0.0')
  skill(join(plugin, 'skills/helper'), { name: 'helper', description: 'Helper.' })
  write(join(home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'tool@market': [{ installPath: plugin }] } }))
  write(join(home, '.claude/CLAUDE.md'), '# Rules\n\nNever push to main because CI deploys it.\n- Run `npm test` before every commit to main.\n')
  write(join(home, '.agents/AGENTS.md'), '# Rules\n\n- Run `npm test` before every commit to main.\n')
  write(join(home, '.agents/.skill-lock.json'), JSON.stringify({ skills: { stale: {} } }))
  const claude = [
    { timestamp: recentTs, message: { content: [{ type: 'tool_use', id: 'tu1', name: 'Skill', input: { skill: 'deploy' } }] } },
    { timestamp: recentTs, message: { content: '<command-name>/deploy</command-name>' } },
    { timestamp: recentTs, message: { content: [{ type: 'text', text: '<command-name>tiny</command-name>' }, { type: 'text', text: 'Skill mention only' }] } },
    { timestamp: '2026-01-01T00:00:00.000Z', message: { content: [{ type: 'tool_use', id: 'old', name: 'Skill', input: { skill: 'deploy' } }] } },
  ]
  write(join(home, '.claude/projects/p/session.jsonl'), `${claude.map((line) => JSON.stringify(line)).join('\n')}\nnot json "Skill"\n`)
  write(join(home, '.claude/projects/p/old.jsonl'), JSON.stringify(claude[0]))
  utimesSync(join(home, '.claude/projects/p/old.jsonl'), new Date('2025-01-01'), new Date('2025-01-01'))
  write(join(home, '.codex/sessions/2026/12/10/rollout.jsonl'), `${JSON.stringify({ timestamp: recentTs, text: 'cat skills/deploy/SKILL.md' })}\ncat skills/deploy/SKILL.md skills\\tiny\\SKILL.md\n`)
  write(join(home, '.gemini/antigravity/brain/abc/transcript.jsonl'), 'read skills/deploy/SKILL.md\n')
  write(join(home, '.gemini/antigravity/brain/abc/other.jsonl'), 'read skills/stale/SKILL.md\n')
  write(join(home, '.local/state/skills-audit/usage.jsonl'), `${JSON.stringify({ ts: recentTs, skill: 'deploy', tool_use_id: 'tu1' })}\n${JSON.stringify({ ts: recentTs, skill: 'deploy', tool_use_id: 'tu9' })}\n{}\n`)
  skill(join(repo, '.agents/skills/repo-skill'), { name: 'repo-skill', description: used }, steps(25))
  skill(join(repo, '.claude/skills/repo-skill'), { name: 'repo-skill', description: used }, steps(25))
  write(join(repo, 'AGENTS.md'), '# Repo\n\nSee `docs/guide.md` and `docs/missing.md`.\n')
  write(join(repo, 'docs/guide.md'), '# Guide\n')
  return { home, repo }
}

test('front matter reads plain, quoted and folded values, and tolerates its absence', () => {
  assert.deepEqual(parseFrontMatter('No front matter').fields, {})
  const parsed = parseFrontMatter('---\n  orphan continuation\nname: "quoted"\ndescription: >\n  folded\n  text\n---\nBody')
  assert.equal(parsed.fields.name, 'quoted')
  assert.equal(parsed.fields.description, 'folded text')
  assert.equal(parsed.body, 'Body')
})

test('roots and rule files cover machine and repository modes', () => {
  const { home, repo } = fixture()
  assert.deepEqual(skillRoots({ mode: 'repo', home, cwd: repo }).map((root) => posix(root.path.slice(repo.length))), ['/.agents/skills', '/.claude/skills', '/.cursor/skills', '/.opencode/skills'])
  const machine = skillRoots({ mode: 'machine', home, cwd: repo })
  assert.equal(machine.at(-1).plugin, 'tool')
  assert.equal(machine.at(-1).managed, true)
  assert.equal(skillRoots({ mode: 'machine', home: repo, cwd: repo }).some((root) => root.managed), false)
  assert.deepEqual(ruleFiles({ mode: 'repo', home, cwd: repo }), [join(repo, 'AGENTS.md')])
  assert.deepEqual(ruleFiles({ mode: 'machine', home, cwd: repo }), [join(home, '.claude/CLAUDE.md'), join(home, '.agents/AGENTS.md')])
})

test('discovery loads only top-level skill folders and names plugin skills by plugin', () => {
  const { home, repo } = fixture()
  const names = discoverSkills(skillRoots({ mode: 'machine', home, cwd: repo })).map((item) => item.name)
  assert.ok(names.includes('tool:helper'))
  assert.equal(names.includes('nested'), false)
})

test('broken paths, filler and overlap use conservative text heuristics', () => {
  const { repo } = fixture()
  assert.deepEqual(brokenPaths('`docs/guide.md` `docs/missing.md` `owner/repo` `https://x.y/z.md`\n@docs/guide.md\n@nope.md', [repo]), ['docs/missing.md', 'nope.md'])
  assert.deepEqual(fillerPhrases('Follow best practices. TODO {{ name }}'), ['follow best practices', 'TODO', '\\{\\{\\}\\}'])
  assert.equal(overlap('short words', 'short words'), 0)
  assert.equal(overlap(used, used), 1)
})

test('relationships separate symlinks, duplicates, mirrors, shadows, divergence and overlap', () => {
  const base = { description: '', body: '', extraFiles: 0 }
  const skills = [
    { ...base, name: 'a', path: '/1', realPath: '/1', platform: 'agents', hash: 'h1', description: used },
    { ...base, name: 'a', path: '/2', realPath: '/1', platform: 'claude', hash: 'h1' },
    { ...base, name: 'b', path: '/3', realPath: '/3', platform: 'agents', hash: 'h1' },
    { ...base, name: 'a', path: '/4', realPath: '/4', platform: 'codex', hash: 'h1' },
    { ...base, name: 'a', path: '/5', realPath: '/5', platform: 'agents', hash: 'h2' },
    { ...base, name: 'c', path: '/6', realPath: '/6', platform: 'gemini', hash: 'h3', description: used },
  ]
  const flags = relateSkills(skills)
  assert.deepEqual(flags.get('/2'), [])
  assert.deepEqual(flags.get('/3').map((flag) => flag.kind), ['duplicate', 'mirror'])
  assert.deepEqual(flags.get('/4').map((flag) => flag.kind), ['mirror', 'mirror', 'mirror'])
  assert.deepEqual(flags.get('/5').map((flag) => flag.kind), ['shadowed', 'diverged', 'diverged'])
  assert.deepEqual(flags.get('/6').map((flag) => flag.kind), ['overlap'])
  const budget = descriptionBudget(skills, 70)
  assert.deepEqual(budget.find((entry) => entry.platform === 'agents'), { platform: 'agents', total: used.length, budget: 70, over: true })
  assert.equal(budget.find((entry) => entry.platform === 'codex').over, false)
})

test('skill scores drive keep, fold and archive recommendations', () => {
  const long = { name: 'x', description: used, body: steps(25), extraFiles: 1 }
  assert.equal(scoreSkill(long, { flags: [], uses: 3, bases: [] }).total, 100)
  assert.equal(scoreSkill(long, { flags: [], uses: 3, bases: [] }).recommendation, 'keep')
  assert.equal(scoreSkill(long, { flags: [], uses: 1, bases: [] }).scores.usage, 12)
  assert.equal(scoreSkill(long, { flags: [{ kind: 'overlap', of: '/y' }], uses: undefined, bases: [] }).scores.nonOverlap, 7)
  const copy = scoreSkill(long, { flags: [{ kind: 'shadowed', of: '/y' }], uses: 3, bases: [] })
  assert.deepEqual([copy.recommendation, copy.reason], ['archive', 'shadowed copy of /y'])
  const bloated = { name: 'x', description: 'Old.', body: `${'line\n'.repeat(600)}Be careful. \`gone/file.md\``, extraFiles: 0 }
  const stale = scoreSkill(bloated, { flags: [], uses: 0, bases: ['/nonexistent'] })
  assert.equal(stale.recommendation, 'archive')
  assert.deepEqual([stale.scores.conciseness, stale.scores.currency, stale.scores.actionability], [0, 10, 0])
  assert.equal(scoreSkill({ ...bloated, body: 'line\n'.repeat(300) }, { flags: [], uses: 0, bases: [] }).scores.conciseness, 8)
  assert.equal(scoreSkill({ ...long, body: 'Short rule.', extraFiles: 0 }, { flags: [], uses: 5, bases: [] }).recommendation, 'fold')
})

test('rule file scores follow the claude-md-improver criteria', () => {
  const strong = `${'- Run `npm test` and never skip `docs/a.md` because CI must pass.\n'.repeat(6)}`
  const full = scoreRuleFile(strong, { bases: [], others: [] })
  assert.deepEqual(full.scores, { commands: 20, architecture: 0, nonObvious: 15, conciseness: 15, currency: 10, actionability: 15 })
  const weak = scoreRuleFile(`${'text\n'.repeat(400)}- Follow best practices.\n`, { bases: [], others: ['- Follow best practices.'] })
  assert.deepEqual(weak.scores, { commands: 0, architecture: 0, nonObvious: 0, conciseness: 0, currency: 15, actionability: 3 })
  const { repo } = fixture()
  const mid = scoreRuleFile(`${'line\n'.repeat(200)}Run \`node x\`. Do not guess. See \`docs/guide.md\`.\n${'Duplicated line that is long enough to be counted here.'}`, { bases: [repo], others: ['Duplicated line that is long enough to be counted here.'] })
  assert.deepEqual([mid.scores.commands, mid.scores.architecture, mid.scores.nonObvious, mid.scores.conciseness, mid.duplicates], [10, 10, 8, 8, 1])
})

test('usage combines Claude, Codex, Antigravity and hook logs without counting one call twice', () => {
  const { home } = fixture()
  const events = usageEvents({ home, since })
  const by = (source) => events.filter((event) => event.source === source).map((event) => event.skill).sort()
  assert.deepEqual(by('claude-code'), ['deploy', 'deploy', 'tiny'])
  assert.deepEqual(by('codex'), ['deploy', 'tiny'])
  assert.deepEqual(by('antigravity'), ['deploy'])
  assert.deepEqual(by('hook'), ['deploy'])
  assert.deepEqual(usageEvents({ home: mkdtempSync(join(tmpdir(), 'skills-audit-empty-')), since }), [])
})

test('locked skills accept object and array lockfiles', () => {
  const { home } = fixture()
  assert.deepEqual(lockedSkills(home), ['stale'])
  write(join(home, '.agents/skills-lock.json'), JSON.stringify({ skills: [{ name: 'deploy' }] }))
  assert.deepEqual(lockedSkills(home), ['stale', 'deploy'])
  write(join(home, '.agents/skills-lock.json'), '{}')
  assert.deepEqual(lockedSkills(home), ['stale'])
})

test('a machine audit reports scores, budgets and personal-only scope', () => {
  const { home, repo } = fixture()
  const options = { mode: 'machine', home, cwd: repo, now, sinceDays: 90, budget: 100, personalOnly: false, houseDir }
  const report = audit(options)
  const find = (name, platform) => report.skills.find((item) => item.name === name && item.platform === platform)
  assert.equal(find('deploy', 'agents').uses, 5)
  assert.equal(report.skills.find((item) => posix(item.path).endsWith('/copy')).recommendation, 'archive')
  assert.equal(find('tiny', 'claude').flags[0].kind, 'diverged')
  assert.equal(find('tiny', 'codex').flags[0].kind, 'diverged')
  assert.ok(report.skills.some((item) => item.name === 'tool:helper'))
  assert.equal(report.rules.find((rule) => rule.path.endsWith('CLAUDE.md')).duplicates, 1)
  const personal = audit({ ...options, personalOnly: true })
  assert.equal(personal.skills.some((item) => item.managed || item.name === 'stale'), false)
  const text = formatReport(report)
  assert.match(text, /skills-audit \(machine mode\): \d+ skills, 2 rule files, \d+ invocations in the last 90 days/)
  assert.match(text, /OVER BUDGET/)
  assert.match(text, /broken paths: references\/gone\.md/)
  assert.match(text, /filler: follow best practices/)
  assert.match(text, /lines duplicated in another rule file/)
})

test('a repository audit without usage scores usage as unknown and keeps host mirrors', () => {
  const { repo } = fixture()
  const report = audit({ mode: 'repo', home: mkdtempSync(join(tmpdir(), 'skills-audit-empty-')), cwd: repo, now, sinceDays: 30, budget: 15000, personalOnly: false, houseDir })
  assert.equal(report.skills.every((item) => item.uses === undefined && item.recommendation === 'keep'), true)
  assert.deepEqual(report.rules[0].broken, ['docs/missing.md'])
  const text = formatReport(report)
  assert.match(text, /no usage data found/)
  assert.match(text, /broken paths: docs\/missing\.md/)
  const overlapText = formatReport({ ...report, skills: [{ ...report.skills[0], flags: [{ kind: 'overlap', of: '/other' }, { kind: 'mirror', of: '/m' }], filler: ['TODO'] }] })
  assert.match(overlapText, /overlap with \/other/)
  assert.match(overlapText, /filler: TODO/)
  assert.doesNotMatch(overlapText, /mirror with/)
})

test('a repository over its total description budget fails the lint, and a machine audit only reports it', () => {
  const { home, repo } = fixture()
  const tight = audit({ mode: 'repo', home: mkdtempSync(join(tmpdir(), 'skills-audit-empty-')), cwd: repo, now, sinceDays: 30, budget: 1, personalOnly: false, houseDir })
  const errors = tight.problems.filter((problem) => problem.rule === 'description-budget')
  assert.ok(errors.length > 0)
  assert.equal(errors[0].severity, 'error')
  assert.equal(posix(errors[0].file), posix(join(repo, '.agents/skills')))
  assert.match(errors[0].message, /over the 1 budget; shorten descriptions or remove skills/)
  const roomy = audit({ mode: 'repo', home: mkdtempSync(join(tmpdir(), 'skills-audit-empty-')), cwd: repo, now, sinceDays: 30, budget: 15000, personalOnly: false, houseDir })
  assert.equal(roomy.problems.some((problem) => problem.rule === 'description-budget'), false)
  const machine = audit({ mode: 'machine', home, cwd: repo, now, sinceDays: 90, budget: 1, personalOnly: false, houseDir })
  assert.equal(machine.problems.some((problem) => problem.rule === 'description-budget'), false)
  assert.deepEqual(budgetProblems([{ platform: 'claude', total: 10, budget: 20, over: false }], '/r'), [])
})

test('archiving moves unmanaged candidates, avoids collisions and records a manifest', () => {
  const { home, repo } = fixture()
  const report = audit({ mode: 'machine', home, cwd: repo, now, sinceDays: 90, budget: 15000, personalOnly: false, houseDir })
  report.skills.find((item) => item.name === 'tool:helper').recommendation = 'archive'
  const existing = join(home, '.agents/skills-archive/2026-12-17/agents/copy')
  mkdirSync(existing, { recursive: true })
  const plan = archivePlan({ skills: [...report.skills, { ...report.skills.find((item) => posix(item.path).endsWith('/copy')) }] }, { home, date: '2026-12-17' })
  const targets = plan.map((move) => posix(move.to.slice(home.length)))
  assert.deepEqual(targets.filter((target) => target.includes('copy')), ['/.agents/skills-archive/2026-12-17/agents/copy-2', '/.agents/skills-archive/2026-12-17/agents/copy-3'])
  assert.equal(targets.some((target) => target.includes('helper') || target.endsWith('/deploy')), false)
  applyArchive(plan.slice(0, 1))
  assert.equal(existsSync(join(home, '.agents/skills/copy')), false)
  assert.ok(existsSync(join(plan[0].to, 'SKILL.md')))
  assert.match(readFileSync(join(home, '.agents/skills-archive/2026-12-17/manifest.jsonl'), 'utf8'), /"reason":"duplicate copy of/)
  assert.throws(() => applyArchive([{ from: join(home, 'missing'), to: join(home, 'archive/x') }]), /ENOENT/)
  assert.equal(display(join(home, 'a/b'), home), '~/a/b')
  assert.equal(display('/elsewhere', home), '/elsewhere')
})

test('the usage hook logs only Skill calls', () => {
  const { home } = fixture()
  assert.equal(logUsage('not json', { home, now }), undefined)
  assert.equal(logUsage(JSON.stringify({ tool_name: 'Bash', tool_input: {} }), { home, now }), undefined)
  const entry = logUsage(JSON.stringify({ tool_name: 'Skill', tool_input: { skill: 'commit' }, session_id: 's', tool_use_id: 't', cwd: '/w' }), { home, now })
  assert.deepEqual(entry, { ts: '2026-12-17T12:00:00.000Z', agent: 'claude-code', skill: 'commit', session: 's', tool_use_id: 't', cwd: '/w' })
  assert.match(readFileSync(join(home, '.local/state/skills-audit/usage.jsonl'), 'utf8'), /"skill":"commit"/)
})

test('the command line reports, validates options, archives on confirmation and never fails the hook', () => {
  const { home, repo } = fixture()
  const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', input, env: { ...process.env, ...offline, SKILLS_AUDIT_HOME: home, SKILLS_AUDIT_HOUSE: houseDir } })
  assert.match(run(['--help']).stdout, /Usage:/)
  assert.equal(JSON.parse(run(['--json', '--repo', repo]).stdout).mode, 'repo')
  assert.equal(run(['--since', '0']).status, 2)
  assert.match(run(['--repo', repo, '--archive']).stderr, /machine mode only/)
  const refused = run(['--archive'], '')
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /Refusing to move skills/)
  assert.match(run(['--archive', '--yes']).stdout, /Done: 3 steps/)
  assert.ok(existsSync(join(home, '.claude/skills/deploy/SKILL.md')))
  assert.match(run(['--archive', '--yes']).stdout, /Nothing to move/)
  assert.equal(run(['extra']).status, 2)
  assert.equal(run(['--archive', '--collapse']).status, 2)
  const lint = run(['lint'])
  assert.equal(lint.status, 1)
  assert.match(lint.stdout, /error \[description-trigger\][\s\S]*\d+ errors, \d+ warnings\./)
  assert.ok(Array.isArray(JSON.parse(run(['lint', '--json']).stdout)))
  assert.equal(run([]).status, 1)
  const collapsed = run(['--collapse', '--yes'])
  assert.equal(collapsed.status, 0)
  assert.match(collapsed.stdout, /Collapse plan:\n {2}(?:move-and-link|archive-and-link): /)
  assert.match(run(['--collapse', '--yes']).stdout, /Nothing to move/)
  const clean = mkdtempSync(join(tmpdir(), 'skills-audit-clean-'))
  assert.match(spawnSync(process.execPath, [cli, 'lint', '--no-drex'], { encoding: 'utf8', env: { ...process.env, ...offline, SKILLS_AUDIT_HOME: clean, SKILLS_AUDIT_HOUSE: houseDir } }).stdout, /No skill problems/)
  assert.equal(run(['log-usage'], JSON.stringify({ tool_name: 'Skill', tool_input: { skill: 'x' } })).status, 0)
  const blocked = mkdtempSync(join(tmpdir(), 'skills-audit-blocked-'))
  write(join(blocked, '.local/state/skills-audit'), 'a file where the state folder should be')
  const failed = spawnSync(process.execPath, [cli, 'log-usage'], { encoding: 'utf8', input: JSON.stringify({ tool_name: 'Skill', tool_input: { skill: 'x' } }), env: { ...process.env, SKILLS_AUDIT_HOME: blocked } })
  assert.equal(failed.status, 0)
  assert.match(failed.stderr, /skills-audit log-usage:/)
})

test('every plugin source counts, at its live version, and the inventory lists each distinct skill once', () => {
  const home = mkdtempSync(join(tmpdir(), 'skills-audit-plugins-'))
  const skill = (path, name, description, extra = '') => write(join(path, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n${extra}---\nBody\n`)
  const synced = join(home, '.claude/plugins/synced/account')
  write(join(synced, 'aaa/plugin.json'), '{"name":"legal"}')
  skill(join(synced, 'aaa/skills/brief'), 'brief', 'Old brief.')
  write(join(synced, 'aaa~g2/plugin.json'), '{"name":"legal"}')
  skill(join(synced, 'aaa~g2/skills/group/brief'), 'brief', 'Draft a legal brief. Use when the user asks for a brief.')
  skill(join(synced, 'bbb'), 'docx', 'Edit Word files. Use when the user asks to edit a .docx file.')
  write(join(home, '.codex/config.toml'), '[plugins."pdf@openai"]\nenabled = true\n')
  skill(join(home, '.codex/plugins/cache/openai/pdf/1.0/skills/pdf'), 'pdf', 'Read PDFs. Use when the user shares a PDF file.')
  skill(join(home, '.codex/plugins/cache/openai/zoom/2.0/skills/zoom'), 'zoom', 'Zoom.')
  write(join(home, '.codex/plugins/cache/openai/zoom/2.0/.codex-plugin/plugin.json'), '{"name":"zoom-app"}')
  write(join(home, '.codex/plugins/cache/openai/zoom/1.0/x'), '')
  utimesSync(join(home, '.codex/plugins/cache/openai/zoom/1.0'), new Date(0), new Date(0))
  skill(join(home, '.cursor/plugins/cache/public/figma/abc'), 'figma', 'Use when the user shares a Figma link to implement.', 'tags: design\n')
  skill(join(home, '.gemini/antigravity-cli/builtin/skills/guide'), 'guide', 'Use when the user asks how Antigravity works.')
  skill(join(home, '.agents/skills/mine'), 'mine', 'Use when the user asks about this machine and its desktop.')
  skill(join(home, '.claude/skills/mine'), 'mine', 'Use when the user asks about this machine and its desktop.')
  write(join(home, '.agents/skills/raw/SKILL.md'), 'No front matter at all.\n')
  const found = discoverSkills(skillRoots({ mode: 'machine', home, cwd: home }))
  const names = found.filter((item) => item.managed).map((item) => `${item.platform}:${item.name}:${item.description.slice(0, 5)}${item.enabled === false ? ':off' : ''}`).sort()
  assert.deepEqual(names, ['claude:claude.ai:docx:Edit ', 'claude:legal:brief:Draft', 'codex:pdf:pdf:Read ', 'codex:zoom-app:zoom:Zoom.:off', 'cursor:figma:figma:Use w', 'gemini:antigravity:guide:Use w'])
  const rows = inventory({ home, houseDir: join(home, 'none'), maxDescription: 40 })
  const mine = rows.find((row) => row.name === 'mine')
  assert.deepEqual(mine.sources, ['agents ~/.agents/skills', 'claude ~/.claude/skills'])
  assert.deepEqual(rows.find((row) => row.name === 'raw').flags, ['front-matter'])
  assert.deepEqual(rows.find((row) => row.name === 'figma:figma').flags, ['front-matter-key', 'description-length'])
  assert.match(rows.find((row) => row.name === 'zoom-app:zoom').sources[0], /codex plugin zoom-app \(not enabled\)/)
  assert.match(rows.find((row) => row.name === 'claude.ai:docx').sources[0], /\(claude\.ai sync\)/)
  const markdown = formatInventory(rows, 'md', home)
  assert.match(markdown, /^# Skills inventory\n\n8 distinct skills from 7 sources/)
  assert.match(markdown, /\| mine \| 58 \| description-length \| claude ~\/.claude\/skills \|/)
  // A backslash is escaped before the pipe, so a description cannot break out of its table cell.
  assert.match(formatInventory([{ ...mine, description: 'C:\\x | y' }], 'md', home), /C:\\\\x \\\| y/)
  const csv = formatInventory([{ ...mine, description: 'Says "hi", twice' }], 'csv', home).split('\n')
  assert.equal(csv[0], 'decision,skill,source,also_in,chars,flags,description,path')
  assert.equal(csv[1], '"","mine","agents ~/.agents/skills","claude ~/.claude/skills","58","description-length","Says ""hi"", twice","~/.agents/skills/mine"')
  const listed = spawnSync(process.execPath, [cli, 'list', '--csv'], { encoding: 'utf8', env: { ...process.env, SKILLS_AUDIT_HOME: home, SKILLS_AUDIT_HOUSE: join(home, 'none') } })
  assert.match(listed.stdout, /^decision,skill/)
  assert.match(spawnSync(process.execPath, [cli, 'list'], { encoding: 'utf8', env: { ...process.env, SKILLS_AUDIT_HOME: home, SKILLS_AUDIT_HOUSE: join(home, 'none') } }).stdout, /## agents ~\/.agents\/skills/)
  assert.equal(spawnSync(process.execPath, [cli, 'list', '--max-description', '0'], { encoding: 'utf8' }).status, 2)
})
