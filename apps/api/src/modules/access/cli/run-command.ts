import { parseArgs } from 'node:util';

import { z } from 'zod';

import type { AddPerson } from '../application/use-cases/add-person';
import type { CreateFarm } from '../application/use-cases/create-farm';
import type { EndAccess } from '../application/use-cases/end-access';
import type { Invite } from '../application/use-cases/invite';
import type { SetUpFarm } from '../application/use-cases/set-up-farm';

type UseCases = {
  setUpFarm: SetUpFarm;
  createFarm: CreateFarm;
  addPerson: AddPerson;
  invite: Invite;
  endAccess: EndAccess;
};

const USAGE = `Usage:
  setup-farm  --name <name> --person <name> [--person <name> ...]
  create-farm --name <name>
  add-person  --farm <id> --name <name>
  invite      --farm <id> --person <id>
  end-access  --farm <id> --person <id>`;

const FAILURES = {
  BLANK_NAME: 'The name is blank',
  FARM_EXISTS: 'There is already a farm with this name, so nothing was created',
  FARM_NOT_FOUND: 'There is no farm with this id',
  NOT_A_MEMBER: 'This person is not a member of this farm',
};

const name = z.string('is missing');
const id = z.uuid('must be the id printed by this script');

const INVITATION_TERMS = 'Each works once, for 7 days. They are not shown again.';

/** Reads the options of one command, refusing the unknown, the missing and the malformed. */
function readOptions<T extends z.ZodType>(
  args: string[],
  schema: T,
  { manyPeople = false } = {},
): z.output<T> {
  const { values } = parseArgs({
    args,
    options: {
      name: { type: 'string' },
      farm: { type: 'string' },
      person: { type: 'string', multiple: manyPeople },
    },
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

async function runSetUpFarm(
  args: string[],
  setUpFarm: SetUpFarm,
  app: AppAddress,
): Promise<string> {
  const schema = z.strictObject({ name, person: z.array(z.string(), 'is missing') });
  const options = readOptions(args, schema, { manyPeople: true });
  checkAddress(app);
  const result = await setUpFarm.execute({ name: options.name, people: options.person });
  if (!result.ok) throw new Error(FAILURES[result.error]);
  const people = result.people.map(
    ({ name, userId, link, code }) => `${name}\nPerson: ${userId}\nLink: ${link}\nCode: ${code}`,
  );
  return [`Farm: ${result.farmId}`, ...people, INVITATION_TERMS].join('\n\n');
}

/** Returns what to print. Throws, having saved nothing, when the command cannot be done. */
export async function runCommand(
  [command, ...args]: string[],
  { setUpFarm, createFarm, addPerson, invite, endAccess }: UseCases,
  app: AppAddress,
): Promise<string> {
  switch (command) {
    case 'setup-farm':
      return runSetUpFarm(args, setUpFarm, app);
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
      return `Link: ${result.link}\nCode: ${result.code}\n${INVITATION_TERMS}`;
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
