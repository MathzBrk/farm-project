# 9. Stacked pull requests, merged by rebase

- Status: Proposed (stacking is in use; the rebase merge method awaits the developer's approval)
- Date: 2026-12-20
- Decision record: AD-012

## Context

The foundation (M0) touches tooling, database access, tests, CI, lint rules and the agent harness. One large pull request cannot be reviewed well. The repository also forbids AI attribution in commits, and every commit must pass commitlint.

## Decision

- Work is delivered as a stack of small, dedicated pull requests created with `gh stack` (extension `github/gh-stack`): `gh stack add` per layer, `gh stack submit` to open them, `gh stack sync` / `gh stack rebase` to restack after a change below. No manual force push.
- Each layer has one concern and passes CI on its own; the first layer activates the commit policy and CI so every later layer is gated. CI runs on pull requests against any base branch.
- The stack is merged with `gh stack merge --merge-method rebase`.

## Consequences

- `main` keeps one commit per task, each already checked by commitlint, in linear history.
- Squash merges are avoided, so GitHub cannot add `Co-authored-by` trailers to a squash commit.
- More branches to keep in sync; `gh stack sync` does it.
- Checks that compare against a base (migration immutability, ARCH-12) compare with `main`, not the PR base.
- Branch protection on `main` (required CI, rebase merge allowed) is a manual setting the developer enables.
