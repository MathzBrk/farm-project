import { parseArgs } from 'node:util';

import { z } from 'zod';

import type { AddPerson } from '../application/use-cases/add-person';
import type { CreateFarm } from '../application/use-cases/create-farm';
import type { EndAccess } from '../application/use-cases/end-access';
import type { Invite } from '../application/use-cases/invite';

type UseCases = {
  createFarm: CreateFarm;
  addPerson: AddPerson;
  invite: Invite;
  endAccess: EndAccess;
};

const USAGE = `Usage:
  create-farm --name <name>
  add-person  --farm <id> --name <name>
  invite      --farm <id> --person <id>
  end-access  --farm <id> --person <id>`;

const FAILURES = {
  BLANK_NAME: 'The name is blank',
  FARM_NOT_FOUND: 'There is no farm with this id',
  NOT_A_MEMBER: 'This person is not a member of this farm',
};

const name = z.string('is missing');
const id = z.uuid('must be the id printed by this script');

/** Reads the options of one command, refusing the unknown, the missing and the malformed. */
function readOptions<T extends z.ZodType>(args: string[], schema: T): z.output<T> {
  const { values } = parseArgs({
    args,
    options: { name: { type: 'string' }, farm: { type: 'string' }, person: { type: 'string' } },
  });
  const result = schema.safeParse(values);
  if (!result.success) throw new Error(`${z.prettifyError(result.error)}\n\n${USAGE}`);
  return result.data;
}

export type AppAddress = { url: string; production: boolean };

const THIS_MACHINE = ['localhost', '127.0.0.1', '[::1]'];

/** On the server, a link to localhost means that APP_URL was forgotten: it opens on no phone. */
function checkAddress({ url, production }: AppAddress): void {
  if (production && THIS_MACHINE.includes(new URL(url).hostname)) {
    throw new Error(
      `Nobody was invited: the link would start with ${url}, which opens on no phone. Set APP_URL to the address of the app`,
    );
  }
}

/** Returns what to print. Throws, having saved nothing, when the command cannot be done. */
export async function runCommand(
  [command, ...args]: string[],
  { createFarm, addPerson, invite, endAccess }: UseCases,
  app: AppAddress,
): Promise<string> {
  switch (command) {
    case 'create-farm': {
      const options = readOptions(args, z.strictObject({ name }));
      const result = await createFarm.execute(options);
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return `Farm: ${result.farmId}`;
    }
    case 'add-person': {
      const options = readOptions(args, z.strictObject({ farm: id, name }));
      const result = await addPerson.execute({ farmId: options.farm, name: options.name });
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return `Person: ${result.userId}`;
    }
    case 'invite': {
      const { farm, person } = readOptions(args, z.strictObject({ farm: id, person: id }));
      checkAddress(app);
      const result = await invite.execute({ farmId: farm, userId: person });
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return `Link: ${result.link}\nCode: ${result.code}\nEach works once, for 7 days. They are not shown again.`;
    }
    case 'end-access': {
      const { farm, person } = readOptions(args, z.strictObject({ farm: id, person: id }));
      const result = await endAccess.execute({ farmId: farm, userId: person });
      if (!result.ok) throw new Error(FAILURES[result.error]);
      return 'Access ended. Their records stay.';
    }
    default:
      throw new Error(USAGE);
  }
}
