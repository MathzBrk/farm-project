# 4. Functional domain, object-oriented use cases and adapters

- Status: Accepted. ADR 0010 replaces the PostgreSQL port and adapter: use cases query `Database` directly.
- Date: 2026-12-20

## Context

The developer chose a backend code standard before modeling starts, and wants it held by checks rather than by memory, since agents will write much of the code. The domain (breeding cycle, derived state, estimated dates) must also run offline in the browser.

## Decision

- **Domain:** plain types and pure functions. No classes, `this` or `throw` (a small in-house `Result` type instead); no IO, clock or randomness (ids and dates are passed in). The domain imports no infrastructure.
- **Use cases:** one class per file, dependencies through the constructor, one public method `execute`.
- **Adapters** to external systems (PostgreSQL, object storage, e-mail): classes that implement a port.
- **Ports:** interfaces, only at a boundary with an external system. No interface for a use case.
- **Composition:** manual, in each module's `<m>.module.ts`, its only public entry. No DI container.
- **Forbidden:** abstract or base classes, generic repositories, DI containers, `utils` folders.
- **Limits:** 500 lines per file (blank lines and comments excluded), 80 lines per function, complexity 10, depth 3, 4 parameters. DRY and YAGNI.

## Consequences

- Enforced by fitness functions ARCH-01..ARCH-08 in `packages/eslint-config/architecture.js` and `base.js`, each proven by fixtures (ARCH-13).
- Use cases are tested with hand-written fakes of their ports; domain functions need no test doubles at all.
- Some repetition between adapters is accepted instead of a shared base class; real duplication is caught by jscpd (ARCH-10).
- Judgment calls lint cannot see (naming, logic leaking into `http/`, needless abstractions) are left to review and the `architecture-reviewer` subagent.
