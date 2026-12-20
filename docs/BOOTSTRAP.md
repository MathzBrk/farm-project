# Bootstrapping a new project

Follow these steps after creating a repository from this template (**Use this template** on GitHub). Budget about 10 minutes. Run `pnpm check` at the end of each part to confirm everything is still green.

> **Shortcut:** `pnpm template:init <name> --clean` performs parts 2 and 4 (rename and remove the `Note` example) and prints the remaining commands. The steps below document what it does and work without it.

## 1. First run

```bash
nvm use              # Node 26, from .nvmrc
pnpm install
pnpm env:init        # creates apps/api/.env and apps/web/.env from the examples
pnpm db:up
pnpm db:migrate
pnpm check           # everything should pass before you change anything
```

## 2. Rename the project

The template uses the placeholder scope `@template` and the Docker Compose project name `template`. Pick your own, for example `acme`.

1. Replace the package scope everywhere. List the files first:

   ```bash
   git grep -l "@family-herd/" -- ':!scripts/template-init*'
   ```

   It appears in every `package.json` (names and `workspace:*` dependencies), in `apps/*/eslint.config.ts`, in `apps/*/tsconfig*.json`, in `eslint.config.js`, in `tsconfig.json` and in the README. With GNU sed:

   ```bash
   git grep -l "@family-herd/" -- ':!scripts/template-init*' | xargs sed -i 's#@family-herd/#@acme/#g'
   ```

   On macOS use `sed -i ''`. `scripts/template-init*` is excluded because it refers to `@family-herd/` on purpose.

2. Rename the Compose project in `docker-compose.yml` (`name: template` → `name: acme`) so its container and volume do not clash with other projects created from the template.

3. Refresh the lockfile, re-align any Markdown tables the rename touched, and verify:

   ```bash
   pnpm install
   pnpm format
   pnpm check
   ```

4. Replace the title and the first paragraph of `README.md` with your project's description.

## 3. Environment

- Edit `apps/api/.env` and `apps/web/.env` for your machine. Real `.env` files are git-ignored.
- When you add a variable, add it to the matching `.env.example` with a comment, to the Zod schema (`apps/api/src/env.ts` or `apps/web/src/lib/env.schema.ts`) and, if a Turborepo task reads it from the shell, to `turbo.json` (`env` or `passThroughEnv`).
- If port 5433 is taken, set `POSTGRES_PORT` and update `DATABASE_URL` in `apps/api/.env` and `apps/api/.env.test`.

## 4. Remove the `Note` example

`Note` exists only to show every layer working together. Remove it once you have looked around. The quickest path is to replace it with your first module, but the steps below leave an empty, compiling app.

### API

1. Delete the module and its tests:

   ```bash
   rm -r apps/api/src/modules/note
   rm apps/api/test/note.integration.test.ts apps/api/test/prisma.integration.test.ts
   ```

2. Replace `apps/api/src/routes.ts` with an empty router. Mount your first module there when it exists:

   ```ts
   import { Router } from 'express';

   import type { PrismaClient } from './generated/prisma/client';

   /** Mounts every module under /api. Add one `router.use` line per module. */
   // eslint-disable-next-line @typescript-eslint/no-unused-vars -- used by the first module router
   export function createApiRouter(deps: { prisma: PrismaClient }) {
     const router = Router();
     // router.use('/things', createThingRouter(deps));
     return router;
   }
   ```

3. Remove the model from `apps/api/prisma/schema.prisma` (keep the `generator` and `datasource` blocks).

4. Reset the migrations. In a new project there is no history worth keeping, so start clean. Your first model will get a fresh `init` migration.

   ```bash
   rm -r apps/api/prisma/migrations
   docker compose exec postgres dropdb -U postgres --if-exists app
   docker compose exec postgres createdb -U postgres app
   docker compose exec postgres dropdb -U postgres --if-exists app_test
   docker compose exec postgres createdb -U postgres app_test
   ```

   When you add your first model, run `pnpm db:migrate --name init`.

5. Empty the seed in `apps/api/prisma/seed.ts`. Keep the file structure and delete the `NOTES` array and the loop:

   ```ts
   import { createPrisma } from '../src/db';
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
   ```

### Web

1. Delete the feature:

   ```bash
   rm -r apps/web/src/features/notes
   ```

2. Replace `apps/web/src/App.tsx`:

   ```tsx
   export function App() {
     return (
       <main>
         <h1>My project</h1>
       </main>
     );
   }
   ```

3. Replace `apps/web/src/App.test.tsx`:

   ```tsx
   import { render, screen } from '@testing-library/react';

   import { App } from './App';

   describe('App', () => {
     it('renders the page heading', () => {
       render(<App />);

       expect(screen.getByRole('heading', { name: 'My project' })).toBeInTheDocument();
     });
   });
   ```

### Contracts

Delete the module's contract and drop its entry from `exports` in `packages/contracts/package.json` (keep `./errors`):

```bash
rm packages/contracts/src/notes.ts packages/contracts/src/notes.test.ts
```

### Smoke test

`scripts/smoke.ts` exercises `POST`, `GET` and `DELETE /api/notes`. Delete those three steps (from `let noteId` through `DELETE /api/notes/:id cleans up`), plus the `callApi()` helper and the `UUID_V7` constant that only they use. Add equivalent steps for your first module when it exists. The remaining steps still prove that the built API, the web proxy and the database work together.

### Docs

Remove the `Note` mentions from `README.md` (introduction and structure).

### Verify

```bash
pnpm check
pnpm smoke
```

## 5. Optional clean-ups

- Start a fresh git history if you do not want the template's commits: `rm -rf .git && git init -b main`, then `pnpm install` to reinstall the git hooks.
- Adjust the commit scopes in `commitlint.config.ts` to your project's areas.
- Review the pins listed under **Version pins** in the README before upgrading dependencies.
