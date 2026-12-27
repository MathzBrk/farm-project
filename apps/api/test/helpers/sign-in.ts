import request from 'supertest';

import { Invite } from '../../src/modules/access/application/use-cases/invite';
import type { Member } from './records';
import type { createTestServer } from './test-server';

/** The `Authorization` header of a phone that has just entered with its code. */
export async function signedIn(
  { app, database }: ReturnType<typeof createTestServer>,
  member: Member,
): Promise<string> {
  const invited = await new Invite(database, 'https://app.test').execute(member);
  if (!invited.ok) throw new Error(invited.error);
  const response = await request(app)
    .post('/api/access/sign-in')
    .send({ code: invited.code })
    .expect(200);
  const { token } = response.body as { token: string };
  return `Bearer ${token}`;
}
