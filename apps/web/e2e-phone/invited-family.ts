import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { type APIRequestContext, expect } from '@playwright/test';

const API_DIR = join(import.meta.dirname, '..', '..', 'api');

/** Runs the script that prepares a farm, and returns what it prints. */
const access = (...args: readonly string[]): string =>
  execFileSync(process.execPath, ['dist/access-cli.js', ...args], {
    cwd: API_DIR,
    encoding: 'utf8',
  });

function lineOf(printed: string, label: string): string {
  const value = new RegExp(`^${label}: (.+)$`, 'm').exec(printed)?.[1];
  if (!value) throw new Error(`The script did not print ${label}`);
  return value;
}

interface Invited {
  readonly code: string;
  readonly endAccess: () => void;
}

/**
 * A new farm with one cow, Boneca, and the codes of Rosana and Junior. No other test sees it.
 * The cow was recorded by a third person, straight in the API.
 */
export async function invitedFamily(
  request: APIRequestContext,
): Promise<{ readonly rosana: Invited; readonly junior: Invited }> {
  const farm = lineOf(access('create-farm', '--name', 'Fazenda Boa Vista'), 'Farm');
  const invited = (name: string): Invited => {
    const person = lineOf(access('add-person', '--farm', farm, '--name', name), 'Person');
    const ids = ['--farm', farm, '--person', person];
    return {
      code: lineOf(access('invite', ...ids), 'Code'),
      endAccess: () => {
        access('end-access', ...ids);
      },
    };
  };

  const { code } = invited('Matheus');
  const signIn = await request.post('/api/access/sign-in', { data: { code } });
  const { token } = (await signIn.json()) as { token: string };
  const push = await request.post('/api/sync/push', {
    headers: { authorization: `Bearer ${token}` },
    data: { operations: [bonecaArrives()] },
  });
  expect(await push.json()).toMatchObject({ results: [{ status: 'applied' }] });

  return { rosana: invited('Rosana'), junior: invited('Junior') };
}

const bonecaArrives = () => ({
  id: randomUUID(),
  type: 'registerAnimal',
  registeredAt: new Date().toISOString(),
  data: {
    animalId: randomUUID(),
    name: 'Boneca',
    earTag: '031',
    sex: 'F',
    breed: null,
    bornOn: null,
    motherId: null,
    calvingId: null,
    fatherName: null,
  },
});
