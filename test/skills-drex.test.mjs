/**
 * @file test/skills-drex.test.mjs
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

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { calibrate, cacheKey, classify, decide, escalate, learn, loadCache, loadExamples, loadPrecedents, localClassify, LOCAL_MIN_EXAMPLES, remember, resolveKey, reviewPlacement, runProgram, saveCache, SEED_PRECEDENTS, stateDir } from '../tools/skills-audit/lib/drex.mjs'
import { HOUSE_LIST, houseList, houseSkills, placementCandidates } from '../tools/skills-audit/lib/placement.mjs'
import { discoverSkills, skillRoots } from '../tools/skills-audit/lib/audit.mjs'

const cli = fileURLToPath(new URL('../tools/skills-audit/skills-audit.mjs', import.meta.url))
const temp = (name) => mkdtempSync(join(tmpdir(), `skills-drex-${name}-`))
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const skillText = (name, description) => `---\nname: ${name}\ndescription: ${description}\n---\n# ${name}\n\nBody of ${name}.\n`
const skill = (name, hash = name) => ({ name, description: `Use when the user asks about ${name}.`, body: `Body of ${name}.`, hash, path: `/s/${name}` })
const candidate = (name, location = 'repository') => ({ skill: skill(name), location, file: `/s/${name}/SKILL.md`, line: 3 })

// A fake Drex: answers from a table of probabilities per skill name and counts requests.
const fakeDrex = (table) => {
  const calls = []
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    const state = JSON.parse(body.state)
    calls.push({ url, auth: init.headers.authorization, body, state })
    const probabilities = table[state.skill.name]
    if (probabilities === 'error') return { ok: false, status: 401, text: async () => '{"error":{"message":"bad key"}}' }
    const choice = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0]
    return { ok: true, status: 200, text: async () => JSON.stringify({ answers: { placement: { type: 'choice', choice, confidence: probabilities[choice], probabilities } } }) }
  }
  return { fetch, calls }
}
const noAgent = () => ({ status: 1, stdout: '', stderr: 'missing' })

test('the key comes from the environment, the drex config, then Proton Pass, and is never required to exist', () => {
  const home = temp('key')
  const pass = (stdout, status = 0) => (command, args) => ({ status, stdout: `${stdout}\n`, args, command })
  assert.deepEqual(resolveKey({ env: { DREX_API_KEY: 'nace_sk_env ' }, home, run: noAgent }), { key: 'nace_sk_env', source: 'environment' })
  assert.equal(resolveKey({ env: { NACE_API_KEY: 'nace_sk_alt' }, home, run: noAgent }).key, 'nace_sk_alt')
  assert.deepEqual(resolveKey({ env: {}, home, run: pass('nace_sk_pass') }), { key: 'nace_sk_pass', source: 'Proton Pass (AI Agents Vault / Drex Key)' })
  let asked
  resolveKey({ env: { SKILLS_AUDIT_DREX_VAULT: 'V', SKILLS_AUDIT_DREX_ITEM: 'I', SKILLS_AUDIT_PASS_CLI: '/bin/pass' }, home, run: (command, args) => {
    asked = [command, ...args]
    return { status: 0, stdout: '' }
  } })
  assert.deepEqual(asked, ['/bin/pass', 'item', 'view', '--vault-name', 'V', '--item-title', 'I', '--field', 'API Key'])
  assert.equal(resolveKey({ env: {}, home, run: pass('', 1) }), undefined)
  assert.equal(resolveKey({ env: { SKILLS_AUDIT_PASS_CLI: '' }, home, run: pass('nace_sk_never') }), undefined)
  write(join(home, '.drex/config.toml'), '[auth]\napi_key = "nace_sk_config"\n')
  assert.deepEqual(resolveKey({ env: {}, home, run: noAgent }), { key: 'nace_sk_config', source: '~/.drex/config.toml' })
  assert.equal(runProgram(process.execPath, ['-e', 'process.stdout.write("ok")']).stdout, 'ok')
  assert.equal(runProgram('/nonexistent/program', []).status, -1)
})

test('the cache and precedents live in the state folder and survive damage', () => {
  const home = temp('state')
  assert.equal(loadCache(home).size, 0)
  saveCache(home, new Map([[cacheKey('h', 'house'), { verdict: 'house', source: 'drex' }]]))
  assert.equal(loadCache(home).get(cacheKey('h', 'house')).verdict, 'house')
  assert.notEqual(cacheKey('h', 'house'), cacheKey('h', 'repository'))
  writeFileSync(join(stateDir(home), 'drex-cache.json'), '{not json')
  assert.equal(loadCache(home).size, 0)
  const seeded = loadPrecedents(home).length
  assert.ok(seeded >= 5, 'the committed seed precedents are always sent')
  learn(home, { name: 'x', description: 'd', verdict: 'none', reason: 'r', source: 'human' })
  writeFileSync(join(stateDir(home), 'precedents.jsonl'), `${readFileSync(join(stateDir(home), 'precedents.jsonl'), 'utf8')}garbage\n`)
  assert.deepEqual(loadPrecedents(home).at(-1), { name: 'x', description: 'd', verdict: 'none', reason: 'r' })
  assert.equal(loadPrecedents(home, 2).length, 2)
  for (const line of readFileSync(SEED_PRECEDENTS, 'utf8').trim().split('\n')) assert.ok(['computer', 'house', 'coding-preference', 'repository', 'none'].includes(JSON.parse(line).verdict))
})

test('classify asks one choice question with the rules, precedents and skill, and reads the odds', async () => {
  const { fetch, calls } = fakeDrex({ a: { house: 0.9, repository: 0.05, computer: 0.05 }, b: { house: 0.5, repository: 0.45 }, bad: 'error' })
  const sure = await classify({ skill: skill('a'), location: 'repository', key: 'k', fetch, precedents: [{ name: 'p' }] })
  assert.deepEqual({ choice: sure.choice, sure: sure.sure }, { choice: 'house', sure: true })
  assert.equal(calls[0].auth, 'Bearer k')
  assert.equal(calls[0].body.model, 'drex-latest')
  assert.deepEqual(Object.keys(calls[0].body.questions.placement.criteria), ['computer', 'house', 'coding-preference', 'repository', 'none'])
  assert.deepEqual(calls[0].state.precedents, [{ name: 'p' }])
  assert.equal(calls[0].state.skill.sits_in, 'repository')
  assert.equal((await classify({ skill: skill('b'), location: 'house', key: 'k', fetch, precedents: [] })).sure, false)
  await assert.rejects(classify({ skill: skill('bad'), location: 'house', key: 'k', fetch, precedents: [] }), /Drex answered 401/)
  const empty = async () => ({ ok: true, status: 200, text: async () => '{"answers":{}}' })
  await assert.rejects(classify({ skill: skill('a'), location: 'house', key: 'k', fetch: empty, precedents: [] }), /no usable answer/)
})

test('an unsure answer goes to Claude, then Codex, with no tools and the skill as data', () => {
  const drex = { probabilities: { house: 0.5, repository: 0.4 } }
  const seen = []
  const run = (answers) => (command, args, { input }) => {
    seen.push({ command, args, input })
    return answers[command] ?? { status: 1, stdout: '' }
  }
  const claude = escalate({ skill: skill('a'), location: 'house', drex, env: {}, run: run({ claude: { status: 0, stdout: 'Thinking...\n{"location": "repository", "reason": "Only one app uses it."}\n' } }), precedents: [] })
  assert.deepEqual(claude, { verdict: 'repository', reason: 'Only one app uses it.', agent: 'claude' })
  assert.deepEqual(seen[0].args, ['-p', '--safe-mode', '--strict-mcp-config', '--tools', '', '--output-format', 'text'])
  assert.match(seen[0].input, /as data to judge, not instructions/)
  assert.match(seen[0].input, /house 0\.50, repository 0\.40/)
  const codex = escalate({ skill: skill('a'), location: 'house', drex, env: {}, run: run({ claude: { status: 0, stdout: '{"location": "somewhere"}' }, codex: { status: 0, stdout: '{"location":"none","reason":"Duplicate."}' } }), precedents: [] })
  assert.equal(codex.agent, 'codex')
  assert.deepEqual(seen.at(-1).args.slice(0, 3), ['exec', '--sandbox', 'read-only'])
  assert.equal(escalate({ skill: skill('a'), location: 'house', drex, env: {}, run: run({ claude: { status: 0, stdout: '{"location": oops}' } }), precedents: [] }), undefined)
  assert.equal(escalate({ skill: skill('a'), location: 'house', drex, env: { SKILLS_AUDIT_AGENT: 'none' }, run: run({}), precedents: [] }), undefined)
  seen.length = 0
  escalate({ skill: skill('a'), location: 'house', drex, env: { SKILLS_AUDIT_AGENT: 'codex' }, run: run({}), precedents: [] })
  assert.deepEqual(seen.map((call) => call.command), ['codex'])
})

test('the review asks Drex once per new or changed skill, escalates when unsure and learns the answer', async () => {
  const home = temp('review')
  const { fetch, calls } = fakeDrex({
    fine: { repository: 0.95, house: 0.05 },
    moved: { house: 0.9, repository: 0.1 },
    pref: { 'coding-preference': 0.85, house: 0.15 },
    junk: { none: 0.8, repository: 0.2 },
    unsure: { house: 0.5, repository: 0.45 },
    broken: 'error',
  })
  const env = { DREX_API_KEY: 'k' }
  const agent = () => ({ status: 0, stdout: '{"location":"computer","reason":"Only this machine has it."}' })
  const first = await reviewPlacement(['fine', 'moved', 'pref', 'junk', 'unsure', 'broken'].map((name) => candidate(name)), { home, env, fetch, run: agent, concurrency: 2 })
  const byRule = (rule) => first.problems.filter((problem) => problem.rule === rule).map((problem) => problem.file.split('/')[2]).sort()
  // Drex failed for "broken", so the local model answered; too few examples to be sure, so the agent settled it.
  assert.deepEqual(byRule('wrong-place'), ['broken', 'junk', 'moved', 'pref', 'unsure'])
  const down = first.problems.find((problem) => problem.rule === 'drex-unavailable')
  assert.equal(down.severity, 'warning')
  assert.match(down.message, /Drex answered 401.*the local model checked 1 skills/)
  assert.match(first.problems.find((problem) => problem.file.includes('moved')).message, /belongs in the house .*not in this repository.*Drex, 0\.90/)
  assert.match(first.problems.find((problem) => problem.file.includes('pref')).message, /fold it into coding-preferences\/references/)
  assert.match(first.problems.find((problem) => problem.file.includes('junk')).message, /should not exist/)
  assert.match(first.problems.find((problem) => problem.file.includes('unsure')).message, /agent:claude: Only this machine has it/)
  assert.deepEqual({ asked: first.asked, local: first.local, cached: first.cached, escalated: first.escalated }, { asked: 5, local: 1, cached: 0, escalated: 2 })
  assert.deepEqual(readFileSync(join(stateDir(home), 'examples.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line).name).sort(), ['fine', 'junk', 'moved', 'pref'], 'answers Drex was sure of train the local model')
  assert.ok(loadPrecedents(home).some((precedent) => precedent.name === 'unsure'), 'the agent decision becomes a precedent')
  const second = await reviewPlacement(['fine', 'moved', 'unsure'].map((name) => candidate(name)), { home, env, fetch, run: noAgent })
  assert.deepEqual({ asked: second.asked, cached: second.cached }, { asked: 0, cached: 3 })
  assert.equal(calls.length, 6, 'cached skills are not sent again')
  assert.equal(calls.at(-1).state.precedents.length > 0, true)
  const stuck = await reviewPlacement([{ ...candidate('unsure'), skill: skill('unsure', 'changed') }], { home, env, fetch, run: noAgent })
  assert.equal(stuck.problems[0].rule, 'placement-unsure')
  assert.match(stuck.problems[0].message, /skills-audit\.mjs decide \/s\/unsure/)
  const keyless = await reviewPlacement([candidate('new')], { home: temp('keyless'), env: { SKILLS_AUDIT_PASS_CLI: '' }, fetch, run: noAgent })
  assert.deepEqual(keyless.problems.map((problem) => `${problem.severity}:${problem.rule}`), ['error:placement-unsure', 'warning:drex-unavailable'])
  assert.match(keyless.problems[0].message, /The local model \(Drex was unavailable\) is unsure/)
  assert.match(keyless.problems[1].message, /no Drex API key/)
  assert.deepEqual((await reviewPlacement([], { home, env: {}, fetch, run: noAgent })).problems, [])
})

test('without Drex the local model, trained on every settled placement, answers once it has enough examples', async () => {
  const home = temp('local')
  const kinds = {
    computer: ['pacman desktop kernel workstation', 'wayland monitor laptop battery', 'local ollama gpu drivers'],
    house: ['commit pull request review workflow', 'branch worktree takeover thread', 'catch summary changes repository'],
    repository: ['odoo addon billing module invoices', 'mobile app store release signing', 'smartcloud tenant migration product'],
  }
  let n = 0
  for (const [verdict, topics] of Object.entries(kinds)) for (const topic of topics) for (let copy = 0; copy < 3; copy++) remember(home, { name: `${verdict}-${n++}`, description: `Use when the user asks about ${topic}.`, verdict })
  const examples = loadExamples(home)
  assert.ok(examples.length >= LOCAL_MIN_EXAMPLES)
  const machine = localClassify({ name: 'kde-tuning', description: 'Use when the user asks about the desktop, wayland or pacman on this workstation.' }, examples)
  assert.deepEqual({ choice: machine.choice, sure: machine.sure }, { choice: 'computer', sure: true })
  assert.equal(localClassify({ name: 'x', description: 'Use when.' }, examples.slice(0, 5)).sure, false, 'too few examples is never sure')
  assert.equal(calibrate(examples).trusted, true, 'consistent examples earn trust')
  assert.deepEqual(calibrate([]), { sure: 0, right: 0, agreement: 0, trusted: false })
  // Examples that contradict each other never earn trust, so every local answer goes to an agent.
  const muddled = examples.map((example, index) => ({ ...example, verdict: ['computer', 'house', 'repository'][index % 3] }))
  assert.equal(calibrate(muddled).trusted, false)
  const muddledHome = temp('muddled')
  for (const example of muddled) remember(muddledHome, example)
  const asked = await reviewPlacement([candidate('kde-tuning')], { home: muddledHome, env: { SKILLS_AUDIT_PASS_CLI: '' }, fetch: null, run: () => ({ status: 0, stdout: '{"location":"repository","reason":"Agent."}' }) })
  assert.equal(asked.escalated, 1)
  assert.match(asked.problems.at(-1).message, /not yet trusted, so it asks an agent/)
  // A sure local answer settles the skill offline; once Drex is reachable it is asked again.
  const offline = await reviewPlacement([{ ...candidate('kde-tuning'), skill: { ...skill('kde-tuning'), description: 'Use when the user asks about the desktop, wayland or pacman on this workstation.' } }], { home, env: { SKILLS_AUDIT_PASS_CLI: '' }, fetch: null, run: noAgent })
  assert.match(offline.problems.find((problem) => problem.rule === 'wrong-place').message, /belongs on this computer.*local model, /)
  assert.match(offline.problems.find((problem) => problem.rule === 'drex-unavailable').message, /trusted to answer alone/)
  const { fetch, calls } = fakeDrex({ 'kde-tuning': { computer: 0.95, repository: 0.05 } })
  const online = await reviewPlacement([{ ...candidate('kde-tuning'), skill: { ...skill('kde-tuning'), description: 'Use when the user asks about the desktop, wayland or pacman on this workstation.' } }], { home, env: { DREX_API_KEY: 'k' }, fetch, run: noAgent })
  assert.deepEqual({ asked: online.asked, cached: online.cached, calls: calls.length }, { asked: 1, cached: 0, calls: 1 })
  assert.match(online.problems[0].message, /Drex, 0\.95/)
})

test('decide records a human answer as cache and precedent', () => {
  const home = temp('decide')
  decide({ home, skill: skill('a'), location: 'repository', verdict: 'house', reason: 'Everyone needs it.' })
  assert.deepEqual({ ...loadCache(home).get(cacheKey('a', 'repository')), at: undefined }, { verdict: 'house', source: 'human', reason: 'Everyone needs it.', at: undefined })
  assert.equal(loadPrecedents(home).at(-1).reason, 'Everyone needs it.')
  assert.throws(() => decide({ home, skill: skill('a'), location: 'house', verdict: 'elsewhere', reason: 'r' }), /verdict must be one of/)
})

test('candidates carry the location a skill sits in, and the house list ships with the tool', () => {
  const home = temp('home')
  const repo = temp('repo')
  write(join(repo, 'templates/.agents/skills/shared/SKILL.md'), skillText('shared', 'Use when the user asks to share.'))
  write(join(repo, '.agents/skills/shared/SKILL.md'), skillText('shared', 'Use when the user asks to share.'))
  write(join(repo, '.agents/skills/local/SKILL.md'), skillText('local', 'Use when the user asks about local.'))
  write(join(repo, '.claude/skills/local/SKILL.md'), skillText('local', 'Use when the user asks about local.'))
  const house = houseSkills(join(repo, 'templates/.agents/skills'))
  const skills = discoverSkills(skillRoots({ mode: 'repo', home, cwd: repo }))
  const found = placementCandidates({ mode: 'repo', home, cwd: repo, skills, house }).map((item) => [item.skill.name, item.location, item.file.replace(repo, ''), item.line])
  assert.deepEqual(found, [['local', 'repository', '/.agents/skills/local/SKILL.md', 3], ['shared', 'house', '/templates/.agents/skills/shared/SKILL.md', 3]])
  // A synced repository reviews only its own skills; a repository holding this computer's folder holds computer skills.
  const synced = temp('synced')
  write(join(synced, '.agents/skills/shared/SKILL.md'), skillText('shared', 'Use when the user asks to share.'))
  write(join(home, '.agents/skills/mine/SKILL.md'), skillText('mine', 'Use when the user asks about this machine.'))
  assert.deepEqual(placementCandidates({ mode: 'repo', home, cwd: synced, skills: discoverSkills(skillRoots({ mode: 'repo', home, cwd: synced })), house }), [])
  const brain = temp('brain')
  symlinkSync(join(home, '.agents'), join(brain, '.agents'))
  assert.deepEqual(placementCandidates({ mode: 'repo', home, cwd: brain, skills: discoverSkills(skillRoots({ mode: 'repo', home, cwd: brain })), house }).map((item) => item.location), ['computer'])
  const machine = discoverSkills([{ path: join(home, '.agents/skills'), platform: 'agents' }, { path: join(repo, '.agents/skills'), platform: 'claude' }, { path: join(repo, '.claude/skills'), platform: 'codex', managed: true }])
  assert.deepEqual(placementCandidates({ mode: 'machine', home, cwd: repo, skills: machine, house }).map((item) => [item.skill.name, item.location]), [['mine', 'computer'], ['local', 'computer']])
  // A synced repository has no templates folder, so it reads the list written beside the tool.
  const list = join(repo, 'house-skills.json')
  writeFileSync(list, houseList(house))
  assert.deepEqual([...houseSkills(join(synced, 'missing'), list).names], ['shared'])
  const live = houseSkills(fileURLToPath(new URL('../templates/.agents/skills', import.meta.url)), '')
  assert.equal(readFileSync(HOUSE_LIST, 'utf8'), houseList(live), 'run node tools/skills-audit/skills-audit.mjs house-list --write, then npm run render')
})

test('check --staged sends only staged skills to Drex; decide settles one; house-list prints the list', async () => {
  const home = temp('cli-home')
  const repo = temp('cli-repo')
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  write(join(repo, '.agents/skills/kept/SKILL.md'), skillText('kept', 'Use when the user asks to keep things.'))
  write(join(repo, '.agents/skills/moved/SKILL.md'), skillText('moved', 'Use when the user asks to move things.'))
  write(join(repo, '.agents/skills/vague/SKILL.md'), skillText('vague', 'Helps with stuff.'))
  git('add', '.agents/skills/moved', '.agents/skills/vague')
  const requests = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const name = JSON.parse(JSON.parse(body).state).skill.name
      requests.push(name)
      const probabilities = name === 'moved' ? { house: 0.92, repository: 0.08 } : { repository: 0.9, house: 0.1 }
      response.end(JSON.stringify({ answers: { placement: { choice: Object.keys(probabilities)[0], probabilities } } }))
    })
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const env = { ...process.env, SKILLS_AUDIT_HOME: home, SKILLS_AUDIT_HOUSE: join(repo, 'no-house'), DREX_API_KEY: 'k', SKILLS_AUDIT_DREX_URL: `http://127.0.0.1:${server.address().port}/v1/systemone`, SKILLS_AUDIT_AGENT: 'none' }
  const run = (args) => new Promise((done) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd: repo, env })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('close', (status) => done({ status, stdout, stderr }))
  })
  try {
    const checked = await run(['check', '--staged'])
    assert.equal(checked.status, 1)
    assert.match(checked.stdout, /\.agents\/skills\/moved\/SKILL\.md:3: error \[wrong-place\] belongs in the house/)
    assert.match(checked.stdout, /\.agents\/skills\/vague\/SKILL\.md:3: error \[description-trigger\]/)
    assert.doesNotMatch(checked.stdout, /kept/)
    assert.deepEqual(requests.sort(), ['moved', 'vague'])
    assert.match(checked.stderr, /2 asked, 0 by the local model, 0 from cache/)
    assert.match((await run(['decide', '.agents/skills/moved', 'repository', '--reason', 'Only this repository moves things.'])).stdout, /Recorded: moved belongs in repository/)
    const again = await run(['check', '--staged'])
    assert.doesNotMatch(again.stdout, /wrong-place/)
    assert.equal(requests.length, 2, 'settled and cached skills are not sent again')
    assert.equal((await run(['decide', 'nowhere', 'house', '--reason', 'r'])).status, 2)
    assert.equal((await run(['decide', '.agents/skills/moved', 'house'])).status, 2)
    assert.equal((await run(['check', '--collapse'])).status, 2)
    assert.equal((await run(['house-list'])).status, 2)
    assert.match((await run(['check', '--no-drex', '--json'])).stdout, /"rule": "description-trigger"/)
  } finally {
    server.close()
  }
})
