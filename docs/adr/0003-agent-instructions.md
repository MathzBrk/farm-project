# 3. Agent instructions: AGENTS.md, path-scoped rules, hooks

- Status: Accepted
- Date: 2026-12-20
- Decision record: AD-004

## Context

After M1, AI coding agents will write most of the code. They need the project context at the start of every session, but a long instruction file costs context on every turn and is followed less reliably (Claude Code's docs advise keeping `CLAUDE.md` under about 200 lines). More than one AI tool may be used, and written instructions are guidance, not enforcement.

## Decision

- `AGENTS.md` at the root is the single source of project instructions (at most 200 lines): purpose, commands, definition of done, language policy, glossary, domain invariants, architecture summary, working agreement.
- `CLAUDE.md` imports it with `@AGENTS.md` and adds only Claude Code notes (hooks, skills, subagent).
- Topic rules live in `.claude/rules/*.md` with `paths:` frontmatter, so each loads only when a matching file is read or edited. Each explains why and names the check that enforces it.
- Enforcement comes from deterministic gates: ESLint fitness functions, Vitest checks, Claude Code hooks (PreToolUse, PostToolUse, Stop) and CI.
- Decisions are recorded as ADRs in `docs/adr/`.

## Consequences

- Session context stays small; detail arrives when the agent touches the relevant area.
- Other tools that read `AGENTS.md` get the same instructions.
- Instructions and checks can drift; `scripts/harness.test.ts` checks the size of `AGENTS.md`, the rules' frontmatter, the settings and the hook paths, and each fitness function message points back to its rule file.
- A rule without a check is only a request; anything important must also become a gate.
