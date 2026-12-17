# Agent identity: who commits, and with which key and token

Tracking: [RES-89](https://linear.app/resnovas/issue/RES-89) (rule), [RES-88](https://linear.app/resnovas/issue/RES-88) (accounts and setup). The rule itself is [AI-03](../AI_POLICY.md#ai-03); this page is the how-to.

## The short version

- A repository names its agent machine user in `AGENT_IDENTITY`. The default is `none`: no bot identity, and nothing in the house tools applies one.
- Resnovas organisation repositories, including `Resnovas/Eventiva`, use `ResnovasLtd`. Repositories still in the Eventiva organisation use `EventivaLtd`.
- Agents commit, sign and open PRs as that account, with the human as reviewer. They never commit as `TGTGamer` unless he asks in the current session, and never open a PR from his account.
- Keys and tokens stay in Proton Pass. Nothing secret is ever written to a repository, a log or a chat.

## Identities

| Identity | Name and email | Signing key (Proton Pass item) | Token (Proton Pass item, field "API Key") |
| --- | --- | --- | --- |
| `ResnovasLtd` (account 112868664) | `ResnovasLtd`, `112868664+ResnovasLtd@users.noreply.github.com` | "GitHub signing key - ResnovasLtd", AI Agents Vault | "GitHub PAT - ResnovasLtd", AI Agents Vault |
| `EventivaLtd` (account 132651746) | `EventivaLtd`, `132651746+EventivaLtd@users.noreply.github.com` | "Eventiva", Eventiva vault | "GitHub PAT - EventivaLtd", AI Agents Vault |

The noreply email is the one GitHub always attributes by account ID, so the signature and the author resolve to the same account. A fine-grained token for each account is limited to the repositories the agents work in, with Contents, Pull requests (read and write) and Metadata (read), owned by the organisation that holds the repositories.

## Opting a repository in

The value is per repository and optional, like `PROJECT_TYPE`. A synced repository sets it under `sync.values` in its own `.github/smartcloud.yml`, after the `house:local` line:

```yaml
sync:
  values:
    AGENT_IDENTITY: ResnovasLtd
```

This repository sets it in [`house.yml`](../house.yml), because it renders its own root. The preset does not set it, since a preset value would be locked for every repository. Synced Climb and personal repositories therefore render `none` and get no bot identity until their owner opts in. The value, the organisation and the identity must agree: `ResnovasLtd` is refused outside the Resnovas organisation, and `EventivaLtd` outside the Eventiva organisation.

## Setting up a worktree

Configure each task worktree on its own (`git config --worktree`, with `extensions.worktreeConfig` enabled), never the global config and never the shared repository config, so a human's checkout and other agents' worktrees keep their own identity. The setup must write these together, and clear them together:

- `user.name` and `user.email` for the identity above;
- `user.signingkey` as the path to that account's public key, `gpg.format ssh`, and `commit.gpgsign`, `tag.gpgsign`, `rebase.gpgsign` and `merge.gpgsign` true;
- `gpg.ssh.allowedSignersFile` mapping each identity's email to its own public key only;
- a worktree-scoped `core.hooksPath` whose hooks refuse a commit whose author, committer or signing key do not belong to the same identity, verify the final signature before a branch moves, and check outgoing commits on push, then chain to the repository's own hooks;
- the token read from Proton Pass with `pass-cli` only when `git push` or `gh` needs it, never stored on disk.

The private key is loaded into the ssh-agent from Proton Pass (`pass-cli ssh-agent load`); git signs through the agent and only ever sees the public key file.

The reference implementation is `agent-identity.sh`, kept on the maintainer's machine outside this repository because it holds machine-specific paths, vault names and pinned fingerprints. It exposes `agent-identity.sh <identity> [worktree]`, `--clear`, `status` and `verify [rev]`, and it refuses to run unless the repository has opted in to that same identity. Any agent or machine can implement the contract above; `git log --show-signature` plus a check that author, committer and signer are one account is the test.

## Pull requests

The machine user pushes with its own token, opens the PR as a draft and requests the human as reviewer. GitHub does not let a person approve a PR they opened, which is why the PR is never opened from a human's account. A PR opened by an app, such as the Linear app, is also fine.

## Platforms that cannot use a machine user

Some platforms (Linear Code is one example) cannot commit or sign as a machine user. The agent then uses the identity that works, even if it is `TGTGamer`'s, and adds the optional callout from the PR template to the AI disclosure. It states the platform, that the commit carries the human's name only because the platform cannot use the agent identity, and that the work is agent-written, not authored by the human.

The limitation stays: GitHub treats such a PR as the human's own, so the human cannot formally approve it. The callout makes authorship clear for reviewers and does not fix that. See AI-03 for how this fits the rule that agents use their own identity.

## Limits

- Hooks run on the machine that has them. `--no-verify` skips the commit hooks, and `-c core.hooksPath=/dev/null` skips all of them. The push hook, GitHub's required signatures and the PR review are the backstop.
- An ssh-agent offers every key it holds to any process that can reach it. Keeping each identity's key in its own agent would isolate them; it is not done today.

- The `node tools/dev/surfaces.mjs check` step of `npm run check` looks for the house `commit-msg` hook under the effective hooks path. In a worktree whose `core.hooksPath` points at an identity wrapper that chains to it, it reports the hook missing. Run the check with `core.hooksPath` set to the repository's own hooks directory (for example through `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_n` and `GIT_CONFIG_VALUE_n` in the environment of that one command, not of `npm test`, whose throwaway repositories would then pick it up).
