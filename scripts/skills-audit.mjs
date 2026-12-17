#!/usr/bin/env node
/**
 * @file scripts/skills-audit.mjs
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

// Command-line front end for the cross-agent skills audit. See docs/skills-audit.md.

import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { applyArchive, archivePlan, audit, DEFAULT_BUDGET, display, formatReport, logUsage } from './lib/skills-audit.mjs'

const usage = `Usage:
  node scripts/skills-audit.mjs [--repo <dir>] [--personal-only] [--since <days>] [--budget <chars>] [--json] [--archive [--yes]]
  node scripts/skills-audit.mjs log-usage   (Claude Code PostToolUse hook; reads the event on stdin)

Without --repo it audits this machine's skill folders and user-level rule files.
--archive moves "archive" candidates to ~/.agents/skills-archive/<date>/ after confirmation (machine mode only).`

const home = process.env.SKILLS_AUDIT_HOME || homedir()

if (process.argv[2] === 'log-usage') {
  // A hook must never block the agent: log what it can and always exit 0.
  try {
    logUsage(readFileSync(0, 'utf8'), { home, now: Date.now() })
  } catch (error) {
    console.error(`skills-audit log-usage: ${error.message}`)
  }
  process.exit(0)
}

const { values } = parseArgs({
  options: {
    repo: { type: 'string' }, 'personal-only': { type: 'boolean' }, since: { type: 'string', default: '90' },
    budget: { type: 'string', default: String(DEFAULT_BUDGET) }, json: { type: 'boolean' }, archive: { type: 'boolean' }, yes: { type: 'boolean' }, help: { type: 'boolean' },
  },
})
if (values.help) {
  console.log(usage)
  process.exit(0)
}
const sinceDays = Number(values.since)
const budget = Number(values.budget)
if (!(sinceDays > 0) || !(budget > 0)) {
  console.error(`--since and --budget must be positive numbers.\n\n${usage}`)
  process.exit(2)
}
if (values.archive && values.repo) {
  console.error('--archive works in machine mode only. Repository skills are rendered or committed: remove them at their source instead.')
  process.exit(2)
}

const report = audit({ mode: values.repo ? 'repo' : 'machine', home, cwd: resolve(values.repo ?? process.cwd()), now: Date.now(), sinceDays, budget, personalOnly: Boolean(values['personal-only']) })
process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report))

if (values.archive) {
  const plan = archivePlan(report, { home, date: new Date().toISOString().slice(0, 10) })
  if (!plan.length) {
    console.log('\nNothing to archive.')
    process.exit(0)
  }
  console.log('\nArchive plan:')
  for (const move of plan) console.log(`  ${display(move.from, home)} -> ${display(move.to, home)}  (${move.reason})`)
  let confirmed = values.yes
  if (!confirmed) {
    if (!process.stdin.isTTY) {
      console.error('Refusing to archive without a terminal to confirm. Review the plan, then rerun with --archive --yes.')
      process.exit(1)
    }
    const prompt = createInterface({ input: process.stdin, output: process.stdout })
    confirmed = /^y(?:es)?$/i.test((await prompt.question(`Move ${plan.length} skills to the archive? [y/N] `)).trim())
    prompt.close()
  }
  if (confirmed) console.log(`Archived ${applyArchive(plan).length} skills. Each move is recorded in the archive's manifest.jsonl.`)
  else console.log('Archive cancelled; nothing moved.')
}
