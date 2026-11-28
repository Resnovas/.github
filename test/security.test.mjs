/**
 * @file test/security.test.mjs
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
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Linter } from 'eslint'
import { security, securityClient, securityServer, securityDeclarations } from '../templates/tools/lint/security.mjs'
import { checkPostgres, findCredentials, findSecrets, scan } from '../templates/tools/security/scan.mjs'

const scanner = fileURLToPath(new URL('../templates/tools/security/scan.mjs', import.meta.url))
const lint = (code, config) => new Linter().verify(code, [{ ...config, languageOptions: { ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } } } }])
const rules = (code, config) => lint(code, config).map((message) => message.ruleId ?? message.message)
const accepts = (config, code) => assert.deepEqual(rules(code, config), [], code)
const rejects = (config, code, rule) => assert.deepEqual([...new Set(rules(code, config))], [`house-security/${rule}`], code)
// Build key-shaped fixtures at runtime so this file never commits a secret-format string itself.
const fake = (prefix, length, alphabet = 'aB3dE5fG7hJ9kL1mN2pQ4rS6tU8vW0xY') => prefix + Array.from({ length }, (_, index) => alphabet[(index * 7) % alphabet.length]).join('')

test('1. secrets stay on the server: public secret names, client secret reads and server-only imports fail', () => {
  rejects(security, 'const key = process.env.EXPO_PUBLIC_STRIPE_SECRET_KEY', 'no-secret-env')
  rejects(security, "const key = process.env['NEXT_PUBLIC_API_TOKEN']", 'no-secret-env')
  rejects(security, 'const key = import.meta.env.VITE_DATABASE_URL', 'no-secret-env')
  accepts(security, 'const host = process.env.EXPO_PUBLIC_API_HOST; const secret = process.env.STRIPE_SECRET_KEY')
  accepts({ ...security, rules: { 'house-security/no-secret-env': ['error', { allow: ['EXPO_PUBLIC_POSTHOG_KEY'] }] } }, 'process.env.EXPO_PUBLIC_POSTHOG_KEY')

  rejects(securityClient, 'const secret = process.env.STRIPE_SECRET_KEY', 'no-secret-env')
  accepts(securityClient, 'const host = process.env.EXPO_PUBLIC_API_HOST')
  for (const code of [
    "import { sign } from '@acme/integrations.trust.server'",
    "import 'server-only'",
    "export * from './keys.server'",
    "const db = require('@acme/db/server')",
    "await import('./billing.server.ts')",
  ]) rejects(securityClient, code, 'no-server-import')
  accepts(securityClient, "import { Schema } from 'effect'; import { observer } from './observer'; import { serverless } from 'serverless-ui'")
})

test('1. committed and bundled secrets fail the scan without printing their value', () => {
  const github = fake('ghp_', 36)
  assert.deepEqual(findSecrets(`token = "${github}"`, 'a.ts').map((finding) => finding.subject), ['GitHub token', 'token'])
  assert.deepEqual(findSecrets(`const awsKey = "${fake('AKIA', 16, 'ABCDEFGHJKLMNPQRSTUVWXYZ234567')}"`, 'a.ts').map((finding) => finding.subject), ['AWS access key'])
  assert.deepEqual(findSecrets(['-----BEGIN', 'PRIVATE KEY-----'].join(' '), 'k.pem').map((finding) => finding.subject), ['Private key'])
  assert.deepEqual(findSecrets(`api_key: "${fake('', 32)}"`, 'c.yml').map((finding) => finding.subject), ['api_key'])
  assert.deepEqual(findSecrets('password: "${DATABASE_PASSWORD}"\ntoken = "redacted-placeholder-value-here"\nsecretName = "STRIPE_SECRET_KEY_NAME"', 'ok.yml'), [])

  const root = mkdtempSync(join(tmpdir(), 'security-bundle-'))
  try {
    mkdirSync(join(root, 'dist'))
    writeFileSync(join(root, 'dist', 'index.js'), `var e={apiKey:"${fake('sk_live_', 24)}"};`)
    writeFileSync(join(root, 'dist', 'clean.js'), 'var e={host:"https://api.example.com"};')
    const result = spawnSync(process.execPath, [scanner, '--bundle', 'dist'], { cwd: root, encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /dist\/index\.js:1 \[security\/bundle-secret\] Stripe live key/)
    assert.doesNotMatch(result.stderr, /sk_live_/)
    rmSync(join(root, 'dist', 'index.js'))
    assert.equal(spawnSync(process.execPath, [scanner, '--bundle', 'dist'], { cwd: root }).status, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('2. every PostgreSQL table enables and forces RLS, has a policy, and no role bypasses it', () => {
  const secure = 'CREATE TABLE invoice (id uuid PRIMARY KEY);\nALTER TABLE invoice ENABLE ROW LEVEL SECURITY;\nALTER TABLE invoice FORCE ROW LEVEL SECURITY;\nCREATE POLICY invoice_tenant ON invoice USING (tenant = current_setting(\'app.tenant\')::uuid);\nCREATE ROLE app LOGIN NOBYPASSRLS;'
  assert.deepEqual(checkPostgres([{ path: '0001.sql', text: secure }]), [])
  assert.deepEqual(checkPostgres([{ path: '0001.sql', text: 'CREATE TABLE "public"."invoice" (id uuid PRIMARY KEY);' }, { path: '0002.sql', text: 'ALTER TABLE invoice ENABLE ROW LEVEL SECURITY; ALTER TABLE invoice FORCE ROW LEVEL SECURITY; CREATE POLICY p ON invoice USING (true);' }]), [])
  const findings = checkPostgres([{ path: '0001.sql', text: "CREATE TABLE payment (id uuid PRIMARY KEY);\nALTER TABLE payment ENABLE ROW LEVEL SECURITY;\n-- ALTER TABLE payment FORCE ROW LEVEL SECURITY;\nCOMMENT ON TABLE payment IS 'CREATE POLICY x ON payment';\nALTER ROLE app BYPASSRLS;" }])
  assert.deepEqual(findings.map((finding) => `${finding.rule}:${finding.subject}:${finding.line}`), ['bypassrls:BYPASSRLS:5', 'rls-force:payment:1', 'rls-policy:payment:1'])
  assert.deepEqual(checkPostgres([{ path: 'a.sql', text: 'CREATE TABLE gone (id uuid); DROP TABLE gone;' }]), [])
})

test('3. sequential keys fail in PostgreSQL and SQLite migrations; random UUIDs pass', () => {
  const findings = checkPostgres([{ path: '0001.sql', text: 'CREATE TABLE t (id bigserial PRIMARY KEY, n integer GENERATED ALWAYS AS IDENTITY);\nALTER TABLE t ENABLE ROW LEVEL SECURITY; ALTER TABLE t FORCE ROW LEVEL SECURITY; CREATE POLICY p ON t USING (true);' }])
  assert.deepEqual(findings.map((finding) => finding.subject), ['BIGSERIAL', 'GENERATED ALWAYS AS IDENTITY'])
  const root = mkdtempSync(join(tmpdir(), 'security-sqlite-'))
  try {
    mkdirSync(join(root, 'sqlite'))
    writeFileSync(join(root, 'sqlite', '0001.sql'), 'CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT);')
    assert.deepEqual(scan({ root, sqlite: ['sqlite'] }).findings.map((finding) => finding.rule), ['sequential-id'])
    writeFileSync(join(root, 'sqlite', '0001.sql'), "CREATE TABLE t (id text PRIMARY KEY); -- not AUTOINCREMENT\nINSERT INTO t VALUES ('serial');")
    assert.deepEqual(scan({ root, sqlite: ['sqlite'] }).findings, [])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('4 and 6. admin guards and rate limits are declared on every registration', () => {
  const config = securityDeclarations([{ callee: 'Action.define', argument: 1, properties: ['permission', 'rateLimit'], message: 'Declare both.' }])
  accepts(config, "Action.define('admin.users.delete', { permission: 'admin.users.delete', rateLimit: { requests: 5, per: 'minute' } })")
  rejects(config, "Action.define('admin.users.delete', { rateLimit: { requests: 5, per: 'minute' } })", 'require-declaration')
  rejects(config, "Action.define('ai.summarise', { permission: 'ai.summarise' })", 'require-declaration')
  rejects(config, "Action.define('ai.summarise', options)", 'require-declaration')
  accepts(config, "other.define('x', {})")
  assert.match(lint("Action.define('a.b', { permission: 'a.b' })", config)[0].message, /Action\.define is registered without rateLimit\. Declare both\./)
  const sourced = securityDeclarations([{ callee: 'define', source: '(?:^|/)action(?:\\.ts)?$', argument: 1, properties: ['permission'], message: 'Declare it.' }])
  accepts(sourced, "import { define } from './action.ts'; const write = { permission: 'crm.write' }; define('crm.create', { ...write, version: 1 })")
  accepts(sourced, "import { define } from './machine.ts'; define({ pending: ['done'] })")
  rejects(sourced, "import { define } from '@acme/contracts/action'; let write = { permission: 'crm.write' }; define('crm.create', { ...write })", 'require-declaration')
  rejects(sourced, "import { define } from '@acme/contracts/action'; const write = { scope: 'crm' }; define('crm.create', { ...write })", 'require-declaration')
  rejects(sourced, "import { define } from '@acme/contracts/action'; define('crm.create', options)", 'require-declaration')
  accepts(sourced, "import { define } from './action.ts'; const common = { permission: 'x.y' }; define('x.a', common); define('x.b', { ...common, flag: 'f' })")
})

test('5. common admin and test credentials fail in code and data; unique fixed identifiers pass', () => {
  for (const code of [
    "const user = { username: 'admin', password: 'password' }",
    "login({ email: 'root@example.com', password: 'Unique-1' })",
    "const password = '123456'",
    'const form = <Login username="administrator" />',
  ]) rejects(security, code, 'no-common-credentials')
  accepts(security, "const user = { username: 'test-50217394', password: process.env.TEST_PASSWORD, role: 'admin' }")
  assert.deepEqual(findCredentials('users:\n  - username: admin\n    password: "changeme"', 'seed.yml').map((finding) => finding.subject), ['username=admin', 'password=changeme'])
  assert.deepEqual(findCredentials('{"username": "50217394", "password_hint": "admin"}', 'fixture.json'), [])
})

test('7. public input is decoded on the server, SQL binds parameters and HTML is never raw', () => {
  rejects(securityServer, 'const handle = (request) => { const body = request.body; return save(body.name) }', 'require-input-decode')
  rejects(securityServer, 'function* h() { const request = yield* Request; const page = request.searchParams.get("page"); return page }', 'require-input-decode')
  accepts(securityServer, 'const handle = (request) => Schema.decodeUnknown(Input)(request.body)')
  accepts(securityServer, 'function* h() { const request = yield* Request; return yield* request.text.pipe(Effect.flatMap(Schema.decode(Envelope))) }')
  accepts(securityServer, 'const route = (response) => response.headers')

  for (const code of ['sql.unsafe(`DELETE FROM t WHERE id = ${id}`)', 'function* run() { yield* sql.unsafe(statement) }', 'sql.raw(column)', "db.query('SELECT * FROM t WHERE id = ' + id)", 'db.prepare(`SELECT * FROM ${table}`)']) rejects(security, code, 'no-raw-sql')
  accepts(security, 'sql`SELECT * FROM t WHERE id = ${id}`; sql.unsafe(`CREATE INDEX t_id ON t(id)`); sql`CREATE TRIGGER ${sql(name)} BEFORE DELETE ON ${sql(table)}`; db.query("SELECT 1"); cache.get(`${a}:${b}`); harness.execute(`fixture.${kind}`)')
  rejects(security, 'db.execute(`select * from t where id = ${id}`)', 'no-raw-sql')

  for (const code of ['const view = <div dangerouslySetInnerHTML={{ __html: comment }} />', 'node.innerHTML = comment', "node.insertAdjacentHTML('beforeend', comment)", 'document.write(comment)']) rejects(security, code, 'no-raw-html')
  const sanitised = { ...security, rules: { 'house-security/no-raw-html': ['error', { sanitizers: ['sanitizeHtml'] }] } }
  accepts(sanitised, 'const view = <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(comment) }} />; node.innerHTML = sanitizeHtml(comment)')
  rejects(sanitised, 'const view = <div dangerouslySetInnerHTML={{ __html: comment }} />', 'no-raw-html')
  accepts(security, 'const view = <Text>{comment}</Text>; node.textContent = comment')
})

test('the scan baseline accepts only tracked violations and only shrinks', () => {
  const root = mkdtempSync(join(tmpdir(), 'security-baseline-'))
  try {
    mkdirSync(join(root, 'pg'))
    writeFileSync(join(root, 'pg', '0001.sql'), 'CREATE TABLE legacy (id text PRIMARY KEY);')
    const entries = ['rls-enable', 'rls-force', 'rls-policy'].map((rule) => ({ rule, path: 'pg/0001.sql', subject: 'legacy', issue: 'EVE-999', reason: 'Policy design pending.' }))
    assert.deepEqual(scan({ root, postgres: ['pg'], baseline: { entries } }), { findings: [], stale: [] })
    assert.throws(() => scan({ root, postgres: ['pg'], baseline: { entries: [{ ...entries[0], issue: '' }] } }), /own follow-up issue/)
    writeFileSync(join(root, 'pg', '0002.sql'), 'ALTER TABLE legacy ENABLE ROW LEVEL SECURITY;')
    assert.deepEqual(scan({ root, postgres: ['pg'], baseline: { entries } }).stale.map((entry) => entry.rule), ['rls-enable'])
    writeFileSync(join(root, 'baseline.json'), JSON.stringify({ entries }))
    const result = spawnSync(process.execPath, [scanner, '--postgres', 'pg', '--baseline', 'baseline.json'], { cwd: root, encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /stale-baseline\] rls-enable pg\/0001\.sql legacy no longer occurs/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('--tracked scans committed files, including data-file credentials', () => {
  const root = mkdtempSync(join(tmpdir(), 'security-tracked-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: root })
    mkdirSync(join(root, 'seeds'), { recursive: true })
    writeFileSync(join(root, 'seeds', 'users.json'), '{"username": "admin", "password": "admin"}')
    writeFileSync(join(root, 'untracked.env'), `TOKEN=${fake('ghp_', 36)}`)
    execFileSync('git', ['add', 'seeds/users.json'], { cwd: root })
    assert.deepEqual(scan({ root, tracked: true }).findings.map((finding) => `${finding.path}:${finding.subject}`), ['seeds/users.json:username=admin', 'seeds/users.json:password=admin'])
    assert.deepEqual(scan({ root, tracked: true, exclude: ['seeds/'] }).findings, [])
    writeFileSync(join(root, 'seeds', 'users.json'), '{"username": "50217394"}')
    assert.deepEqual(scan({ root, tracked: true }).findings, [])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the house repository itself passes its tracked secret scan', () => {
  assert.deepEqual(scan({ root: fileURLToPath(new URL('..', import.meta.url)), tracked: true }).findings, [])
})
