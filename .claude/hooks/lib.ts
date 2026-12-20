// Shared plumbing for the Claude Code hooks, which run with Node's type stripping.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';

interface RunResult {
  status: number;
  output: string;
}

export type Runner = (command: string, args: string[]) => RunResult;

/** The hook input Claude Code writes to stdin (only the fields these hooks read). */
export interface HookInput {
  tool_input?: { file_path?: string };
}

export function readInput(): HookInput {
  const text = readFileSync(0, 'utf8');
  return text.trim() === '' ? {} : (JSON.parse(text) as HookInput);
}

export const projectDir = (): string => process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

export function runner(cwd: string): Runner {
  return (command, args) => {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
    return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}`.trim() };
  };
}

/** The path relative to the project, with forward slashes; undefined when it is outside. */
export function projectRelative(dir: string, filePath: string): string | undefined {
  const path = (isAbsolute(filePath) ? relative(dir, filePath) : filePath).split('\\').join('/');
  return path === '..' || path.startsWith('../') || isAbsolute(path) ? undefined : path;
}

/** Where turn-start.ts records the fingerprint (ignored by git through .claude/*.lock). */
export const TURN_START_FILE = '.claude/turn-start.lock';

/**
 * A hash of the working tree's changes: the diff against HEAD plus the content of every
 * untracked, non-ignored file. Equal fingerprints mean nothing changed in between.
 * Uses git hash-object without -w, so nothing is written to the object database.
 */
export function worktreeFingerprint(run: Runner): string {
  const diff = run('git', ['diff', 'HEAD', '--no-ext-diff', '--binary']).output;
  const untracked = run('git', ['ls-files', '--others', '--exclude-standard'])
    .output.split('\n')
    .filter(Boolean);
  const contents =
    untracked.length > 0 ? run('git', ['hash-object', '--', ...untracked]).output : '';
  return createHash('sha256')
    .update(diff)
    .update('\0')
    .update(untracked.join('\n'))
    .update('\0')
    .update(contents)
    .digest('hex');
}
