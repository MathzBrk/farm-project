import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..');
const COMMITLINT = join(ROOT, 'node_modules', '.bin', 'commitlint');

function lint(message: string): { ok: boolean; output: string } {
  const result = spawnSync(COMMITLINT, [], { cwd: ROOT, input: message, encoding: 'utf8' });
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}` };
}

describe('commit message policy', () => {
  it('accepts a conventional commit with a known scope', () => {
    assert.equal(lint('feat(api): add health check\n').ok, true);
  });

  it('rejects an unknown scope', () => {
    const result = lint('feat(config): change something\n');
    assert.equal(result.ok, false);
    assert.match(result.output, /scope-enum/);
  });

  for (const name of ['Co-Authored-By', 'Co-authored-by']) {
    it(`rejects the trailer "${name}"`, () => {
      const result = lint(
        `feat(api): add health check\n\nBody text.\n\n${name}: Bot <bot@example.com>\n`,
      );
      assert.equal(result.ok, false);
      assert.match(result.output, /no-co-authored-by/);
    });
  }

  it('rejects a co-author line that is not in the final trailer block', () => {
    const message =
      'fix(web): fix layout\n\nCo-authored-by: Bot <bot@example.com>\n\nMore text after it.\n';
    const result = lint(message);
    assert.equal(result.ok, false);
    assert.match(result.output, /no-co-authored-by/);
  });
});
