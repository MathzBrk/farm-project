import { describe, expect, it } from 'vitest';

import { projectRelative, worktreeFingerprint } from './lib.ts';

describe('projectRelative', () => {
  it('returns the path inside the project with forward slashes', () => {
    expect(projectRelative('/repo', '/repo/apps/api/src/app.ts')).toBe('apps/api/src/app.ts');
    expect(projectRelative('/repo', 'README.md')).toBe('README.md');
  });

  it('returns undefined for a file outside the project', () => {
    expect(projectRelative('/repo', '/home/me/.claude/memory/note.md')).toBeUndefined();
    expect(projectRelative('/repo', '/repo-other/x.ts')).toBeUndefined();
  });
});

describe('worktreeFingerprint', () => {
  const git =
    (diff: string, untracked: string, hashes: string) => (_command: string, args: string[]) => {
      const output = args[0] === 'diff' ? diff : args[0] === 'ls-files' ? untracked : hashes;
      return { status: 0, output };
    };

  it('is stable for the same tree', () => {
    expect(worktreeFingerprint(git('d', 'a.ts', 'h1'))).toBe(
      worktreeFingerprint(git('d', 'a.ts', 'h1')),
    );
  });

  it('changes when the diff, the untracked files or their content change', () => {
    const start = worktreeFingerprint(git('d', 'a.ts', 'h1'));

    expect(worktreeFingerprint(git('d2', 'a.ts', 'h1'))).not.toBe(start);
    expect(worktreeFingerprint(git('d', 'b.ts', 'h1'))).not.toBe(start);
    expect(worktreeFingerprint(git('d', 'a.ts', 'h2'))).not.toBe(start);
  });
});
