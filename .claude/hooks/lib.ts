// Shared plumbing for the Claude Code hooks, which run with Node's type stripping.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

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
