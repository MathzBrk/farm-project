import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt, makeTree } from './helpers.ts';

const EXPORT = 'export const x = 1;\n';
const { root, remove } = makeTree({
  'apps/api/src/modules/a/a.module.ts': EXPORT,
  'apps/api/src/modules/a/application/use-cases/x.ts': EXPORT,
  'apps/api/src/modules/a/application/ports/storage.ts': EXPORT,
  'apps/api/src/modules/a/infrastructure/storage.ts': EXPORT,
  'apps/api/src/modules/a/http/router.ts': EXPORT,
  'apps/api/src/platform/database.ts': EXPORT,
});
const api = join(root, 'apps', 'api');

afterAll(remove);

const lintApi = (code: string, file: string) =>
  lintAt(code, file, [...node, ...apiConfig({ root: api })], api);

const USE_CASE = 'src/modules/a/application/use-cases/x.ts';
const ROUTER = 'src/modules/a/http/router.ts';
const ADAPTER = 'src/modules/a/infrastructure/storage.ts';
const PATHS = 'family-herd/no-restricted-paths';
const IMPORTS = 'family-herd/no-restricted-imports';

describe('ARCH-03 layering', () => {
  it.each([
    [
      USE_CASE,
      "export { x } from '../../infrastructure/storage.ts';",
      'application → infrastructure',
    ],
    [USE_CASE, "export { x } from '../../http/router.ts';", 'application → http'],
    [ROUTER, "export { x } from '../infrastructure/storage.ts';", 'http → infrastructure'],
    [ROUTER, "export { x } from '../../../platform/database.ts';", 'http → database'],
  ])('rejects %s importing a forbidden layer (%s)', async (file, code) => {
    expect(archMessages(await lintApi(`${code}\n`, file), PATHS, 'ARCH-03')).toHaveLength(1);
  });

  it.each([
    [USE_CASE, "import pg from 'pg';"],
    [USE_CASE, "import express from 'express';"],
    [USE_CASE, "import { S3Client } from '@aws-sdk/client-s3';"],
    [ROUTER, "import pg from 'pg';"],
    [ADAPTER, "import pg from 'pg';"],
    ['src/app.ts', "import pg from 'pg';"],
  ])('rejects %s importing a driver: %s', async (file, statement) => {
    const messages = await lintApi(`${statement}\nexport const y = 1;\n`, file);

    expect(archMessages(messages, IMPORTS, 'ARCH-03')).toHaveLength(1);
  });

  it.each([
    [ADAPTER, "import { S3Client } from '@aws-sdk/client-s3';"],
    ['src/platform/database.ts', "import pg from 'pg';"],
    [USE_CASE, "export { x } from '../ports/storage.ts';"],
    [USE_CASE, "export { x } from '../../../../platform/database.ts';"],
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
      'class BaseStorage {}\nexport class PhotoStorage extends BaseStorage {}\n',
      ADAPTER,
    );
    const error = await lintApi(
      'export class HttpError extends Error {}\n',
      'src/platform/errors.ts',
    );

    expect(archMessages(base, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
    expect(error.filter((m) => m.ruleId === 'no-restricted-syntax')).toEqual([]);
  });

  it.each([
    [
      'src/modules/a/application/ports/repository.ts',
      'export interface Repository<T> { find(id: string): Promise<T> }',
    ],
    [
      'src/modules/a/application/ports/animal-repository.ts',
      'export interface AnimalRepository { find(id: string): Promise<string> }',
    ],
    [ADAPTER, 'export class PgAnimalRepository {}'],
  ])('rejects a repository in %s: %s', async (file, code) => {
    const messages = await lintApi(`${code}\n`, file);

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
  });

  it('allows an interface in application/ports', async () => {
    const messages = await lintApi(
      'export interface PhotoStorage { find(id: string): Promise<string> }\n',
      'src/modules/a/application/ports/storage.ts',
    );

    expect(messages.filter((m) => m.ruleId === 'no-restricted-syntax')).toEqual([]);
    expect(messages.filter((m) => m.ruleId?.includes('consistent-type-definitions'))).toEqual([]);
  });
});

describe('class members', () => {
  const PRIVATE_NAMES = /^Use the private keyword instead of a # name\. See \S+/;
  const lintClass = async (body: string) =>
    (await lintApi(`export class X {\n  ${body}\n}\n`, USE_CASE)).filter(
      (m) => m.ruleId === 'no-restricted-syntax',
    );

  it.each([['readonly #now = 1;'], ['#label() { return 1; }']])('rejects %s', async (body) => {
    const messages = await lintClass(body);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toMatch(PRIVATE_NAMES);
  });

  it('allows private fields and methods', async () => {
    expect(await lintClass('private readonly now = 1;\n  private label() { return 1; }')).toEqual(
      [],
    );
  });
});
