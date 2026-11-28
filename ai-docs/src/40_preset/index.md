## The house preset

`smartcloud/house.yml` is the smartcloud configuration every repository
extends from its synced `.github/smartcloud.yml`:

```yaml
extends:
  - Resnovas/.github/smartcloud/house.yml@main
```

`smartcloud/house.yml` holds only the two ruleset gates that spend GitHub AI
credits (`settings.ruleset.codeQuality: errors` and
`settings.ruleset.copilotReview: true`) and extends
`smartcloud/house-base.yml`, which holds every other house value. Edit
`house-base.yml` for any other change. A repository with an owner-approved,
recorded, temporary exception extends the base preset instead: it sets
`sync.values.HOUSE_PRESET: house-base.yml` and
`settings.ruleset.copilotReview: false` after its `house:local` line and
points the managed `extends` line at `house-base.yml`. Never set
`HOUSE_PRESET` in the preset's `sync.values`, which would lock it for every
repository.

Presets are locked: a repository may add keys the preset leaves unset, or
restate a value exactly, but a different value for a key the preset sets fails
the run. Keys left unset on purpose: `settings.environments`,
`settings.ruleset.requiredDeployments`, `settings.ruleset.statusChecks.checks`
entries beyond `smartcloud`, `settings.ruleset.codeScanning.ESLint`,
`settings.ruleset.codeCoverage.enabled`, `required.ignore`,
`required.expect`, `required.timeout` and `sync.exclude`.

| Section | What it sets |
| --- | --- |
| `roles` | `maintainers` (the review gate and maintainer warning levels) and `trustedBots` (skip disclosure, DCO and title checks). |
| `links.policyBase` | Where findings link: this repository's documents on `main`. |
| `labels` | The process labels from `AI_POLICY.md#labels` and `house-sync`. |
| `conventions.rules` | Conventional pull request titles (a warning for the owner), warnings for emoji, em and en dashes, and unticked checklist items, and an error when a pull request names no work item it closes (`Closes: EVE-<number>`); trusted bots are exempt. |
| `commits` | DCO sign-off and AI attribution checks; a maintainer's own pull request gets warnings, except an AI sign-off. |
| `disclosure` | The AI disclosure in the pull request body; AI-assisted pull requests open as drafts. |
| `reviews.gate` | Two maintainer approvals for an outside author, one for a maintainer; open while fewer than two maintainers are listed. |
| `settings` | The repository baseline: merge options, features, security, the default branch ruleset with a squash merge queue, and Actions defaults. |
| `autoMerge` | Rule `dependency-updates`: Dependabot and Renovate patch and minor updates get GitHub auto-merge; repositories add rules under their own keys. Needs `contents: write` on the synced workflow job. |
| `required` | Turns on the aggregate check: the `smartcloud` job waits for every other check. |
| `sync` | Where templates come from, the `house/sync` branch, the edit check and the placeholder values. |

When you change the preset, keep it valid against smartcloud's schema (the
`yaml-language-server` line names it), and remember it applies to every
repository on its next run. Changing a locked value can make a repository's
own config, which restated the old value, fail; search the organisation first.

The organisation values (`ORG_NAME`, `LEGAL_HOLDER`, `PACKAGE_SCOPE`,
`CONDUCT_CONTACT`, `SPONSORS`) stay out of `sync.values` on purpose: the
templates write them as `{{KEY:-<Resnovas value>}}`, and a repository of
another organisation sets its own under `sync.values` after its `house:local`
line. Never add them back to the preset, which would lock them for everyone.

`required.ignore` stays out of the preset on purpose: a list the preset set
could not be extended, because presets are locked. Each house repository with
review bots lists `^CodeRabbit` and `'^Cursor '` (quoted; the trailing space
matters) under `required.ignore` after its `house:local` line, so bot checks
never gate the aggregate and the Cursor approval agent cannot deadlock with it.
Migrated Graphify callers produce no PR check. Navigation freshness is not an AP-31 gate; source-based architecture checks remain required.
