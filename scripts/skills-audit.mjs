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
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { applyArchive, archivePlan, audit, DEFAULT_BUDGET, display, formatReport, logUsage } from './lib/skills-audit.mjs'
import { applyCollapse, collapsePlan, formatProblems } from './lib/skills-placement.mjs'

const usage = `Usage:
  node scripts/skills-audit.mjs [lint] [--repo <dir>] [--personal-only] [--since <days>] [--budget <chars>] [--json] [--collapse | --archive] [--yes]
  node scripts/skills-audit.mjs log-usage   (Claude Code PostToolUse hook; reads the event on stdin)

Without --repo it audits this computer's skill folders and user-level rule files.
lint prints only placement and description problems, like a linter. Any error exits 1.
--collapse fixes placement on this computer: house skills are archived, and skills
elsewhere move into ~/.agents/skills and are linked back. --archive moves the audit's
"archive" candidates. Both go to ~/.agents/skills-archive/<date>/ after confirmation
and only work in machine mode.`

const home = process.env.SKILLS_AUDIT_HOME || homedir()
const houseDir = process.env.SKILLS_AUDIT_HOUSE || fileURLToPath(new URL('../templates/.agents/skills', import.meta.url))

if (process.argv[2] === 'log-usage') {
  // A hook must never block the agent: log what it can and always exit 0.
  try {
    logUsage(readFileSync(0, 'utf8'), { home, now: Date.now() })
  } catch (error) {
    console.error(`skills-audit log-usage: ${error.message}`)
  }
  process.exit(0)
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    repo: { type: 'string' }, 'personal-only': { type: 'boolean' }, since: { type: 'string', default: '90' },
    budget: { type: 'string', default: String(DEFAULT_BUDGET) }, json: { type: 'boolean' }, archive: { type: 'boolean' }, collapse: { type: 'boolean' },
    yes: { type: 'boolean' }, help: { type: 'boolean' },
  },
})
if (values.help) {
  console.log(usage)
  process.exit(0)
}
const sinceDays = Number(values.since)
const budget = Number(values.budget)
const lintOnly = positionals[0] === 'lint'
if (!(sinceDays > 0) || !(budget > 0) || (positionals.length && !lintOnly) || (values.archive && values.collapse)) {
  console.error(`Invalid arguments.\n\n${usage}`)
  process.exit(2)
}
if ((values.archive || values.collapse) && values.repo) {
  console.error('--archive and --collapse work in machine mode only. Repository skills are rendered or committed: change them at their source instead.')
  process.exit(2)
}

const report = audit({ mode: values.repo ? 'repo' : 'machine', home, cwd: resolve(values.repo ?? process.cwd()), now: Date.now(), sinceDays, budget, personalOnly: Boolean(values['personal-only']), houseDir })
const errors = report.problems.filter((problem) => problem.severity === 'error').length
if (lintOnly) process.stdout.write(values.json ? `${JSON.stringify(report.problems, null, 2)}\n` : formatProblems(report.problems, report.cwd) || 'No skill problems.\n')
else process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report))

const date = new Date().toISOString().slice(0, 10)
const plan = values.collapse ? collapsePlan(report.problems, { home, date }) : values.archive ? archivePlan(report, { home, date }) : undefined
if (plan) {
  if (!plan.length) {
    console.log('\nNothing to move.')
  } else {
    console.log(`\n${values.collapse ? 'Collapse' : 'Archive'} plan:`)
    for (const step of plan) console.log(`  ${step.type ?? 'archive'}: ${display(step.from, home)}${step.to ? ` -> ${display(step.to, home)}` : ''}  (${step.reason})`)
    let confirmed = values.yes
    if (!confirmed) {
      if (!process.stdin.isTTY) {
        console.error('Refusing to move skills without a terminal to confirm. Review the plan, then rerun with --yes.')
        process.exit(1)
      }
      const prompt = createInterface({ input: process.stdin, output: process.stdout })
      confirmed = /^y(?:es)?$/i.test((await prompt.question(`Carry out ${plan.length} steps? [y/N] `)).trim())
      prompt.close()
    }
    if (confirmed) {
      const done = values.collapse ? applyCollapse(plan, { home, date }) : applyArchive(plan)
      console.log(`Done: ${done.length} steps. Each is recorded in the archive's manifest.jsonl. Rerun the audit to check what is left.`)
    } else {
      console.log('Cancelled; nothing moved.')
    }
  }
}
// Problems fail the run like a linter, so an agent running the tool knows to fix them.
process.exitCode = errors && !plan ? 1 : 0
