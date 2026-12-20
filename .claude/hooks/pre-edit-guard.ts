// PreToolUse (Edit|Write|NotebookEdit): blocks edits to pnpm-lock.yaml and to migrations
// that already reached main (ADR 0001). Everything else is allowed.
import { isAbsolute, relative } from 'node:path';

import { type HookInput, projectDir, readInput, runner } from './lib.ts';

export type Decision = { kind: 'allow'; message?: string } | { kind: 'deny'; reason: string };

export interface Deps {
  projectDir: string;
  /** Whether the path exists on origin/main; undefined when origin/main cannot be read. */
  existsOnMain: (path: string) => boolean | undefined;
}

export function decide(input: HookInput, deps: Deps): Decision {
  const filePath = input.tool_input?.file_path;
  if (!filePath) return { kind: 'allow' };
  const path = (isAbsolute(filePath) ? relative(deps.projectDir, filePath) : filePath)
    .split('\\')
    .join('/');

  if (path === 'pnpm-lock.yaml') {
    return {
      kind: 'deny',
      reason: 'pnpm-lock.yaml is generated: change dependencies with pnpm add / pnpm remove.',
    };
  }
  if (!path.startsWith('apps/api/migrations/')) return { kind: 'allow' };

  const merged = deps.existsOnMain(path);
  if (merged === undefined) {
    return {
      kind: 'allow',
      message:
        'pre-edit-guard: origin/main is not available, so merged migrations are not checked.',
    };
  }
  return merged
    ? {
        kind: 'deny',
        reason: `${path} is already on main and migrations are forward-only: write a new migration with pnpm --filter @family-herd/api db:migrate:create <name>. See docs/adr/0001-pg-node-pg-migrate-forward-only.md`,
      }
    : { kind: 'allow' };
}

function main(): void {
  const dir = projectDir();
  const git = runner(dir);
  const decision = decide(readInput(), {
    projectDir: dir,
    existsOnMain: (path) => {
      if (git('git', ['rev-parse', '--verify', '--quiet', 'origin/main']).status !== 0) {
        return undefined;
      }
      return git('git', ['cat-file', '-e', `origin/main:${path}`]).status === 0;
    },
  });
  if (decision.kind === 'deny') {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: decision.reason,
        },
      }),
    );
  } else if (decision.message) {
    process.stderr.write(`${decision.message}\n`);
  }
}

if (import.meta.main) main();
