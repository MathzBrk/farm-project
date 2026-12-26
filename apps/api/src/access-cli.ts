// The developer's script to let the family in: `pnpm --filter @family-herd/api access <command>`.
// It is built with the API, so it also runs on the server: `node dist/access-cli.js <command>`.
import { parseArgs } from 'node:util';

import { z } from 'zod';

import { createAccessCommands } from './modules/access/access.module';
import { Database } from './platform/database';
import { loadEnv } from './platform/env';
import { createLogger } from './platform/logger';

const USAGE = `Usage:
  create-farm --name <name>
  add-person  --farm <id> --name <name>`;

const FAILURES = {
  BLANK_NAME: 'The name is blank',
  FARM_NOT_FOUND: 'There is no farm with this id',
};

const name = z.string('is missing');
const id = z.uuid('must be the id printed by this script');

/** Reads the options of one command, refusing the unknown, the missing and the malformed. */
function readOptions<T extends z.ZodType>(args: string[], schema: T): z.output<T> {
  const { values } = parseArgs({
    args,
    options: { name: { type: 'string' }, farm: { type: 'string' } },
  });
  const result = schema.safeParse(values);
  if (!result.success) throw new Error(`${z.prettifyError(result.error)}\n\n${USAGE}`);
  return result.data;
}

type Commands = ReturnType<typeof createAccessCommands>;

/** Returns what to print. Throws, having saved nothing, when the command cannot be done. */
async function run([command, ...args]: string[], commands: Commands): Promise<string> {
  switch (command) {
    case 'create-farm': {
      const options = readOptions(args, z.strictObject({ name }));
      const result = await commands.createFarm.execute(options);
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return `Farm: ${result.farmId}`;
    }
    case 'add-person': {
      const options = readOptions(args, z.strictObject({ farm: id, name }));
      const result = await commands.addPerson.execute({ farmId: options.farm, name: options.name });
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return `Person: ${result.userId}`;
    }
    default:
      throw new Error(USAGE);
  }
}

async function main(): Promise<void> {
  const env = loadEnv();
  // Logs go to stderr, so stdout has only the answer.
  const logger = createLogger({
    level: env.LOG_LEVEL,
    pretty: false,
    destination: process.stderr,
  });
  const database = new Database(env.DATABASE_URL, logger);
  try {
    const answer = await run(process.argv.slice(2), createAccessCommands({ database }));
    process.stdout.write(`${answer}\n`);
  } finally {
    await database.close();
  }
}

try {
  await main();
} catch (error) {
  // A refused connection is an AggregateError with an empty message.
  const reason = error instanceof Error && error.message !== '' ? error.message : String(error);
  process.stderr.write(`${reason}\n`);
  process.exitCode = 1;
}
