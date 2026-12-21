// Layout and package-dependency checks that ESLint cannot express (ARCH-04, ARCH-01, ARCH-05).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { makeTree } from '../packages/eslint-config/test/helpers.ts';

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const readManifest = (path: string): Manifest | undefined =>
  existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Manifest) : undefined;

const dependsOn = (manifest: Manifest | undefined, name: string) =>
  Boolean(manifest?.dependencies?.[name] ?? manifest?.devDependencies?.[name]);

function moduleViolations(root: string): string[] {
  const modules = join(root, 'apps', 'api', 'src', 'modules');
  if (!existsSync(modules)) return [];
  return readdirSync(modules, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && !existsSync(join(modules, entry.name, `${entry.name}.module.ts`)),
    )
    .map(({ name }) => `[ARCH-04] apps/api/src/modules/${name} has no ${name}.module.ts`);
}

function packageViolations(root: string): string[] {
  const domain = readManifest(join(root, 'packages', 'domain', 'package.json'));
  const web = readManifest(join(root, 'apps', 'web', 'package.json'));
  const api = readManifest(join(root, 'apps', 'api', 'package.json'));
  return [
    ...(Object.keys(domain?.dependencies ?? {}).length > 0
      ? ['[ARCH-01] packages/domain must have no dependencies']
      : []),
    ...(dependsOn(web, '@family-herd/api')
      ? ['[ARCH-05] apps/web depends on @family-herd/api']
      : []),
    ...(dependsOn(api, '@family-herd/web')
      ? ['[ARCH-05] apps/api depends on @family-herd/web']
      : []),
  ];
}

const violations = (root: string) => [...moduleViolations(root), ...packageViolations(root)];

describe('repository layout', () => {
  it('passes on this repository', () => {
    expect(violations(join(import.meta.dirname, '..'))).toEqual([]);
  });

  it('flags a module without its module file', () => {
    const { root, remove } = makeTree({
      'apps/api/src/modules/herd/application/use-cases/x.ts': 'export {};\n',
      'apps/api/src/modules/farm/farm.module.ts': 'export {};\n',
    });
    try {
      expect(violations(root)).toEqual([
        '[ARCH-04] apps/api/src/modules/herd has no herd.module.ts',
      ]);
    } finally {
      remove();
    }
  });

  it('flags a domain package with dependencies and apps that depend on each other', () => {
    const { root, remove } = makeTree({
      'packages/domain/package.json': JSON.stringify({ dependencies: { zod: '4' } }),
      'apps/web/package.json': JSON.stringify({
        dependencies: { '@family-herd/api': 'workspace:*' },
      }),
      'apps/api/package.json': JSON.stringify({
        devDependencies: { '@family-herd/web': 'workspace:*' },
      }),
    });
    try {
      expect(violations(root)).toEqual([
        '[ARCH-01] packages/domain must have no dependencies',
        '[ARCH-05] apps/web depends on @family-herd/api',
        '[ARCH-05] apps/api depends on @family-herd/web',
      ]);
    } finally {
      remove();
    }
  });
});
