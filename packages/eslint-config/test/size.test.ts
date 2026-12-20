import { describe, expect, it } from 'vitest';

import base from '../base.js';
import { archMessages, lintAt } from './helpers.ts';

const FILE = 'packages/eslint-config/test/__fixtures__/size.ts';

const repeat = (count: number, line: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => line(i)).join('\n');

async function arch08(code: string, rule: string) {
  return archMessages(await lintAt(code, FILE, base), `family-herd/${rule}`, 'ARCH-08');
}

describe('ARCH-08 size limits', () => {
  it('allows a file of 500 lines and rejects 501', async () => {
    const lines = (n: number) =>
      `${repeat(n, (i) => `export const a${String(i)} = ${String(i)};`)}\n`;

    expect(await arch08(lines(500), 'max-lines')).toHaveLength(0);
    expect(await arch08(lines(501), 'max-lines')).toHaveLength(1);
  });

  it('allows a function of 80 lines and rejects 81', async () => {
    // n body lines plus 4 (signature, let, return, closing brace)
    const body = (n: number) =>
      `export function f(): number {\n  let x = 0;\n${repeat(n, () => '  x += 1;')}\n  return x;\n}\n`;

    expect(await arch08(body(76), 'max-lines-per-function')).toHaveLength(0);
    expect(await arch08(body(77), 'max-lines-per-function')).toHaveLength(1);
  });

  it('rejects a cyclomatic complexity above 10', async () => {
    const branches = (n: number) =>
      `export function f(x: number): number {\n${repeat(n, (i) => `  if (x === ${String(i)}) return ${String(i)};`)}\n  return -1;\n}\n`;

    expect(await arch08(branches(9), 'complexity')).toHaveLength(0);
    expect(await arch08(branches(10), 'complexity')).toHaveLength(1);
  });

  it('rejects blocks nested deeper than 3', async () => {
    const nested = (depth: number) =>
      `export function f(x: number): number {\n${repeat(depth, () => 'if (x > 0) {')}\nreturn x;\n${repeat(depth, () => '}')}\nreturn 0;\n}\n`;

    expect(await arch08(nested(3), 'max-depth')).toHaveLength(0);
    expect(await arch08(nested(4), 'max-depth')).toHaveLength(1);
  });

  it('rejects more than 4 parameters', async () => {
    expect(
      await arch08('export const f = (a: 1, b: 2, c: 3, d: 4) => a + b + c + d;\n', 'max-params'),
    ).toHaveLength(0);
    expect(
      await arch08(
        'export const f = (a: 1, b: 2, c: 3, d: 4, e: 5) => a + b + c + d + e;\n',
        'max-params',
      ),
    ).toHaveLength(1);
  });

  it('does not limit function length in tests', async () => {
    const code = `export function f(): number {\n  let x = 0;\n${repeat(90, () => '  x += 1;')}\n  return x;\n}\n`;
    const messages = await lintAt(code, 'packages/eslint-config/test/__fixtures__/x.test.ts', base);

    expect(messages.filter((m) => m.ruleId === 'family-herd/max-lines-per-function')).toHaveLength(
      0,
    );
  });
});
