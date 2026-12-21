import { describe, expect, it } from 'vitest';

import { decide } from './post-edit.ts';

const PROJECT = '/repo';
const PRETTIER = `${PROJECT}/node_modules/.bin/prettier`;
const ESLINT = `${PROJECT}/node_modules/.bin/eslint`;

function fakeRunner(results: Record<string, { status: number; output: string }> = {}) {
  const calls: string[] = [];
  const run = (command: string) => {
    calls.push(command);
    return results[command] ?? { status: 0, output: '' };
  };
  return { calls, run };
}

const edit = (path: string) => ({ tool_input: { file_path: `${PROJECT}/${path}` } });

describe('post-edit hook', () => {
  it('formats and lints a TypeScript file', () => {
    const { calls, run } = fakeRunner();

    expect(
      decide(edit('apps/api/src/app.ts'), { projectDir: PROJECT, hasTools: true, run }),
    ).toEqual({
      exitCode: 0,
    });
    expect(calls).toEqual([PRETTIER, ESLINT]);
  });

  it('only formats Markdown', () => {
    const { calls, run } = fakeRunner();

    decide(edit('AGENTS.md'), { projectDir: PROJECT, hasTools: true, run });

    expect(calls).toEqual([PRETTIER]);
  });

  it('does nothing for other files', () => {
    const { calls, run } = fakeRunner();

    expect(decide(edit('docs/photo.png'), { projectDir: PROJECT, hasTools: true, run })).toEqual({
      exitCode: 0,
    });
    expect(calls).toEqual([]);
  });

  it('leaves files outside the project alone', () => {
    const { calls, run } = fakeRunner();

    expect(
      decide(
        { tool_input: { file_path: '/home/me/.claude/plans/plan.md' } },
        { projectDir: PROJECT, hasTools: true, run },
      ),
    ).toEqual({ exitCode: 0 });
    expect(calls).toEqual([]);
  });

  it('reports remaining lint errors to Claude with exit code 2', () => {
    const { run } = fakeRunner({ [ESLINT]: { status: 1, output: '3:1 error no-console' } });

    expect(
      decide(edit('apps/api/src/app.ts'), { projectDir: PROJECT, hasTools: true, run }),
    ).toEqual({
      exitCode: 2,
      stderr: expect.stringContaining('no-console') as unknown,
    });
  });

  it('skips with a message when node_modules is missing', () => {
    const { calls, run } = fakeRunner();

    expect(
      decide(edit('apps/api/src/app.ts'), { projectDir: PROJECT, hasTools: false, run }),
    ).toEqual({
      exitCode: 0,
      stderr: expect.stringContaining('pnpm install') as unknown,
    });
    expect(calls).toEqual([]);
  });
});
