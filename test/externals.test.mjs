/**
 * @file test/externals.test.mjs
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

// Reference source under externals/ is a pinned, sparse submodule per upstream.
// These tests drive tools/dev/externals.mjs against a local upstream that serves
// filtered fetches by commit, as GitHub does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkExternals, listExternals, syncExternals } from '../templates/tools/dev/externals.mjs'

const identity = ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false']
const git = (cwd, ...args) => execFileSync('git', [...identity, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()

const write = (root, files) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
}

// An upstream with source and a large tree agents never read, and a host
// repository that pins it with only src/ checked out.
const fixture = (t, { update = 'none', sparse = ['/src/'] } = {}) => {
  const base = mkdtempSync(join(tmpdir(), 'house-externals-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const upstream = join(base, 'upstream')
  mkdirSync(upstream)
  git(upstream, 'init', '--quiet')
  git(upstream, 'config', 'uploadpack.allowFilter', 'true')
  git(upstream, 'config', 'uploadpack.allowAnySHA1InWant', 'true')
  write(upstream, { 'src/index.ts': 'export const one = 1\n', 'tests/huge.txt': 'x'.repeat(10_000), 'README.md': '# upstream\n' })
  git(upstream, 'add', '.')
  git(upstream, 'commit', '--quiet', '-m', 'one')
  const pin = git(upstream, 'rev-parse', 'HEAD')

  const host = join(base, 'host')
  mkdirSync(host)
  git(host, 'init', '--quiet')
  const url = pathToFileURL(upstream).href
  const lines = ['[submodule "lib"]', '\tpath = externals/lib', `\turl = ${url}`]
  if (update) lines.push(`\tupdate = ${update}`)
  for (const path of sparse) lines.push(`\tsparse = ${path}`)
  writeFileSync(join(host, '.gitmodules'), `${lines.join('\n')}\n`)
  git(host, 'update-index', '--add', '--cacheinfo', `160000,${pin},externals/lib`)
  git(host, 'add', '.gitmodules')
  git(host, 'commit', '--quiet', '-m', 'pin lib')
  return { upstream, host, pin }
}

test('listExternals reads path, url, update, sparse paths and the pinned commit', (t) => {
  const { host, pin } = fixture(t, { sparse: ['/src/', '/README.md'] })
  const [lib] = listExternals(host)
  assert.equal(lib.name, 'lib')
  assert.equal(lib.path, 'externals/lib')
  assert.equal(lib.update, 'none')
  assert.deepEqual(lib.sparse, ['/src/', '/README.md'])
  assert.equal(lib.pin, pin)
})

test('sync checks out only the sparse paths at the pin, and check then passes', (t) => {
  const { host, pin } = fixture(t)
  assert.match(syncExternals(host).join('\n'), /externals\/lib: fetched/)
  const lib = join(host, 'externals/lib')
  assert.ok(existsSync(join(lib, 'src/index.ts')))
  assert.ok(!existsSync(join(lib, 'tests/huge.txt')))
  assert.ok(!existsSync(join(lib, 'README.md')))
  assert.equal(git(lib, 'rev-parse', 'HEAD'), pin)
  // The repository data moves under the host's .git, as `git submodule` keeps it.
  assert.match(readFileSync(join(lib, '.git'), 'utf8'), /^gitdir: /)
  assert.equal(git(host, 'status', '--porcelain'), '')
  assert.deepEqual(checkExternals(host), { problems: [], notes: [] })
  assert.match(syncExternals(host).join('\n'), /externals\/lib: up to date/)
})

test('check fails on a missing checkout, except on CI where it only notes it', (t) => {
  const { host } = fixture(t)
  assert.match(checkExternals(host).problems.join('\n'), /externals\/lib: not checked out; run node --run setup/)
  const ci = checkExternals(host, { ci: true })
  assert.deepEqual(ci.problems, [])
  assert.match(ci.notes.join('\n'), /not checked out/)
})

test('check requires update = none so a recursive clone never pulls the whole upstream', (t) => {
  const { host } = fixture(t, { update: '' })
  assert.match(checkExternals(host, { ci: true }).problems.join('\n'), /set submodule\.lib\.update = none/)
})

test('a moved pin is reported stale and sync fetches the new commit', (t) => {
  const { upstream, host, pin } = fixture(t)
  syncExternals(host)
  write(upstream, { 'src/index.ts': 'export const one = 2\n' })
  git(upstream, 'commit', '--quiet', '-am', 'two')
  const next = git(upstream, 'rev-parse', 'HEAD')
  git(host, 'update-index', '--cacheinfo', `160000,${next},externals/lib`)
  assert.match(checkExternals(host).problems.join('\n'), new RegExp(`at ${pin.slice(0, 12)}, pinned to ${next.slice(0, 12)}`))
  syncExternals(host)
  assert.equal(git(join(host, 'externals/lib'), 'rev-parse', 'HEAD'), next)
  assert.equal(readFileSync(join(host, 'externals/lib/src/index.ts'), 'utf8'), 'export const one = 2\n')
  assert.deepEqual(checkExternals(host).problems, [])
})

test('changed sparse paths are reported and sync applies them', (t) => {
  const { host } = fixture(t)
  syncExternals(host)
  git(host, 'config', '-f', '.gitmodules', '--add', 'submodule.lib.sparse', '/README.md')
  assert.match(checkExternals(host).problems.join('\n'), /sparse paths differ/)
  syncExternals(host)
  assert.ok(existsSync(join(host, 'externals/lib/README.md')))
  assert.deepEqual(checkExternals(host).problems, [])
})

test('sync refuses to replace files sitting where a submodule goes', (t) => {
  const { host } = fixture(t)
  write(host, { 'externals/lib/copied.ts': 'old subtree copy\n' })
  assert.throws(() => syncExternals(host), /holds files but is not a checkout/)
  assert.ok(existsSync(join(host, 'externals/lib/copied.ts')))
})

test('a dry run fetches nothing', (t) => {
  const { host } = fixture(t)
  assert.match(syncExternals(host, { dryRun: true }).join('\n'), /externals\/lib: would fetch/)
  assert.ok(!existsSync(join(host, 'externals/lib/.git')))
})

test('a repository without externals submodules needs nothing', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'house-externals-none-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  git(base, 'init', '--quiet')
  assert.deepEqual(listExternals(base), [])
  assert.deepEqual(syncExternals(base), [])
  assert.deepEqual(checkExternals(base), { problems: [], notes: [] })
})

test('setup fetches externals and check gates on them', () => {
  const surfaces = readFileSync(new URL('../templates/tools/dev/surfaces.mjs', import.meta.url), 'utf8')
  assert.match(surfaces, /import \{ checkExternals, syncExternals \} from '\.\/externals\.mjs'/)
  assert.match(surfaces, /syncExternals\(root, \{ dryRun \}\)/)
  assert.match(surfaces, /checkExternals\(root, \{ ci: process\.env\['CI'\] !== undefined \}\)/)
})
