/**
 * @file eslint.config.mjs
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

import { funnel } from './tools/lint/funnel.mjs'

// The house ships tooling, not production TypeScript. Consumer contracts use their existing parser.
export default [
  { ignores: ['.amp/**', 'node_modules/**', '.claude/**', '.agents/**', 'graphify-out/**'] },
  { ...funnel, files: ['test/**/*.mjs', 'scripts/**/*.mjs', 'tools/lint/**/*.mjs', 'tools/verification/**/*.mjs', 'templates/tools/lint/**/*.mjs', 'templates/tools/verification/**/*.mjs', 'tools/security/**/*.mjs', 'templates/tools/security/**/*.mjs', 'tools/skills-audit/**/*.mjs', 'templates/tools/skills-audit/**/*.mjs'] },
]
