// Automates docs/BOOTSTRAP.md: `pnpm template:init <name> [--clean]`.
// Renames the @template scope and the Compose project; --clean also removes the Note example.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const TEXT_EXTENSIONS = new Set(['.json', '.ts', '.tsx', '.js', '.md', '.yml', '.yaml']);
const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.turbo', 'generated']);
// This script and its tests mention @template/ on purpose; renaming them would break them.
const SKIPPED_FILES = new Set(['template-init.ts', 'template-init.test.ts']);

function textFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : textFiles(path);
    if (SKIPPED_FILES.has(entry.name)) return [];
    return TEXT_EXTENSIONS.has(extname(entry.name)) ? [path] : [];
  });
}

function edit(root: string, path: string, change: (content: string) => string): void {
  const file = join(root, path);
  if (existsSync(file)) writeFileSync(file, change(readFileSync(file, 'utf8')));
}

function write(root: string, path: string, content: string): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

export function renameProject(root: string, name: string): void {
  if (!NAME.test(name)) {
    throw new Error(`Invalid project name "${name}": use lowercase letters, digits and dashes`);
  }
  for (const file of textFiles(root)) {
    const content = readFileSync(file, 'utf8');
    if (content.includes('@template/'))
      writeFileSync(file, content.replaceAll('@template/', `@${name}/`));
  }
  edit(root, 'docker-compose.yml', (content) => content.replace(/^name: .*$/m, `name: ${name}`));
}

export function removeNoteExample(root: string): void {
  for (const path of [
    'apps/api/src/modules/note',
    'apps/api/test/note.integration.test.ts',
    'apps/api/test/prisma.integration.test.ts',
    'apps/api/prisma/migrations',
    'apps/web/src/features/notes',
    'packages/contracts/src/notes.ts',
    'packages/contracts/src/notes.test.ts',
  ]) {
    rmSync(join(root, path), { recursive: true, force: true });
  }

  write(
    root,
    'apps/api/src/routes.ts',
    `import { Router } from 'express';

import type { PrismaClient } from './generated/prisma/client';

/** Mounts every module under /api. Add one \`router.use\` line per module. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used by the first module router
export function createApiRouter(deps: { prisma: PrismaClient }) {
  const router = Router();
  // router.use('/things', createThingRouter(deps));
  return router;
}
`,
  );
  edit(root, 'apps/api/prisma/schema.prisma', (content) =>
    content.replace(/\n*model Note \{[\s\S]*?\n\}\n?/, '\n'),
  );
  write(
    root,
    'apps/api/prisma/seed.ts',
    `import { createPrisma } from '../src/db';
import { loadEnv } from '../src/env';
import { createLogger } from '../src/logger';

const env = loadEnv();
const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
const prisma = createPrisma(env, logger);

try {
  // Upsert your sample data here (fixed ids keep the seed idempotent).
  logger.info('seed complete');
} finally {
  await prisma.$disconnect();
}
`,
  );

  write(
    root,
    'apps/web/src/App.tsx',
    `export function App() {
  return (
    <main>
      <h1>My project</h1>
    </main>
  );
}
`,
  );
  write(
    root,
    'apps/web/src/App.test.tsx',
    `import { render, screen } from '@testing-library/react';

import { App } from './App';

describe('App', () => {
  it('renders the page heading', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'My project' })).toBeInTheDocument();
  });
});
`,
  );

  edit(root, 'packages/contracts/package.json', (content) =>
    content.replace(/,?\n\s*"\.\/notes": "\.\/src\/notes\.ts"/, ''),
  );

  edit(root, 'scripts/smoke.ts', (content) =>
    content.replace(/^[ \t]*\/\/ example:note:start[\s\S]*?\/\/ example:note:end\n/gm, ''),
  );
}

export function run(argv: string[], root: string, print: (line: string) => void): void {
  const clean = argv.includes('--clean');
  const name = argv.find((arg) => !arg.startsWith('--'));
  if (!name) throw new Error('Usage: pnpm template:init <name> [--clean]');

  renameProject(root, name);
  print(`Renamed @template → @${name} and the Compose project → ${name}`);
  if (clean) {
    removeNoteExample(root);
    print(
      'Removed the Note example (API module, contracts, migrations, seed data, web feature, smoke steps)',
    );
  }

  print('\nNext steps:');
  print('  pnpm install        # refresh the lockfile with the new package names');
  print('  pnpm format         # re-align Markdown tables touched by the rename');
  if (clean) {
    print('  # reset the databases (their migration history was removed):');
    print('  docker compose exec postgres dropdb -U postgres --if-exists app');
    print('  docker compose exec postgres createdb -U postgres app');
    print('  docker compose exec postgres dropdb -U postgres --if-exists app_test');
    print('  docker compose exec postgres createdb -U postgres app_test');
  }
  print('  pnpm check');
}

if (import.meta.main) {
  try {
    run(process.argv.slice(2), join(import.meta.dirname, '..'), (line) => {
      process.stdout.write(`${line}\n`);
    });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
