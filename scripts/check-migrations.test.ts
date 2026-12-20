import { describe, expect, it } from 'vitest';

import { findViolations, parseNameStatus } from './check-migrations.ts';

const DIR = 'apps/api/migrations';
const OLD = `${DIR}/20260101000000000_create-farms.sql`;
const NEWEST = `${DIR}/20260201000000000_create-animals.sql`;
const mainFiles = [`${DIR}/.gitkeep`, OLD, NEWEST];
const UP = '-- Up Migration\nCREATE TABLE x (id int);\n';

describe('findViolations', () => {
  it('accepts a new migration that sorts after the newest one on main', () => {
    const added = `${DIR}/20260301000000000_add-breed.sql`;

    expect(
      findViolations({
        mainFiles,
        changes: [{ status: 'A', path: added }],
        contents: { [added]: UP },
      }),
    ).toEqual([]);
  });

  it('rejects a modified migration that is already on main', () => {
    expect(
      findViolations({ mainFiles, changes: [{ status: 'M', path: OLD }], contents: { [OLD]: UP } }),
    ).toEqual([{ file: OLD, reason: 'modified after reaching main' }]);
  });

  it('rejects a deleted migration that is already on main', () => {
    expect(
      findViolations({ mainFiles, changes: [{ status: 'D', path: OLD }], contents: {} }),
    ).toEqual([{ file: OLD, reason: 'deleted after reaching main' }]);
  });

  it('rejects a renamed migration that is already on main', () => {
    const renamed = `${DIR}/20260301000000000_create-farms.sql`;

    expect(
      findViolations({
        mainFiles,
        changes: [{ status: 'R', path: renamed, oldPath: OLD }],
        contents: { [renamed]: UP },
      }),
    ).toEqual([{ file: OLD, reason: `renamed to ${renamed} after reaching main` }]);
  });

  it('rejects a new migration that sorts before the newest one on main', () => {
    const early = `${DIR}/20260115000000000_add-breed.sql`;

    expect(
      findViolations({
        mainFiles,
        changes: [{ status: 'A', path: early }],
        contents: { [early]: UP },
      }),
    ).toEqual([
      {
        file: early,
        reason: `sorts before ${NEWEST}, the newest migration on main; create it again with db:migrate:create`,
      },
    ]);
  });

  it('rejects a migration with a Down section', () => {
    const added = `${DIR}/20260301000000000_add-breed.sql`;

    expect(
      findViolations({
        mainFiles,
        changes: [{ status: 'A', path: added }],
        contents: { [added]: `${UP}\n-- Down Migration\nDROP TABLE x;\n` },
      }),
    ).toEqual([{ file: added, reason: 'has a Down section; migrations are forward-only' }]);
  });

  it.each(['--- Down Migration', '  -- Down Migration', '-- down   migration'])(
    'rejects the Down marker spelled as %j, like node-pg-migrate reads it',
    (marker) => {
      const added = `${DIR}/20260301000000000_add-breed.sql`;

      expect(
        findViolations({
          mainFiles,
          changes: [{ status: 'A', path: added }],
          contents: { [added]: `${UP}\n${marker}\nDROP TABLE x;\n` },
        }),
      ).toEqual([{ file: added, reason: 'has a Down section; migrations are forward-only' }]);
    },
  );

  it('rejects a migration that is not SQL, and an edit to a merged one', () => {
    const merged = `${DIR}/20260101000000000_seed.js`;
    const added = `${DIR}/20260301000000000_add-breed.ts`;

    expect(
      findViolations({
        mainFiles: [...mainFiles, merged],
        changes: [
          { status: 'M', path: merged },
          { status: 'A', path: added },
        ],
        contents: { [added]: 'export const up = () => {};\n' },
      }),
    ).toEqual([
      { file: merged, reason: 'modified after reaching main' },
      { file: added, reason: 'is not a .sql file; migrations are SQL only' },
    ]);
  });

  it('ignores dotfiles such as .gitkeep', () => {
    expect(
      findViolations({
        mainFiles,
        changes: [{ status: 'D', path: `${DIR}/.gitkeep` }],
        contents: {},
      }),
    ).toEqual([]);
  });
});

describe('parseNameStatus', () => {
  it('parses added, modified, deleted and renamed entries', () => {
    expect(
      parseNameStatus(`A\t${NEWEST}\nM\t${OLD}\nD\t${OLD}\nR097\t${OLD}\t${NEWEST}\n`),
    ).toEqual([
      { status: 'A', path: NEWEST },
      { status: 'M', path: OLD },
      { status: 'D', path: OLD },
      { status: 'R', path: NEWEST, oldPath: OLD },
    ]);
  });
});
