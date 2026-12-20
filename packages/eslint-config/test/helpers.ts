import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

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

/**
 * Lints an inline snippet through a real eslint.config file, to catch a later object
 * that silently overrides an architecture rule. Typed rules stay off for virtual files.
 */
export async function lintWithConfigFile(
  code: string,
  filePath: string,
  configFile: string,
): Promise<Linter.LintMessage[]> {
  // Same working directory as the workspace's own lint run, so its globs resolve.
  const eslint = new ESLint({
    cwd: join(REPO_ROOT, dirname(configFile)),
    overrideConfigFile: join(REPO_ROOT, configFile),
    overrideConfig: tsConfigs.disableTypeChecked,
  });
  return lintWith(eslint, code, join(REPO_ROOT, filePath));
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

/** Writes a file tree to a temporary directory; zone rules only see imports that resolve. */
export function makeTree(files: Record<string, string>): { root: string; remove: () => void } {
  const root = mkdtempSync(join(tmpdir(), 'family-herd-arch-'));
  for (const [path, code] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  }
  return {
    root,
    remove: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}
