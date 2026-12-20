// PostToolUse (Edit|Write): formats the edited file and lints it with --fix. Remaining
// errors go to stderr with exit code 2, which Claude Code shows to Claude without
// undoing the edit.
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';

import {
  type HookInput,
  projectDir,
  projectRelative,
  readInput,
  type Runner,
  runner,
} from './lib.ts';

const LINTED = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs']);
const FORMATTED = new Set([...LINTED, '.json', '.md', '.yaml', '.yml', '.css', '.html']);

export interface Deps {
  projectDir: string;
  hasTools: boolean;
  run: Runner;
}

export interface Outcome {
  exitCode: 0 | 2;
  stderr?: string;
}

/**
 * A file this hook formats: a known extension, inside the project. Memory, plan and scratch
 * files outside the repo have no Prettier or ESLint config here.
 */
const isHandled = (file: string | undefined, dir: string): file is string =>
  file !== undefined && FORMATTED.has(extname(file)) && projectRelative(dir, file) !== undefined;

export function decide(input: HookInput, deps: Deps): Outcome {
  const file = input.tool_input?.file_path;
  if (!isHandled(file, deps.projectDir)) return { exitCode: 0 };
  const extension = extname(file);
  if (!deps.hasTools) {
    return { exitCode: 0, stderr: 'post-edit: node_modules is missing; run pnpm install.' };
  }

  const bin = (name: string) => join(deps.projectDir, 'node_modules', '.bin', name);
  const problems: string[] = [];
  const format = deps.run(bin('prettier'), ['--write', '--ignore-unknown', file]);
  if (format.status !== 0) problems.push(format.output);
  if (LINTED.has(extension)) {
    const lint = deps.run(bin('eslint'), ['--fix', '--no-warn-ignored', '--max-warnings=0', file]);
    if (lint.status !== 0) problems.push(lint.output);
  }
  return problems.length > 0
    ? { exitCode: 2, stderr: `Fix these problems in ${file}:\n${problems.join('\n')}` }
    : { exitCode: 0 };
}

function main(): void {
  const dir = projectDir();
  const outcome = decide(readInput(), {
    projectDir: dir,
    hasTools: existsSync(join(dir, 'node_modules', '.bin', 'eslint')),
    run: runner(dir),
  });
  if (outcome.stderr) process.stderr.write(`${outcome.stderr}\n`);
  process.exit(outcome.exitCode);
}

if (import.meta.main) main();
