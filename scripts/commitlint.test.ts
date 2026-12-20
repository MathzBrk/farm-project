import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const COMMITLINT = join(ROOT, 'node_modules', '.bin', 'commitlint');

function lint(message: string): { ok: boolean; output: string } {
  const result = spawnSync(COMMITLINT, [], { cwd: ROOT, input: message, encoding: 'utf8' });
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}` };
}

describe('commit message policy', () => {
  it('accepts a conventional commit with a known scope', () => {
    expect(lint('feat(api): add health check\n').ok).toBe(true);
  });

  it('rejects an unknown scope', () => {
    const result = lint('feat(config): change something\n');
    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/scope-enum/);
  });

  for (const name of ['Co-Authored-By', 'Co-authored-by']) {
    it(`rejects the trailer "${name}"`, () => {
      const result = lint(
        `feat(api): add health check\n\nBody text.\n\n${name}: Bot <bot@example.com>\n`,
      );
      expect(result.ok).toBe(false);
      expect(result.output).toMatch(/no-co-authored-by/);
    });
  }

  it('rejects a co-author line that is not in the final trailer block', () => {
    const message =
      'fix(web): fix layout\n\nCo-authored-by: Bot <bot@example.com>\n\nMore text after it.\n';
    const result = lint(message);
    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/no-co-authored-by/);
  });
});
