/**
 * @file test/commit-check.test.mjs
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
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkMessage, checkStagedText } from '../templates/tools/dev/commit-check.mjs'
import * as commitPolicy from '../templates/tools/dev/commit-check.mjs'
import { renderText } from '../scripts/lib/render.mjs'

const human = { name: 'Jane Doe', email: 'jane@example.com' }
const signed = 'Signed-off-by: Jane Doe <jane@example.com>'
const script = fileURLToPath(new URL('../templates/tools/dev/commit-check.mjs', import.meta.url))

test('a conventional, signed-off, human-authored commit passes', () => {
  assert.deepEqual(checkMessage(`fix(auth): reject expired tokens\n\nBody.\n\n${signed}\n`, human), [])
  assert.deepEqual(
    checkMessage(`feat: x\n\nCo-authored-by: Claude Opus 5.5 <noreply@anthropic.com>\n${signed}\n`, human),
    [],
  )
})

test('mapped tasks require both their exact Linear prefix and a qualified GitHub issue on every ordinary commit', () => {
  for (const subject of ['fix(auth): reject expired tokens', 'chore(graphify): refresh the code graph', 'docs: regenerate agent docs']) {
    const message = `${subject}\n\n${signed}`
    assert.equal(checkMessage(message, human, 'EVE').length, 2)
    assert.equal(checkMessage(`${subject}\n\nRefs: EVE-266\n\n${signed}`, human, 'EVE').length, 1)
    for (const reference of ['Resnovas/Eventiva#1053', 'https://github.com/Resnovas/Eventiva/issues/1053']) {
      assert.deepEqual(checkMessage(`${subject}\n\nRefs: EVE-266, ${reference}\n\n${signed}`, human, 'EVE'), [])
    }
    // Unmapped repositories keep the existing signing and disclosure contract.
    assert.deepEqual(checkMessage(message, human), [])
    assert.match(checkMessage(subject, human).join('\n'), /No Signed-off-by/)
  }
})

test('traceability rejects wrong prefixes, bare numbers, pull requests and references hidden in comments or verbose diffs', () => {
  for (const linear of ['OTHER-266', 'NOT-EVE-266', 'EVE-0', 'EVE-266suffix']) {
    assert.match(checkMessage(`fix: x\n\nRefs: ${linear}, Resnovas/Eventiva#1053\n\n${signed}`, human, 'EVE').join('\n'), /owning EVE issue/)
  }
  for (const github of ['#1053', 'Resnovas/Eventiva#0', 'https://github.com/Resnovas/Eventiva/pull/1053', 'https://example.com/Resnovas/Eventiva/issues/1053']) {
    assert.match(checkMessage(`fix: x\n\nRefs: EVE-266, ${github}\n\n${signed}`, human, 'EVE').join('\n'), /qualified GitHub issue/)
  }
  for (const hidden of ['# Refs: EVE-266, Resnovas/Eventiva#1053', '# ------------------------ >8 ------------------------\nRefs: EVE-266, Resnovas/Eventiva#1053']) {
    assert.equal(checkMessage(`fix: x\n\n${signed}\n${hidden}`, human, 'EVE').length, 2)
  }
  assert.match(checkMessage(`fix: x\n\n${signed}`, human, 'EVE|OTHER').join('\n'), /invalid task Linear prefix/)
  // Keep git's existing merge/revert/fixup handling; normal graph commits are not exempt.
  assert.deepEqual(checkMessage("Merge branch 'main'", human, 'EVE'), [])
  assert.deepEqual(checkMessage('Revert "fix: x"', human, 'EVE'), [])
  assert.deepEqual(checkMessage('fixup! fix: x', human, 'EVE'), [])
})

test('the subject must be a conventional commit, except what git writes itself', () => {
  assert.match(checkMessage(`Add a note\n\n${signed}`, human).join('\n'), /not a conventional commit/)
  assert.deepEqual(checkMessage(`Merge branch 'main' into x\n\n${signed}`, human), [])
  assert.deepEqual(checkMessage(`fixup! fix: x\n\n${signed}`, human), [])
})

test('agent provenance is accepted without impersonating a human, but mismatched or absent sign-offs fail', () => {
  const ai = { name: 'Claude', email: 'noreply@anthropic.com' }
  const problems = checkMessage(`fix: x\n\n${signed}`, ai).join('\n')
  assert.match(problems, /No Signed-off-by matching the author <noreply@anthropic.com>/)
  assert.deepEqual(checkMessage('fix: x\n\nSigned-off-by: Claude <noreply@anthropic.com>', ai), [])
  assert.match(
    checkMessage('fix: x\n\nSigned-off-by: Claude <noreply@anthropic.com>', human).join('\n'),
    /No Signed-off-by matching/,
  )
  assert.match(checkMessage('fix: x\n\nSigned-off-by: Someone Else <else@example.com>', human).join('\n'), /No Signed-off-by matching/)
  assert.match(checkMessage('fix: x\n', human).join('\n'), /No Signed-off-by/)
})

test('signatures bind the author account without platform or per-tool key rules', () => {
  const check = commitPolicy.checkAuthorSignature
  const user = { login: 'cursoragent', databaseId: 199161495 }
  const signature = { isValid: true, state: 'VALID', signer: user }
  const commit = { author: { user }, signature }
  assert.deepEqual(check(commit), [])
  // An unfamiliar agent account or bot uses the same rule, without registering a key.
  const other = { login: 'another-agent[bot]', databaseId: 300001 }
  assert.deepEqual(check({ author: { user: other }, signature: { ...signature, signer: other } }), [])
  const person = { login: 'maintainer', databaseId: 400001 }
  assert.deepEqual(check({ author: { user: person }, signature: { ...signature, signer: person } }), [])
  for (const changed of [
    { signature: null }, { signature: undefined },
    { signature: { ...signature, isValid: false } },
    { signature: { ...signature, state: 'INVALID' } },
    { signature: { verified: true } },
    { signature: { ...signature, signer: null } },
    { signature: { ...signature, signer: { ...user, databaseId: 300001 } } },
    { signature: { ...signature, signer: person } },
    { signature: { ...signature, wasSignedByGitHub: true, signer: { login: 'web-flow', databaseId: 19864447 } } },
    { author: { name: 'cursoragent', email: 'cursoragent@cursor.com', user: null } },
    { author: { user: { ...user, databaseId: '199161495' } } },
    { author: { user: { databaseId: 0 } }, signature: { ...signature, signer: { databaseId: 0 } } },
  ]) assert.match(check({ ...commit, ...changed }).join('\n'), /Sign with your own identity/, JSON.stringify(changed))
  // Self-declared provenance does not authenticate an unsigned commit.
  assert.ok(check({ ...commit, signature: null, message: 'Signed-off-by: maintainer <human@example.com>' }).length > 0)
})

test('an outside agent PR needs both AI-21 fields and an exact-head maintainer DCO approval', () => {
  const headSha = 'a'.repeat(40)
  const body = 'DCO certification: I certify the Developer Certificate of Origin for all changes in this pull request.'
  const approval = { id: 23, state: 'APPROVED', commit_id: headSha, body, user: { login: 'maintainer', type: 'User' } }
  const packet = { headSha, commitsComplete: true, commitKinds: ['human', 'agent'], authorLogin: 'contributor', authorPermission: 'read', humanLogins: ['maintainer'], accountableHuman: '@contributor', humanReview: 'Reviewed the patch and tests.', reviewsComplete: true, reviews: [] }
  const check = commitPolicy.checkPullRequestCertification
  assert.deepEqual(checkMessage('fix: x\n\nSigned-off-by: Cursor Agent <cursoragent@cursor.com>', { name: 'Cursor Agent', email: 'cursoragent@cursor.com' }), [])
  assert.match(check(packet).join('\n'), /maintainer other than the author/)
  assert.deepEqual(check({ ...packet, reviews: [approval] }), [])
  // Ordinary human PRs do not require impossible self-approval.
  for (const commitKinds of [['human'], ['trusted-bot'], ['human', 'trusted-bot']]) {
    assert.deepEqual(check({ headSha, commitsComplete: true, commitKinds }), [])
  }
  for (const changed of [
    { commitKinds: [] }, { commitKinds: ['unknown'] }, { commitKinds: undefined },
    { commitsComplete: false }, { commitsComplete: undefined }, { humanLogins: [] },
    { headSha: '' }, { headSha: 'b'.repeat(40) }, { reviewsComplete: false },
    { accountableHuman: '' }, { humanReview: '' }, { humanReview: undefined },
    // Write access is not maintainership; a free-text claim never is.
    { authorPermission: 'write', humanReview: '' }, { authorPermission: undefined, humanReview: '' },
    { reviews: [{ ...approval, state: 'DISMISSED' }] },
    { reviews: [{ ...approval, state: 'COMMENTED' }] },
    { reviews: [{ ...approval, body: 'Looks good' }] },
    { reviews: [{ ...approval, body: `\`\`\`\n${body}\n\`\`\`` }] },
    { reviews: [{ ...approval, body: 'Signed-off-by: maintainer <maintainer@example.com>' }] },
    { reviews: [{ ...approval, user: { login: 'maintainer', type: 'Bot' } }] },
    { reviews: [{ ...approval, user: { login: 'cursoragent', type: 'User' } }] },
    // The author never certifies their own outside contribution.
    { authorLogin: 'maintainer', reviews: [approval] },
    { reviews: [{ ...approval, id: 0 }] },
    { reviews: [approval, { ...approval, id: 24, state: 'CHANGES_REQUESTED' }] },
    { reviews: [{ ...approval, id: 24, state: 'DISMISSED' }, approval] },
  ]) assert.ok(check({ ...packet, reviews: [approval], ...changed }).length > 0, JSON.stringify(changed))
  // A fresh explicit approval supersedes an earlier rejection, regardless of API order.
  assert.deepEqual(check({ ...packet, reviews: [{ ...approval, id: 24 }, { ...approval, state: 'CHANGES_REQUESTED' }] }), [])
  // One maintainer's approval suffices even when another has not reviewed.
  assert.deepEqual(check({ ...packet, humanLogins: ['other', 'maintainer'], reviews: [approval] }), [])
})

test('a maintainer-authored agent PR is certified by Accountable human alone', () => {
  const check = commitPolicy.checkPullRequestCertification
  const packet = { headSha: 'a'.repeat(40), commitsComplete: true, commitKinds: ['agent'], authorLogin: 'TGTGamer', accountableHuman: 'tgtgamer' }
  // No Human review, no review data, no self-approval: GitHub cannot supply one.
  for (const authorPermission of ['admin', 'maintain']) {
    assert.deepEqual(check({ ...packet, authorPermission }), [], authorPermission)
    assert.deepEqual(check({ ...packet, authorPermission, accountableHuman: '@TGTGamer', humanReview: '' }), [])
  }
  for (const changed of [{ accountableHuman: '' }, { accountableHuman: undefined }, { accountableHuman: '@someone-else' }, { authorLogin: undefined }]) {
    assert.match(check({ ...packet, authorPermission: 'admin', ...changed }).join('\n'), /Accountable human|maintainer other than the author/, JSON.stringify(changed))
  }
  // Classification still fails closed before the maintainer path.
  assert.ok(check({ ...packet, authorPermission: 'admin', commitsComplete: false }).length > 0)
})

test('an AI co-author names the model, and host attribution lines are rejected', () => {
  assert.match(
    checkMessage(`fix: x\n\nCo-authored-by: Claude <noreply@anthropic.com>\n${signed}`, human).join('\n'),
    /names a tool family, not the model/,
  )
  const hosted = checkMessage(
    `fix: x\n\n🤖 Generated with Claude Code\n\nCo-authored-by: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://example.com/s\n${signed}`,
    human,
  ).join('\n')
  assert.match(hosted, /Remove the host attribution line "Claude-Session/)
  assert.match(hosted, /emoji/)
})

test('a commit that declares AI assistance credits the tool as a co-author', () => {
  const agent = { name: 'ResnovasLtd', email: '112868664+ResnovasLtd@users.noreply.github.com' }
  const signedAgent = `Signed-off-by: ${agent.name} <${agent.email}>`
  const assisted = 'Assisted-by: claude-code:claude-opus-5-5'
  const credit = 'Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>'
  // The shape that reached a pull request and failed AI-02 there.
  assert.match(checkMessage(`feat: x\n\n${assisted}\n${signedAgent}`, agent).join('\n'), /Assisted-by is present but no Co-authored-by credits the AI tool/)
  // A human co-author is not the AI credit.
  assert.match(checkMessage(`feat: x\n\nCo-authored-by: Jane Doe <jane@example.com>\n${assisted}\n${signedAgent}`, agent).join('\n'), /no Co-authored-by credits the AI tool/)
  assert.deepEqual(checkMessage(`feat: x\n\n${credit}\n${assisted}\n${signedAgent}`, agent), [])
  assert.deepEqual(checkMessage(`feat: x\n\n${assisted}\nCo-authored-by: OpenAI GPT-6.2 Sol <openai@ai.invalid>\n${signedAgent}`, agent), [])
  // No declared assistance: nothing to pair, as before.
  assert.deepEqual(checkMessage(`feat: x\n\n${signed}`, human), [])
  assert.deepEqual(checkMessage(`feat: x\n\n${credit}\n${signed}`, human), [])
})

test('long dashes fail in the message and in added staged lines, outside generated paths', () => {
  assert.match(checkMessage(`fix: x \u2014 again\n\n${signed}`, human).join('\n'), /em or en dash/)
  const diff = [
    'diff --git a/docs/a.md b/docs/a.md',
    '--- a/docs/a.md',
    '+++ b/docs/a.md',
    '@@ -1 +1 @@',
    '+plain \u2013 dash',
    'diff --git a/graphify-out/graph.json b/graphify-out/graph.json',
    '--- a/graphify-out/graph.json',
    '+++ b/graphify-out/graph.json',
    '@@ -1 +1 @@',
    '+"\u2014"',
    'diff --git a/gone.md b/gone.md',
    '--- a/gone.md',
    '+++ /dev/null',
  ].join('\n')
  const problems = checkStagedText(diff)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /^docs\/a\.md/)
})

test('only the exact generated Linear mirror paths preserve verbatim source dashes', () => {
  const mirrors = [
    'docs/planning/issues/EVE-45.md',
    'docs/planning/issues/archive/EVE-46.md',
    'tools/documentation/linear-snapshot.json',
  ]
  const authored = [
    'docs/planning/README.md',
    'docs/planning/timeline.md',
    'docs/planning/issues.md',
    'docs/planning/issues-archive/EVT-1.md',
    'other/docs/planning/issues/EVT-1.md',
    'tools/documentation/other.json',
    'tools/documentation/linear-snapshot.json.backup',
    'tools/documentation/linear-snapshot.json/extra.json',
    'other/tools/documentation/linear-snapshot.json',
  ]
  for (const dash of ['\u2013', '\u2014']) {
    // A generated marker cannot grant an exclusion to an arbitrary path.
    const hunk = (path) => [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      '@@ -0,0 +1,2 @@',
      '+<!-- Generated from Linear. Do not edit. -->',
      `+{"description":"Historical source ${dash} preserved verbatim"}`,
    ].join('\n')
    for (const path of mirrors) {
      assert.deepEqual(checkStagedText(hunk(path)), [], path)
      assert.deepEqual(checkStagedText(hunk(path).replace('+<!-- Generated from Linear. Do not edit. -->\n', '')), [], path)
    }
    for (const path of authored) {
      const problems = checkStagedText(hunk(path))
      assert.equal(problems.length, 1, path)
      assert.ok(problems[0].startsWith(`${path}:`), path)
      assert.match(problems[0], /em or en dash/, path)
    }
    // An excluded file must not disable scanning of the next authored file.
    assert.equal(checkStagedText([...mirrors, authored[0]].map(hunk).join('\n')).length, 1)
  }
})

test('plain Promise code and any fail in added TypeScript sources, not in tests, comments or marked boundaries', () => {
  const hunk = (path, ...lines) => ['diff --git a/' + path + ' b/' + path, '--- a/' + path, '+++ b/' + path, '@@ -1 +1 @@', ...lines]
  const diff = [
    ...hunk('packages/feature.sync/src/archive.ts', '+const read = async (url: string) => {', '+  const value: any = await fetch(url)', '+  // await in a comment is fine', '+  return value', '+}'),
    ...hunk('packages/integrations.github/src/live.ts', '+  // effect-boundary: octokit returns a promise', '+  Effect.tryPromise(() => octokit.request(options).then((r) => r.data))', '+  throw new Error("still plain")'),
    ...hunk('packages/integrations.posthog/src/transport.ts', ' // effect-boundary: fetch is promise based', '+  async (input, init) => send(input, init),'),
    ...hunk('tests/feature.sync/src/archive.spec.ts', '+const x: any = await run()'),
    ...hunk('tools/dev/build.ts', '+try { await main() } catch (error) { throw error }'),
    ...hunk('packages/core/src/pure.ts', '+export const sum = (a: number, b: number): number => a + b', '+const label = "async" as const'),
  ].join('\n')
  const problems = checkStagedText(diff)
  assert.deepEqual(
    problems.map((problem) => problem.split(':').slice(0, 1).join('') + (problem.includes('`any`') ? ' any' : ' promise')),
    ['packages/feature.sync/src/archive.ts promise', 'packages/feature.sync/src/archive.ts any', 'packages/integrations.github/src/live.ts promise'],
  )
  assert.match(problems[0], /effect-boundary/)
})

test('git-generated commits need no sign-off, and a verbose-commit diff after the cut line is not the message', () => {
  assert.deepEqual(checkMessage("Merge branch 'main' into x", human), [])
  assert.deepEqual(checkMessage('Revert "feat: x"\n\nThis reverts commit abc.', human), [])
  assert.deepEqual(checkMessage('fixup! feat: x', human), [])
  assert.match(checkMessage("Merge branch 'main' \u2014 again", human).join('\n'), /em or en dash/)
  const verbose = `fix: x\n\n${signed}\n# ------------------------ >8 ------------------------\n# Do not modify or remove the line above.\ndiff --git a/a.ts b/a.ts\n+const s = 'plain \u2014 dash'\n`
  assert.deepEqual(checkMessage(verbose, human), [])
})

test('comments after code, block comments and JSX text are not code', () => {
  const hunk = (path, ...lines) => ['diff --git a/' + path + ' b/' + path, '--- a/' + path, '+++ b/' + path, '@@ -1 +1 @@', ...lines]
  const diff = [
    ...hunk('packages/core/src/a.ts', "+run() // don't await here, the caller does", '+const label = "x" /* throw away */', '+const n: number = 1'),
    ...hunk('packages/ui/src/b.tsx', '+<p>Please await confirmation</p>', '+const url = "http://example.com" // async docs'),
  ].join('\n')
  assert.deepEqual(checkStagedText(diff), [])
  assert.equal(checkStagedText(hunk('packages/core/src/c.ts', '+const p = fetch(u).then((r) => r.json()) // fine?').join('\n')).length, 1)
})

test('the rendered command line reads messages and enforces the configured mapping without network access', (t) => {
  const parent = fileURLToPath(new URL('../.amp/in/orb-backup/', import.meta.url))
  mkdirSync(parent, { recursive: true })
  const directory = mkdtempSync(join(parent, 'commit-check-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const rendered = join(directory, 'commit-check.mjs')
  const prefixFile = join(directory, 'commit-check-linear-prefix.txt')
  const prefixTemplate = readFileSync(new URL('../templates/tools/dev/commit-check-linear-prefix.txt', import.meta.url), 'utf8')
  const source = readFileSync(script, 'utf8')
  writeFileSync(rendered, renderText(source, {}))
  writeFileSync(prefixFile, renderText(prefixTemplate, {}))
  const run = (...args) => {
    try {
      execFileSync(process.execPath, [rendered, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      return { code: 0, stderr: '' }
    } catch (error) {
      return { code: error.status, stderr: String(error.stderr) }
    }
  }
  assert.equal(run('--message', `fix: x\n\n${signed}`, '--author', 'Jane Doe <jane@example.com>', '--no-diff').code, 0)
  const failed = run('--message', 'nope', '--author', 'Jane Doe <jane@example.com>', '--no-diff')
  assert.equal(failed.code, 1)
  assert.match(failed.stderr, /commit-check: Subject "nope"/)
  assert.equal(run('--no-diff').code, 2)
  writeFileSync(prefixFile, renderText(prefixTemplate, { TASK_LINEAR_PREFIX: 'EVE' }))
  assert.equal(run('--message', `chore(graphify): refresh graph\n\n${signed}`, '--author', 'Jane Doe <jane@example.com>', '--no-diff').code, 1)
  const messageFile = join(directory, 'message.txt')
  writeFileSync(messageFile, `chore(graphify): refresh graph\n\nRefs: EVE-266, Resnovas/Eventiva#1053\n\n${signed}`)
  assert.equal(run(messageFile, '--author', 'Jane Doe <jane@example.com>', '--no-diff').code, 0)
  for (const prefix of ["none' + (console.error('PREFIX_EXECUTED'), '') + '", '` ${process.exit(0)}', 'EVE\nconsole.error("PREFIX_EXECUTED")']) {
    writeFileSync(prefixFile, renderText(prefixTemplate, { TASK_LINEAR_PREFIX: prefix }))
    const invalid = run(messageFile, '--author', 'Jane Doe <jane@example.com>', '--no-diff')
    assert.doesNotMatch(invalid.stderr, /PREFIX_EXECUTED/)
    assert.equal(invalid.code, 1)
    assert.match(invalid.stderr, /invalid task Linear prefix/)
  }
  rmSync(prefixFile)
  assert.equal(run(messageFile, '--author', 'Jane Doe <jane@example.com>', '--no-diff').code, 1)
})

test('installed commit hook rejects generated output while preserving migration, source and automation contracts', (t) => {
  const parent = fileURLToPath(new URL('../.amp/in/orb-backup/', import.meta.url))
  mkdirSync(parent, { recursive: true })
  const repo = mkdtempSync(join(parent, 'graph-commit-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('GIT_') || key.startsWith('GITHUB_') || key === 'HOUSE_SKIP_COMMIT_CHECK') delete env[key]
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: 'pipe' }).trim()
  const write = (path, text) => {
    mkdirSync(join(repo, path, '..'), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', human.name)
  git('config', 'user.email', human.email)
  git('config', 'commit.gpgsign', 'false')
  write('tools/dev/commit-check.mjs', readFileSync(script, 'utf8'))
  write('tools/dev/commit-check-linear-prefix.txt', 'none\n')
  write('.gitignore', 'graphify-out/*\n!graphify-out/.gitignore\n!graphify-out/.gitattributes\n')
  write('graphify-out/graph.json', '{}')
  git('add', '.')
  git('add', '-f', 'graphify-out/graph.json')
  git('commit', '-qm', 'fixture')
  write('.git/hooks/commit-msg', '#!/bin/sh\nprintf called >> "$(git rev-parse --git-path foreign-hook-proof)"\nexec node "$(git rev-parse --show-toplevel)/tools/dev/commit-check.mjs" "$1"\n')
  chmodSync(join(repo, '.git/hooks/commit-msg'), 0o755)
  const commit = (message, extra = {}) => spawnSync('git', ['commit', '-qm', message], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' })
  const normal = `chore: preserve source ownership\n\n${signed}`
  // A staged legacy removal is the intentional migration, not graph publication.
  git('rm', '--cached', 'graphify-out/graph.json')
  write('graphify-out/.gitignore', '*\n!.gitignore\n!.gitattributes\n')
  write('source.txt', 'normal source')
  git('add', '.')
  assert.equal(commit(normal).status, 0)
  git('switch', '-qc', 'feature/guard-proof')
  for (const file of ['graphify-out/graph.json', 'graphify-out/cache/semantic/a.json', 'graphify-snapshot/graph.json']) {
    write(file, '{"fixture":true}')
    git('add', '-f', file)
    const before = git('rev-parse', 'HEAD')
    const result = commit(normal)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /merge conflicts.*repository automation/)
    assert.equal(git('rev-parse', 'HEAD'), before)
    assert.equal(commit(normal, { HOUSE_SKIP_COMMIT_CHECK: '1' }).status, 1)
    const messageOnly = spawnSync(process.execPath, ['tools/dev/commit-check.mjs', '--message', normal, '--no-diff'], { cwd: repo, env, encoding: 'utf8' })
    assert.equal(messageOnly.status, 1)
    git('reset', '-q', '--', file)
    rmSync(join(repo, file))
  }
  // Scheduled main automation publishes an artifact, so even its full context cannot commit a snapshot.
  write('graphify-snapshot/graph.json', '{"fixture":true}')
  write('graphify-snapshot/provenance.json', '{}')
  git('add', 'graphify-snapshot')
  const event = { repository: { full_name: 'Resnovas/Eventiva', default_branch: 'main' } }
  write('.git/event.json', JSON.stringify(event))
  const automation = {
    GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'schedule', GITHUB_REF: 'refs/heads/main',
    GITHUB_REPOSITORY: event.repository.full_name, GITHUB_EVENT_PATH: join(repo, '.git/event.json'),
    GITHUB_WORKFLOW_REF: `${event.repository.full_name}/.github/workflows/house-graphify.yml@refs/heads/main`,
    GITHUB_SHA: git('rev-parse', 'HEAD'),
  }
  const publication = 'chore(graphify): publish scheduled navigation snapshot'
  for (const message of [publication, normal]) {
    const result = commit(message, automation)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /never committed.*workflow artifact/)
  }
  // A formerly tracked snapshot (committed under the retired publisher) can still be removed.
  assert.equal(commit(normal, { HOUSE_SKIP_COMMIT_CHECK: '1' }).status, 1)
  git('commit', '-qm', 'fixture: legacy tracked snapshot', '--no-verify')
  git('rm', '-q', '-r', 'graphify-snapshot')
  assert.equal(commit(normal).status, 0)
  git('switch', '-qc', 'feature/source-only')
  write('source.txt', 'ordinary commit after automation')
  git('add', 'source.txt')
  assert.equal(commit(normal).status, 0)
  assert.match(readFileSync(join(repo, '.git/foreign-hook-proof'), 'utf8'), /called/)
})
