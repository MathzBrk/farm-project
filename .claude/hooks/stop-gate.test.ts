import { describe, expect, it } from 'vitest';

import { decide } from './stop-gate.ts';

function fakeRunner(results: Record<string, { status: number; output: string }>) {
  const calls: string[] = [];
  const run = (command: string) => {
    calls.push(command);
    return results[command] ?? { status: 0, output: '' };
  };
  return { calls, run };
}

const TURBO = '/repo/node_modules/.bin/turbo';
const base = {
  projectDir: '/repo',
  nodeVersion: 'v26.10.0',
  requiredVersion: '26.10.0',
  hasTools: true,
  turnStart: undefined,
  fingerprint: () => 'now',
};

describe('stop gate', () => {
  it('does nothing when the working tree is clean', () => {
    const { calls, run } = fakeRunner({ git: { status: 0, output: '' } });

    expect(decide({ ...base, run })).toEqual({ exitCode: 0 });
    expect(calls).toEqual(['git']);
  });

  it('runs lint and typecheck when there are changes and passes when they pass', () => {
    const { calls, run } = fakeRunner({ git: { status: 0, output: ' M apps/api/src/app.ts' } });

    expect(decide({ ...base, run })).toEqual({ exitCode: 0 });
    expect(calls).toEqual(['git', TURBO]);
  });

  it('blocks the end of the turn with the errors when a check fails', () => {
    const { run } = fakeRunner({
      git: { status: 0, output: '?? apps/api/src/new.ts' },
      [TURBO]: {
        status: 1,
        output: "error TS2322: Type 'string' is not assignable to type 'number'.",
      },
    });

    expect(decide({ ...base, run })).toEqual({
      exitCode: 2,
      stderr: expect.stringContaining('TS2322') as unknown,
    });
  });

  it('does nothing when this turn left the tree as it found it (developer work in progress)', () => {
    const { calls, run } = fakeRunner({ git: { status: 0, output: ' M apps/api/src/app.ts' } });

    expect(decide({ ...base, run, turnStart: 'same', fingerprint: () => 'same' })).toEqual({
      exitCode: 0,
    });
    expect(calls).toEqual(['git']);
  });

  it('runs the checks when this turn changed the tree', () => {
    const { calls, run } = fakeRunner({ git: { status: 0, output: ' M apps/api/src/app.ts' } });

    decide({ ...base, run, turnStart: 'before', fingerprint: () => 'after' });

    expect(calls).toEqual(['git', TURBO]);
  });

  it('skips with a message when Node is older than .nvmrc', () => {
    const { calls, run } = fakeRunner({});

    expect(decide({ ...base, nodeVersion: 'v24.3.0', run })).toEqual({
      exitCode: 0,
      stderr: expect.stringContaining('nvm use') as unknown,
    });
    expect(calls).toEqual([]);
  });

  it('skips with a message when node_modules is missing', () => {
    const { calls, run } = fakeRunner({});

    expect(decide({ ...base, hasTools: false, run })).toEqual({
      exitCode: 0,
      stderr: expect.stringContaining('pnpm install') as unknown,
    });
    expect(calls).toEqual([]);
  });

  it('accepts a newer Node and a v-prefixed or partial .nvmrc', () => {
    const { run } = fakeRunner({ git: { status: 0, output: '' } });

    expect(decide({ ...base, nodeVersion: 'v27.0.0', requiredVersion: 'v26', run })).toEqual({
      exitCode: 0,
    });
  });
});
