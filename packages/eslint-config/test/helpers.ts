import { join } from 'node:path';

import { ESLint, type Linter } from 'eslint';
import { configs as tsConfigs } from 'typescript-eslint';
import { expect } from 'vitest';

const REPO_ROOT = join(import.meta.dirname, '..', '..', '..');

/**
 * Lints an inline snippet as if it lived at `filePath`, with only the given configs.
 * Typed rules are disabled: the TypeScript project service cannot see virtual files.
 */
export async function lintAt(
  code: string,
  filePath: string,
  configs: Linter.Config[],
  cwd = REPO_ROOT,
): Promise<Linter.LintMessage[]> {
  const eslint = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: [...configs, tsConfigs.disableTypeChecked],
  });
  return lintWith(eslint, code, join(cwd, filePath));
}

async function lintWith(eslint: ESLint, code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) throw new Error('ESLint returned no result');
  expect(result.fatalErrorCount, JSON.stringify(result.messages)).toBe(0);
  return result.messages;
}

/** Messages from `ruleId` that follow the ARCH-14 format for the given id. */
export function archMessages(
  messages: Linter.LintMessage[],
  ruleId: string,
  archId: string,
): Linter.LintMessage[] {
  const format = new RegExp(`^\\[${archId}\\] .+ See \\S+`);
  return messages.filter((m) => m.ruleId === ruleId && format.test(m.message));
}
