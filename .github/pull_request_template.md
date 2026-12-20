## What

<!-- What does this change do? For a stacked PR, say which layer of the stack it is. -->

## Why

<!-- Why is it needed? Link the spec task or roadmap item. -->

## How to test

<!-- Steps a reviewer can follow to verify the change. -->

## Checklist

- [ ] `pnpm check` passes (format, lint, typecheck, tests, build, fitness functions)
- [ ] `pnpm smoke` passes when the change touches the API, the web app or their wiring
- [ ] New behaviour is covered by tests; no test was weakened, skipped or deleted to pass
- [ ] Migrations are new files only (forward-only; files already on `main` are never edited)
- [ ] `AGENTS.md`, `.claude/rules/`, `docs/adr/`, the README and `.env.example` files are updated when conventions, configuration or scripts changed
- [ ] No `Co-Authored-By` lines or AI attribution in commits or this description
