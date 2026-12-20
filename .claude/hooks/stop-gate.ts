// Stop: before the agent ends its turn, runs lint and typecheck for every workspace and
// the root (scripts, eslint-config, hooks) when the working tree has changes. Exit code 2
// sends the errors back to the agent and keeps it working; Claude Code caps consecutive
// blocks, so a tree that keeps failing cannot loop forever.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectDir, type Runner, runner } from './lib.ts';

export interface Deps {
  projectDir: string;
  nodeVersion: string;
  requiredVersion: string;
  hasTools: boolean;
  run: Runner;
}

export interface Outcome {
  exitCode: 0 | 2;
  stderr?: string;
}

const parts = (version: string) =>
  version
    .trim()
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);

/** True when `actual` is at least `required`; missing parts of `required` count as 0. */
function satisfies(actual: string, required: string): boolean {
  const have = parts(actual);
  const need = parts(required);
  for (const [index, wanted] of need.entries()) {
    const got = have[index] ?? 0;
    if (got !== wanted) return got > wanted;
  }
  return true;
}

export function decide(deps: Deps): Outcome {
  if (!satisfies(deps.nodeVersion, deps.requiredVersion)) {
    return {
      exitCode: 0,
      stderr: `stop-gate skipped: Node ${deps.nodeVersion} is older than .nvmrc (${deps.requiredVersion}); run nvm use.`,
    };
  }
  if (!deps.hasTools) {
    return { exitCode: 0, stderr: 'stop-gate skipped: node_modules is missing; run pnpm install.' };
  }
  if (deps.run('git', ['status', '--porcelain']).output === '') return { exitCode: 0 };

  const turbo = join(deps.projectDir, 'node_modules', '.bin', 'turbo');
  const checks = deps.run(turbo, [
    'run',
    'lint',
    'lint:root',
    'typecheck',
    'typecheck:root',
    '--output-logs=errors-only',
  ]);
  return checks.status === 0
    ? { exitCode: 0 }
    : {
        exitCode: 2,
        stderr: `Lint or typecheck failed; fix these before finishing:\n${checks.output}`,
      };
}

function main(): void {
  const dir = projectDir();
  const nvmrc = join(dir, '.nvmrc');
  const outcome = decide({
    projectDir: dir,
    nodeVersion: process.version,
    requiredVersion: existsSync(nvmrc) ? readFileSync(nvmrc, 'utf8') : '0',
    hasTools: existsSync(join(dir, 'node_modules', '.bin', 'turbo')),
    run: runner(dir),
  });
  if (outcome.stderr) process.stderr.write(`${outcome.stderr}\n`);
  process.exit(outcome.exitCode);
}

if (import.meta.main) main();
