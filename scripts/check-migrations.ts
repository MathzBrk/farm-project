// Rejects changes to migrations that already reached main (ARCH-12, ADR 0001).
// Compares the working tree with the point where this branch left origin/main.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const MIGRATIONS_DIR = 'apps/api/migrations';

export interface Change {
  status: 'A' | 'M' | 'D' | 'R';
  path: string;
  oldPath?: string;
}

export interface Violation {
  file: string;
  reason: string;
}

// node-pg-migrate runs every file in the folder that does not start with a dot, and finds
// the Down section with this same pattern (src/sqlMigration.ts).
const isMigration = (path: string) => !basename(path).startsWith('.');
const DOWN_MARKER = /^\s*--[\s-]*down\s+migration/im;

/** Parses `git diff --name-status -M` output. Copies (C) and type changes (T) count as modifications. */
export function parseNameStatus(output: string): Change[] {
  return output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [code = '', first = '', second] = line.split('\t');
      const letter = code.charAt(0);
      if (letter === 'R' && second) return { status: 'R', path: second, oldPath: first };
      if (letter === 'A' || letter === 'D') return { status: letter, path: first };
      return { status: 'M', path: second ?? first };
    });
}

interface Context {
  merged: Set<string>;
  newest: string | undefined;
  contents: Record<string, string>;
}

/** Changes to a migration that already reached main. */
function historyViolation(change: Change, merged: Set<string>): Violation | undefined {
  if (change.status === 'R' && change.oldPath && merged.has(change.oldPath)) {
    return { file: change.oldPath, reason: `renamed to ${change.path} after reaching main` };
  }
  if (!merged.has(change.path) || !isMigration(change.path)) return undefined;
  if (change.status === 'M') return { file: change.path, reason: 'modified after reaching main' };
  if (change.status === 'D') return { file: change.path, reason: 'deleted after reaching main' };
  return undefined;
}

/** Problems with a migration that is new on this branch. */
function newFileViolation(change: Change, { merged, newest, contents }: Context) {
  if (change.status === 'D' || !isMigration(change.path) || merged.has(change.path)) {
    return undefined;
  }
  if (!change.path.endsWith('.sql')) {
    return { file: change.path, reason: 'is not a .sql file; migrations are SQL only' };
  }
  if (newest && basename(change.path) < basename(newest)) {
    return {
      file: change.path,
      reason: `sorts before ${newest}, the newest migration on main; create it again with db:migrate:create`,
    };
  }
  if (DOWN_MARKER.test(contents[change.path] ?? '')) {
    return { file: change.path, reason: 'has a Down section; migrations are forward-only' };
  }
  return undefined;
}

export function findViolations({
  mainFiles,
  changes,
  contents,
}: {
  mainFiles: string[];
  changes: Change[];
  contents: Record<string, string>;
}): Violation[] {
  const merged = new Set(mainFiles.filter(isMigration));
  const newest = [...merged].sort((a, b) => basename(a).localeCompare(basename(b))).at(-1);
  const context: Context = { merged, newest, contents };
  return changes.flatMap((change) => {
    const violation = historyViolation(change, merged) ?? newFileViolation(change, context);
    return violation ? [violation] : [];
  });
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function main(): void {
  const base = process.env.MIGRATIONS_BASE_REF ?? 'origin/main';
  const forkPoint = git('merge-base', base, 'HEAD').trim();
  const mainFiles = git('ls-tree', '-r', '--name-only', base, '--', MIGRATIONS_DIR)
    .split('\n')
    .filter(Boolean);
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', MIGRATIONS_DIR)
    .split('\n')
    .filter(Boolean)
    .map((path): Change => ({ status: 'A', path }));
  const changes = [
    ...parseNameStatus(git('diff', '--name-status', '-M', forkPoint, '--', MIGRATIONS_DIR)),
    ...untracked,
  ];
  const contents = Object.fromEntries(
    changes
      .filter((change) => change.status !== 'D' && isMigration(change.path))
      .map((change) => [change.path, readFileSync(join(process.cwd(), change.path), 'utf8')]),
  );

  const violations = findViolations({ mainFiles, changes, contents });
  for (const { file, reason } of violations) {
    process.stderr.write(
      `[ARCH-12] ${file}: ${reason}. See docs/adr/0001-pg-node-pg-migrate-forward-only.md\n`,
    );
  }
  if (violations.length > 0) process.exit(1);
  process.stdout.write(
    `check:migrations: ${String(changes.length)} change(s) checked against ${base}\n`,
  );
}

if (import.meta.main) main();
