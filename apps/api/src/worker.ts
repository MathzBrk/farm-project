// The API on Cloudflare Workers. `main.ts` is the same app on a server or on the developer's
// computer. Only these two files know where the app runs. Why: docs/adr/0018-api-on-workers.md
import { httpServerHandler } from 'cloudflare:node';
import { env as bindings } from 'cloudflare:workers';

import { createApp } from './app';
import type { AttemptCounter } from './modules/access/access.module';
import { loadEnv, requirePhotoStorage } from './platform/env';
import { createLogger } from './platform/logger';
import { RequestDatabase } from './platform/request-database';

/** What `wrangler.jsonc` connects to the Worker, besides the variables. */
export type Bindings = {
  HYPERDRIVE: { connectionString: string };
  SIGN_IN_ATTEMPTS: AttemptCounter;
};

// Only tells the Express server and the handler apart from others: no port is opened.
const PORT = 8080;

// The real address is known only inside a request, where `fetch` reads it. Nothing uses this one.
const env = loadEnv({ ...process.env, DATABASE_URL: 'postgresql://hyperdrive' });
requirePhotoStorage(env);
const logger = createLogger({ level: env.LOG_LEVEL, pretty: false });
const database = new RequestDatabase(logger);
createApp({ env, logger, database, signInAttempts: bindings.SIGN_IN_ATTEMPTS }).listen(PORT);
const server = httpServerHandler({ port: PORT });

export default {
  fetch: (request: Request, { HYPERDRIVE }: Bindings, context: unknown): Promise<Response> =>
    database.run(HYPERDRIVE.connectionString, () => server.fetch(request, bindings, context)),
};
