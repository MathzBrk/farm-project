import { describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt } from './helpers.ts';

const RULE = 'family-herd/use-case-shape';
const FILE = 'src/modules/herd/application/use-cases/register-calving.ts';

const lint = (code: string, file = FILE) =>
  lintAt(code, file, [...node, ...apiConfig({ root: '/virtual/apps/api' })], '/virtual/apps/api');

const USE_CASE = `
export type RegisterCalvingInput = { farmId: string };

export class RegisterCalving {
  private readonly now: () => Date;

  constructor(now: () => Date) {
    this.now = now;
  }

  execute(input: RegisterCalvingInput): string {
    return this.describe(input);
  }

  private describe(input: RegisterCalvingInput): string {
    return \`\${input.farmId} \${this.now().toISOString()}\`;
  }

  private label(): string {
    return 'calving';
  }
}
`;

describe('ARCH-06 use case shape', () => {
  it('allows one class with execute, private helpers and type exports', async () => {
    expect((await lint(USE_CASE)).filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it.each([
    ['two exported classes', `${USE_CASE}\nexport class Other { execute(): void {} }\n`],
    ['an exported function', `${USE_CASE}\nexport function helper(): number { return 1; }\n`],
    ['a public method other than execute', USE_CASE.replace('private label', 'label')],
    ['no execute method', USE_CASE.replace('execute(input', 'run(input')],
    ['no class at all', 'export type X = { a: string };\n'],
    [
      'a public arrow-function field',
      USE_CASE.replace(
        "private label(): string {\n    return 'calving';\n  }",
        "label = (): string => 'calving';",
      ),
    ],
  ])('rejects %s', async (_case, code) => {
    expect(archMessages(await lint(code), RULE, 'ARCH-06').length).toBeGreaterThan(0);
  });

  it('accepts the class exported through a specifier', async () => {
    const code = USE_CASE.replace('export class RegisterCalving', 'class RegisterCalving');
    const messages = await lint(`${code}\nexport { RegisterCalving };\n`);

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it('ignores tests next to the use case', async () => {
    const messages = await lint(
      'export function fake(): number { return 1; }\n',
      'src/modules/herd/application/use-cases/register-calving.test.ts',
    );

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });
});
