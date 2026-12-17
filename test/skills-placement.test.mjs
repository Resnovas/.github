/**
 * @file test/skills-placement.test.mjs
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

// The three skill locations and the description lint, against synthetic homes and repositories.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { discoverSkills, skillRoots } from '../scripts/lib/skills-audit.mjs'
import { applyCollapse, collapsePlan, formatProblems, houseSkills, lintSkill, moveEntry, placementProblems } from '../scripts/lib/skills-placement.mjs'

const good = 'Take over existing work. Use when the user asks to take over a PR, branch, or agent thread.'
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const skill = (directory, name, description = good, extra = '') => write(join(directory, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n${extra}---\nBody ${Math.random()}\n`)
const temp = (prefix) => mkdtempSync(join(tmpdir(), `skills-placement-${prefix}-`))
const lint = (description, fields = {}) => lintSkill({ path: '/s/takeover', fields: { name: 'takeover', ...fields }, description }).map((problem) => problem.rule)
const rules = (problems) => problems.map((problem) => `${problem.rule}:${problem.file.split('/').slice(-2).join('/')}`).sort()

/** A house template folder with one coding preference held as a reference and two that are not. */
const house = () => {
  const directory = join(temp('house'), 'templates/.agents/skills')
  skill(join(directory, 'commit'), 'commit')
  skill(join(directory, 'coding-preferences'), 'coding-preferences')
  write(join(directory, 'coding-preferences/references/effect.md'), '# Effect\n')
  skill(join(directory, 'effect'), 'effect')
  skill(join(directory, 'styleguide'), 'styleguide', 'House style for code. Use when writing any TypeScript in a repository.')
  skill(join(directory, 'gitbutler'), 'gitbutler')
  return directory
}

test('descriptions must say when to trigger, in any of the accepted shapes', () => {
  assert.deepEqual(lint("Trigger this if the user says 'catch up' or 'catch me up'."), [])
  assert.deepEqual(lint(good), [])
  assert.deepEqual(lint('Assist with GitButler only when explicitly requested.'), [])
  assert.deepEqual(lint('Accessibility rules. Load it by default whenever you create or change a web page.'), [])
  assert.deepEqual(lint('Recall past work when the user asks what they did yesterday.'), [])
  assert.deepEqual(lint(''), ['description-missing'])
  assert.deepEqual(lint('Does several useful things for you.'), ['description-trigger'])
  assert.deepEqual(lint('Helpers. Use when needed.'), ['description-trigger-vague'])
  assert.deepEqual(lint('Helpers. Use when coding.'), ['description-trigger-vague'])
  assert.deepEqual(lint(`I help. ${good}`), ['description-person'])
  assert.deepEqual(lint(`${good} ${'x'.repeat(1024)}`), ['description-length'])
})

test('a skill must be agent-invokable and named like its folder', () => {
  assert.deepEqual(lint(good, { 'disable-model-invocation': 'true' }), ['agent-invokable'])
  assert.deepEqual(lint(good, { name: 'Take_Over' }), ['name-format'])
  assert.deepEqual(lint(good, { name: undefined }), ['name-format'])
  assert.deepEqual(lint(good, { name: 'other' }), ['name-folder'])
})

test('house skills and coding preferences come from the template folder', () => {
  const found = houseSkills(house())
  assert.deepEqual([...found.names].sort(), ['coding-preferences', 'commit', 'effect', 'gitbutler', 'styleguide'])
  assert.deepEqual([...found.preferences], ['effect'])
  assert.deepEqual(houseSkills(join(temp('none'), 'missing')), { names: new Set(), preferences: new Set() })
})

/** This computer: global skills, a house skill, copies on other agents, a link, a dangling link and a plugin. */
const machine = () => {
  const home = temp('home')
  const global = join(home, '.agents/skills')
  skill(join(global, 'cachyos-system'), 'cachyos-system')
  skill(join(global, 'commit'), 'commit')
  skill(join(global, 'bad'), 'bad', 'No trigger here.')
  mkdirSync(join(global, 'upstream-catalog'), { recursive: true })
  symlinkSync(join(home, 'nowhere'), join(global, 'gone'))
  mkdirSync(join(home, '.claude/skills'), { recursive: true })
  symlinkSync(join(global, 'cachyos-system'), join(home, '.claude/skills/cachyos-system'))
  skill(join(home, '.claude/skills/climb-voice'), 'climb-voice')
  skill(join(home, '.codex/skills/climb-voice'), 'climb-voice')
  write(join(home, '.codex/skills/bad/SKILL.md'), readFileSync(join(global, 'bad/SKILL.md')))
  skill(join(home, '.claude/skills/gitbutler'), 'but')
  const plugin = join(home, '.claude/plugins/cache/m/tool/1')
  skill(join(plugin, 'skills/helper'), 'helper')
  write(join(home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ plugins: { 'tool@m': [{ installPath: plugin }] } }))
  return home
}

test('on this computer only machine-unique skills stay, all in ~/.agents/skills', () => {
  const home = machine()
  const skills = discoverSkills(skillRoots({ mode: 'machine', home, cwd: home }))
  const problems = placementProblems({ mode: 'machine', home, cwd: home, skills, house: houseSkills(house()), uses: undefined })
  assert.deepEqual(rules(problems), [
    'dangling-link:skills/gone',
    'description-trigger:bad/SKILL.md',
    'house-in-global:commit/SKILL.md',
    'house-in-global:gitbutler/SKILL.md',
    'not-a-skill:skills/upstream-catalog',
    'outside-global:bad/SKILL.md',
    'outside-global:climb-voice/SKILL.md',
    'outside-global:climb-voice/SKILL.md',
    'plugin-skill:helper/SKILL.md',
  ])
  const messages = problems.filter((problem) => problem.rule === 'outside-global').map((problem) => problem.message)
  assert.equal(messages.filter((message) => message.includes('compare them first')).length, 1)
  assert.equal(problems.find((problem) => problem.rule === 'description-trigger').line, 3)

  const plan = collapsePlan(problems, { home, date: '2026-12-17' })
  assert.deepEqual(plan.map((step) => step.type).sort(), ['archive', 'archive', 'archive-and-link', 'archive-and-link', 'move-and-link', 'remove-link'])
  applyCollapse(plan, { home, date: '2026-12-17' })
  assert.equal(readlinkSync(join(home, '.claude/skills/climb-voice')), join(home, '.agents/skills/climb-voice'))
  assert.equal(readlinkSync(join(home, '.codex/skills/climb-voice')), join(home, '.agents/skills/climb-voice'))
  assert.ok(existsSync(join(home, '.agents/skills-archive/2026-12-17/codex/climb-voice/SKILL.md')))
  assert.ok(existsSync(join(home, '.agents/skills-archive/2026-12-17/agents/commit/SKILL.md')))
  assert.equal(existsSync(join(home, '.agents/skills/gone')), false)
  assert.equal(readFileSync(join(home, '.agents/skills-archive/2026-12-17/manifest.jsonl'), 'utf8').trim().split('\n').length, 6)

  const after = discoverSkills(skillRoots({ mode: 'machine', home, cwd: home }))
  const left = placementProblems({ mode: 'machine', home, cwd: home, skills: after, house: houseSkills(house()), uses: undefined })
  assert.deepEqual(rules(left), ['description-trigger:bad/SKILL.md', 'not-a-skill:skills/upstream-catalog', 'plugin-skill:helper/SKILL.md'])
  assert.deepEqual(collapsePlan(left, { home, date: '2026-12-17' }), [])
})

test('a collapse never overwrites an earlier archive and keeps links as links', () => {
  const home = temp('collision')
  mkdirSync(join(home, '.agents/skills-archive/2026-12-17/agents/x'), { recursive: true })
  const plan = collapsePlan([{ rule: 'house-in-global', message: 'm', action: { type: 'archive', from: '/a/x', platform: 'agents' } }, { rule: 'house-in-global', message: 'm', action: { type: 'archive', from: '/b/x', platform: 'agents' } }], { home, date: '2026-12-17' })
  assert.deepEqual(plan.map((step) => step.to.slice(home.length)), ['/.agents/skills-archive/2026-12-17/agents/x-2', '/.agents/skills-archive/2026-12-17/agents/x-3'])
  symlinkSync('/target', join(home, 'link'))
  moveEntry(join(home, 'link'), join(home, 'moved/link'))
  assert.ok(lstatSync(join(home, 'moved/link')).isSymbolicLink())
  assert.throws(() => moveEntry(join(home, 'missing'), join(home, 'other')), /ENOENT/)
})

test('in the house repository, templates are linted and preferences stay inside coding-preferences', () => {
  const templates = house()
  const cwd = dirname(dirname(dirname(templates)))
  for (const name of ['commit', 'effect', 'styleguide', 'coding-preferences']) write(join(cwd, '.agents/skills', name, 'SKILL.md'), readFileSync(join(templates, name, 'SKILL.md')))
  skill(join(cwd, '.agents/skills/local'), 'local', 'Local only.')
  write(join(cwd, '.claude/skills/commit/SKILL.md'), readFileSync(join(templates, 'commit/SKILL.md')))
  skill(join(cwd, '.claude/skills/local'), 'local')
  skill(join(cwd, '.cursor/skills/orphan'), 'orphan')
  skill(join(cwd, 'skills/extra'), 'extra')
  mkdirSync(join(cwd, 'skills/empty'), { recursive: true })
  const skills = discoverSkills(skillRoots({ mode: 'repo', home: cwd, cwd }))
  const problems = placementProblems({ mode: 'repo', home: cwd, cwd, skills, house: houseSkills(templates), uses: new Map() })
  assert.deepEqual(rules(problems), [
    'description-trigger:local/SKILL.md',
    'extra-location:extra/SKILL.md',
    'host-drift:local/SKILL.md',
    'host-only:orphan/SKILL.md',
    'possible-preference:styleguide/SKILL.md',
    'preference-skill:effect/SKILL.md',
    'repo-skill-unused:local/SKILL.md',
  ])
  assert.ok(problems.find((problem) => problem.rule === 'preference-skill').file.includes('templates/.agents/skills/effect'))
  const text = formatProblems(problems, cwd)
  assert.match(text, /^\.agents\/skills\/local\/SKILL\.md:3: error \[description-trigger\]/m)
  assert.match(text, /4 errors, 3 warnings\.\n$/)
  assert.equal(formatProblems([], cwd), '')
})

test('a synced repository reports house skill problems as warnings to fix upstream', () => {
  const cwd = temp('repo')
  skill(join(cwd, '.agents/skills/commit'), 'commit', 'Commits.')
  skill(join(cwd, '.agents/skills/local'), 'local')
  const skills = discoverSkills(skillRoots({ mode: 'repo', home: cwd, cwd }))
  const problems = placementProblems({ mode: 'repo', home: cwd, cwd, skills, house: houseSkills(house()), uses: new Map([['local', 2]]) })
  assert.deepEqual(problems.map((problem) => [problem.severity, problem.rule]), [['warning', 'description-trigger']])
  assert.match(problems[0].message, /fix it in templates\/\.agents\/skills there/)
  assert.deepEqual(placementProblems({ mode: 'repo', home: cwd, cwd, skills, house: houseSkills(house()), uses: undefined }).length, 1)
})
