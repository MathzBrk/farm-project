// Stop: before the agent ends its turn, runs lint and typecheck for every workspace and
// the root (scripts, eslint-config, hooks) when this turn changed the working tree (compared
// with the fingerprint turn-start.ts recorded; without one, any change counts). Exit code 2
// sends the errors back to the agent and keeps it working; Claude Code caps consecutive
// blocks, so a tree that keeps failing cannot loop forever.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectDir, type Runner, runner, TURN_START_FILE, worktreeFingerprint } from './lib.ts';

export interface Deps {
  projectDir: string;
  nodeVersion: string;
  requiredVersion: string;
  hasTools: boolean;
  run: Runner;
  /** Fingerprint recorded by turn-start.ts when the prompt arrived, if any. */
  turnStart: string | undefined;
  fingerprint: () => string;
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
  // Nothing changed this turn: the dirty tree is the developer's own work in progress.
  if (deps.turnStart !== undefined && deps.fingerprint() === deps.turnStart) {
    return { exitCode: 0 };
  }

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
  const turnStartFile = join(dir, TURN_START_FILE);
  const run = runner(dir);
  const outcome = decide({
    projectDir: dir,
    nodeVersion: process.version,
    requiredVersion: existsSync(nvmrc) ? readFileSync(nvmrc, 'utf8') : '0',
    hasTools: existsSync(join(dir, 'node_modules', '.bin', 'turbo')),
    run,
    turnStart: existsSync(turnStartFile) ? readFileSync(turnStartFile, 'utf8') : undefined,
    fingerprint: () => worktreeFingerprint(run),
  });
  if (outcome.stderr) process.stderr.write(`${outcome.stderr}\n`);
  process.exit(outcome.exitCode);
}

if (import.meta.main) main();
