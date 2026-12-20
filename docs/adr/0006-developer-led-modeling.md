# 6. Domain and relational modeling is developer-led

- Status: Accepted
- Date: 2026-12-20
- Decision record: AD-007

## Context

The developer wants to practice domain and relational modeling on this project. Agents are fast at producing entities and tables, which would take that learning away and fix a model before the developer has reasoned about it.

## Decision

- Entities, value objects, aggregates, domain events and the relational schema are a separate feature (M1), done by the developer.
- The foundation creates no tables, entities or business modules.
- Agents must not create or reshape entities, tables, migrations or business modules unless the developer asks for that specific change. The scaffolding skills (`/new-module`, `/new-use-case`, `/new-migration`) are developer-invoked only (`disable-model-invocation: true`).

## Consequences

- `AGENTS.md`, the domain and database rules and the skills state the boundary, so a fresh agent session knows it.
- The architecture is proven by fixtures instead of a sample module (see ADR 0007).
- M1 moves at the developer's pace; agents can still review a model, explain trade-offs and write tests or adapters around it when asked.
