@AGENTS.md

## Claude Code

Topic rules in `.claude/rules/` load automatically when you read or edit a file that matches their `paths:`. They explain the why behind each `[ARCH-xx]` check; read the one a failure points to before changing code to satisfy it.

Attribution is turned off in `.claude/settings.json`; do not add it back in commit messages or pull request bodies.

### Hooks

- **PreToolUse** blocks edits to `pnpm-lock.yaml` and to any migration in `apps/api/migrations/` that already exists on `origin/main`. Write a new migration instead; change dependencies with `pnpm add` / `pnpm remove`. If this hook cannot run, every edit is blocked: run `nvm use` (Node must strip TypeScript types) and `pnpm install`.
- **PostToolUse** formats every file in the repository you edit with Prettier and, for TypeScript and JavaScript, runs `eslint --fix` on it. Errors that remain come back to you: fix them before moving on.
- **UserPromptSubmit** records a fingerprint of the working tree, so the Stop hook knows what this turn changed.
- **Stop** runs `turbo run lint lint:root typecheck typecheck:root` when this turn changed the working tree (by any tool) and blocks the end of your turn while it fails. Fix the reported errors; do not silence a rule to get past it. After eight blocks in a row Claude Code lets the turn end, but CI still fails the pull request.
- If a hook says dependencies are missing or Node is too old, run `pnpm install` / `nvm use` and continue.

### Skills

- `/new-module`, `/new-use-case`, `/new-migration` scaffold code that follows the architecture rules. They are developer-invoked only, because modeling is developer-owned; do not imitate them unprompted.
- `verify` runs the quick gate, then `pnpm check`, and maps each `[ARCH-xx]` failure to its rule file. Use it any time, and always before you report a task as done.
- `check-screens` opens the web app in a real browser at phone size and compares a screen with the design. Use it after building or changing a screen.

### Subagent

- `architecture-reviewer` is read-only. Give it a diff or a file list; it reports what lint cannot catch (domain naming, logic in `http/`, needless abstractions, duplication, port boundaries, farm scoping, mocks instead of fakes) with `file:line`, rule and severity. Use it before opening a pull request that adds or changes a module.
