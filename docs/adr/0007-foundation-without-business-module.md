# 7. The foundation ends without a business module

- Status: Accepted
- Date: 2026-12-20
- Decision record: AD-008

## Context

Architecture checks are usually demonstrated with an example module. Here an example would either be throwaway code (the template's `Note` example, now removed) or an early piece of the real model, which belongs to the developer in M1 (ADR 0006). Without any module, the checks would pass trivially and prove nothing.

## Decision

- Each fitness function is proven by fixtures: for every rule ARCH-01..ARCH-08 and ARCH-11, at least one compliant snippet that passes and one violating snippet that fails with that rule's id (ARCH-13).
- Fixtures are inline code linted at virtual paths; zone rules use real files in a temporary directory so imports resolve. The suite also lints through the real config files to catch silent overrides.
- The structure a sample module would have shown is documented in the skills `/new-module` and `/new-use-case` and in `.claude/rules/backend-architecture.md`.

## Consequences

- No dead code to delete later and nothing that pre-empts M1.
- `/api` mounts an empty router and the web app renders a placeholder until M1/M2.
- The first real module is also the first real test of the rules together; fixtures must change in the same commit as any rule.
