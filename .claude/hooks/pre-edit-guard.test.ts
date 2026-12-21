import { describe, expect, it } from 'vitest';

import { decide } from './pre-edit-guard.ts';

const PROJECT = '/repo';
const merged = new Set(['apps/api/migrations/20260101000000000_create-farms.sql']);
const deps = {
  projectDir: PROJECT,
  existsOnMain: (path: string): boolean | undefined => merged.has(path),
};
const edit = (filePath: string) => ({ tool_input: { file_path: filePath } });

describe('pre-edit guard', () => {
  it('denies edits to the lockfile', () => {
    expect(decide(edit(`${PROJECT}/pnpm-lock.yaml`), deps)).toEqual({
      kind: 'deny',
      reason: expect.stringContaining('pnpm add') as unknown,
    });
  });

  it('denies edits to a migration that is already on main', () => {
    const result = decide(
      edit(`${PROJECT}/apps/api/migrations/20260101000000000_create-farms.sql`),
      deps,
    );

    expect(result).toEqual({
      kind: 'deny',
      reason: expect.stringContaining('forward-only') as unknown,
    });
  });

  it('allows a new migration', () => {
    expect(
      decide(edit(`${PROJECT}/apps/api/migrations/20260301000000000_add-breed.sql`), deps),
    ).toEqual({
      kind: 'allow',
    });
  });

  it('allows any other file, including relative paths', () => {
    expect(decide(edit(`${PROJECT}/apps/api/src/app.ts`), deps)).toEqual({ kind: 'allow' });
    expect(decide(edit('README.md'), deps)).toEqual({ kind: 'allow' });
  });

  it('allows with a message when origin/main cannot be read', () => {
    const result = decide(edit(`${PROJECT}/apps/api/migrations/x.sql`), {
      projectDir: PROJECT,
      existsOnMain: () => undefined,
    });

    expect(result).toEqual({
      kind: 'allow',
      message: expect.stringContaining('origin/main') as unknown,
    });
  });

  it('allows files outside the project, even one named pnpm-lock.yaml', () => {
    expect(decide(edit('/elsewhere/pnpm-lock.yaml'), deps)).toEqual({ kind: 'allow' });
  });

  it('allows when the tool input has no file path', () => {
    expect(decide({}, deps)).toEqual({ kind: 'allow' });
  });
});
