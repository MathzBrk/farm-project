import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { removeNoteExample, renameProject, run } from './template-init.ts';

const MARKED_SMOKE = `const WEB = 'x';
// example:note:start — remove with the Note example (docs/BOOTSTRAP.md)
const UUID_V7 = /x/;
// example:note:end
try {
  await step('start', async () => {});
  // example:note:start — remove with the Note example (docs/BOOTSTRAP.md)
  await step('createNote', async () => {});
  // example:note:end
  await step('shutdown', async () => {});
} finally {}
`;

let root = '';

function write(path: string, content: string): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'template-init-'));
  write(
    'package.json',
    '{ "name": "@template/root", "scripts": { "x": "pnpm --filter @template/api x" } }\n',
  );
  write('apps/api/package.json', '{ "name": "@template/api" }\n');
  write('apps/api/eslint.config.ts', "import node from '@template/eslint-config/node';\n");
  write('docker-compose.yml', 'name: template\n\nservices: {}\n');
  write('README.md', '# Project template\n\nUses @template/api.\n');
  write('node_modules/@template/api/package.json', '{ "name": "@template/api" }\n');
  write('apps/api/src/modules/note/note.routes.ts', 'export {};\n');
  write(
    'apps/api/src/routes.ts',
    "import { createNoteRouter } from './modules/note/note.routes';\nrouter.use('/notes', x);\n",
  );
  write('apps/api/test/note.integration.test.ts', '');
  write('apps/api/test/prisma.integration.test.ts', '');
  write('apps/api/test/app.integration.test.ts', '// stays\n');
  write('apps/api/prisma/migrations/0001_init/migration.sql', 'CREATE TABLE notes();\n');
  write(
    'apps/api/prisma/schema.prisma',
    'generator client {\n  provider = "prisma-client"\n}\n\nmodel Note {\n  id String @id\n}\n',
  );
  write('apps/api/prisma/seed.ts', 'const NOTES = [];\n');
  write('apps/web/src/features/notes/NotesPage.tsx', '');
  write('packages/contracts/src/notes.ts', 'export {};\n');
  write('packages/contracts/src/notes.test.ts', '');
  write(
    'packages/contracts/package.json',
    '{\n  "exports": {\n    "./errors": "./src/errors.ts",\n    "./notes": "./src/notes.ts"\n  }\n}\n',
  );
  write('apps/web/src/App.tsx', "import { NotesPage } from './features/notes/NotesPage';\n");
  write('apps/web/src/App.test.tsx', '');
  write('scripts/smoke.ts', MARKED_SMOKE);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('renameProject', () => {
  it('replaces the package scope and compose project name, skipping node_modules', () => {
    renameProject(root, 'acme');

    assert.match(read('package.json'), /"@acme\/root"/);
    assert.match(read('package.json'), /--filter @acme\/api/);
    assert.match(read('apps/api/package.json'), /"@acme\/api"/);
    assert.match(read('apps/api/eslint.config.ts'), /'@acme\/eslint-config\/node'/);
    assert.match(read('README.md'), /@acme\/api/);
    assert.match(read('docker-compose.yml'), /^name: acme$/m);
    assert.match(read('node_modules/@template/api/package.json'), /@template\/api/);
  });

  it('leaves its own script and tests untouched so they keep working', () => {
    write('scripts/template-init.ts', "const SCOPE = '@template/';\n");
    write('scripts/template-init.test.ts', "write('package.json', '@template/root');\n");

    renameProject(root, 'acme');

    assert.match(read('scripts/template-init.ts'), /@template\//);
    assert.match(read('scripts/template-init.test.ts'), /@template\/root/);
  });

  it('rejects names that are not valid npm scopes', () => {
    for (const name of ['', 'Acme', 'my project', '@acme', '-acme']) {
      assert.throws(() => {
        renameProject(root, name);
      }, /Invalid project name/);
    }
    assert.match(read('package.json'), /@template\/root/);
  });
});

describe('removeNoteExample', () => {
  it('deletes the note module, its tests, UI and migrations', () => {
    removeNoteExample(root);

    for (const path of [
      'apps/api/src/modules/note',
      'apps/api/test/note.integration.test.ts',
      'apps/api/test/prisma.integration.test.ts',
      'apps/api/prisma/migrations',
      'apps/web/src/features/notes',
      'packages/contracts/src/notes.ts',
      'packages/contracts/src/notes.test.ts',
    ]) {
      assert.equal(existsSync(join(root, path)), false, `${path} should be removed`);
    }
    assert.equal(existsSync(join(root, 'apps/api/test/app.integration.test.ts')), true);
  });

  it('leaves a compiling skeleton: empty API router, no Note model, empty seed and page', () => {
    removeNoteExample(root);

    assert.doesNotMatch(read('apps/api/src/routes.ts'), /note/i);
    assert.match(read('apps/api/src/routes.ts'), /export function createApiRouter/);
    assert.doesNotMatch(read('apps/api/prisma/schema.prisma'), /model Note/);
    assert.match(read('apps/api/prisma/schema.prisma'), /generator client/);
    assert.doesNotMatch(read('apps/api/prisma/seed.ts'), /NOTES/);
    assert.doesNotMatch(read('apps/web/src/App.tsx'), /NotesPage/);
    assert.match(read('apps/web/src/App.test.tsx'), /renders the page heading/);
    const contracts = JSON.parse(read('packages/contracts/package.json')) as {
      exports: Record<string, string>;
    };
    assert.deepEqual(contracts.exports, { './errors': './src/errors.ts' });
  });

  it('removes the marked note sections from the smoke script', () => {
    removeNoteExample(root);

    const smoke = read('scripts/smoke.ts');
    assert.doesNotMatch(smoke, /example:note|UUID_V7|createNote/);
    assert.match(smoke, /step\('start'/);
    assert.match(smoke, /step\('shutdown'/);
  });
});

describe('run', () => {
  it('renames and, with --clean, removes the example', () => {
    const lines: string[] = [];
    run(['acme', '--clean'], root, (line) => lines.push(line));

    assert.match(read('apps/api/package.json'), /@acme\/api/);
    assert.equal(existsSync(join(root, 'apps/api/src/modules/note')), false);
    assert.ok(lines.some((line) => line.includes('pnpm install')));
  });

  it('prints usage and fails without a name', () => {
    const lines: string[] = [];

    assert.throws(() => {
      run([], root, (line) => lines.push(line));
    }, /Usage/);
  });
});
