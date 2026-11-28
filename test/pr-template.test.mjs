/**
 * @file test/pr-template.test.mjs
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

// The pull request template is shaped for a one-second review (HOUSERULES-1):
// the decision-making sections stay visible in a fixed order, and the detail
// reviewers, AIs and security checks need sits in collapsed toggles.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../templates/.github/PULL_REQUEST_TEMPLATE.md', import.meta.url))
// Linear indexOf scan, as smartcloud's parser does; an unclosed comment hides
// the rest of the text, as GitHub renders it.
const stripComments = (text) => {
  let result = ''
  let from = 0
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', from)) {
    result += text.slice(from, open)
    const close = text.indexOf('-->', open + 4)
    if (close === -1) return result
    from = close + 3
  }
  return result + text.slice(from)
}

/** The visible headings in order, and the collapsed summaries, of a template body. */
export const shape = (text) => {
  const prose = stripComments(text)
  return {
    headings: [...prose.matchAll(/^## (.+)$/gm)].map((match) => match[1]),
    collapsed: [...prose.matchAll(/<details>\s*<summary>(.+?)<\/summary>/g)].map((match) => match[1]),
    firstToggle: prose.indexOf('<details>'),
    lastHeading: prose.lastIndexOf('\n## '),
  }
}

const VISIBLE = ['Summary', 'Visuals', 'Flow', 'Risks', 'Links', 'Needs from maintainer']
const COLLAPSED = ['Decisions and reasoning', 'Security', 'Evidence', 'Changes and how to test', 'AI disclosure']

test('shape reports headings hidden in comments as absent and an uncollapsed section as visible', () => {
  const bad = shape('<!-- ## Summary -->\n## Evidence\n<details>\n<summary>Security</summary>\n</details>\n')
  assert.deepEqual(shape('## Risks\n<!-- unclosed\n## Links\n').headings, ['Risks'])
  assert.deepEqual(bad.headings, ['Evidence'])
  assert.deepEqual(bad.collapsed, ['Security'])
})

test('the visible sections come first, in review order, then the collapsed detail', () => {
  const result = shape(readFileSync(path, 'utf8'))
  assert.deepEqual(result.headings, VISIBLE)
  assert.deepEqual(result.collapsed, COLLAPSED)
  assert.ok(result.lastHeading < result.firstToggle, 'no visible section after the collapsed detail')
})

test('the disclosure fields smartcloud reads stay outside comments, inside the AI disclosure toggle', () => {
  const prose = stripComments(readFileSync(path, 'utf8'))
  const toggle = prose.slice(prose.indexOf('<summary>AI disclosure</summary>'))
  for (const field of ['AI level:', 'AI tools:', 'Accountable human:', 'Human review:']) {
    assert.equal(prose.split('\n').filter((line) => line.startsWith(field)).length, 1, field)
    assert.ok(toggle.includes(`\n${field}`), field)
  }
})

test('the links line carries a closing reference a contributor fills in', () => {
  const prose = stripComments(readFileSync(path, 'utf8'))
  const links = prose.slice(prose.indexOf('## Links'), prose.indexOf('## Needs from maintainer'))
  assert.match(links, /^Closes: <task-manager-ref> · Closes #<issue> · Related: <owner\/repo#number>$/m)
})
