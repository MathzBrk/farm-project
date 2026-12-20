import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt, makeTree } from './helpers.ts';

const EXPORT = 'export const x = 1;\n';
const { root, remove } = makeTree({
  'apps/api/src/modules/a/a.module.ts': EXPORT,
  'apps/api/src/modules/a/application/use-cases/x.ts': EXPORT,
  'apps/api/src/modules/a/application/ports/repo.ts': EXPORT,
  'apps/api/src/modules/a/infrastructure/repo.ts': EXPORT,
  'apps/api/src/modules/a/http/router.ts': EXPORT,
  'apps/api/src/platform/database.ts': EXPORT,
});
const api = join(root, 'apps', 'api');

afterAll(remove);

const lintApi = (code: string, file: string) =>
  lintAt(code, file, [...node, ...apiConfig({ root: api })], api);

const USE_CASE = 'src/modules/a/application/use-cases/x.ts';
const ROUTER = 'src/modules/a/http/router.ts';
const ADAPTER = 'src/modules/a/infrastructure/repo.ts';
const PATHS = 'family-herd/no-restricted-paths';
const IMPORTS = 'family-herd/no-restricted-imports';

describe('ARCH-03 layering', () => {
  it.each([
    [USE_CASE, "export { x } from '../../infrastructure/repo.ts';", 'application → infrastructure'],
    [USE_CASE, "export { x } from '../../http/router.ts';", 'application → http'],
    [ROUTER, "export { x } from '../infrastructure/repo.ts';", 'http → infrastructure'],
  ])('rejects %s importing a forbidden layer (%s)', async (file, code) => {
    expect(archMessages(await lintApi(`${code}\n`, file), PATHS, 'ARCH-03')).toHaveLength(1);
  });

  it.each([
    [USE_CASE, "import pg from 'pg';"],
    [USE_CASE, "import express from 'express';"],
    [USE_CASE, "import { S3Client } from '@aws-sdk/client-s3';"],
    [ROUTER, "import pg from 'pg';"],
    ['src/app.ts', "import pg from 'pg';"],
  ])('rejects %s importing a driver: %s', async (file, statement) => {
    const messages = await lintApi(`${statement}\nexport const y = 1;\n`, file);

    expect(archMessages(messages, IMPORTS, 'ARCH-03')).toHaveLength(1);
  });

  it.each([
    [ADAPTER, "import pg from 'pg';"],
    ['src/platform/database.ts', "import pg from 'pg';"],
    [USE_CASE, "export { x } from '../ports/repo.ts';"],
    [ROUTER, "export { x } from '../application/use-cases/x.ts';"],
  ])('allows %s: %s', async (file, statement) => {
    const messages = await lintApi(`${statement}\nexport const y = 1;\n`, file);

    expect(messages.filter((m) => m.ruleId === PATHS || m.ruleId === IMPORTS)).toEqual([]);
  });
});

describe('ARCH-07 abstractions', () => {
  it('rejects an abstract class anywhere in src', async () => {
    const messages = await lintApi('export abstract class Base {}\n', ADAPTER);

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
  });

  it('rejects an interface outside application/ports', async () => {
    const messages = await lintApi('export interface Deps { a: string }\n', 'src/app.ts');

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
  });

  it('rejects a base class and allows an Error subclass', async () => {
    const base = await lintApi(
      'class BaseRepository {}\nexport class PgAnimalRepository extends BaseRepository {}\n',
      ADAPTER,
    );
    const error = await lintApi(
      'export class HttpError extends Error {}\n',
      'src/platform/errors.ts',
    );

    expect(archMessages(base, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
    expect(error.filter((m) => m.ruleId === 'no-restricted-syntax')).toEqual([]);
  });

  it('rejects a generic repository port', async () => {
    const messages = await lintApi(
      'export interface Repository<T> { find(id: string): Promise<T> }\n',
      'src/modules/a/application/ports/repository.ts',
    );

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
  });

  it('allows an interface in application/ports', async () => {
    const messages = await lintApi(
      'export interface Repo { find(id: string): Promise<string> }\n',
      'src/modules/a/application/ports/repo.ts',
    );

    expect(messages.filter((m) => m.ruleId === 'no-restricted-syntax')).toEqual([]);
    expect(messages.filter((m) => m.ruleId?.includes('consistent-type-definitions'))).toEqual([]);
  });
});
