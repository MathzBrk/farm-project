import { randomUUID } from 'node:crypto';

import {
  farmCoverUploadedResponseSchema,
  MAX_PHOTO_BYTES,
  photoUploadResponseSchema,
} from '@family-herd/contracts/herd';
import express, { json } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { ConfirmFarmCoverUpload } from '../src/modules/herd/application/use-cases/confirm-farm-cover-upload';
import { RequestFarmCoverUpload } from '../src/modules/herd/application/use-cases/request-farm-cover-upload';
import { createFarmCoverRouter } from '../src/modules/herd/http/farm-cover.router';
import { Database } from '../src/platform/database';
import { createErrorHandler } from '../src/platform/errors';
import { setSession } from '../src/platform/session';
import { truncateAll } from './helpers/db';
import { rowOf, setFarmCover } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, type Member } from './helpers/records';
import { signedIn } from './helpers/sign-in';
import { createTestServer } from './helpers/test-server';

const ROUTE = '/api/herd/photos/farm-cover';
const JPEG = { contentType: 'image/jpeg' };

describe('farm cover routes (integration, fake storage)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const photoId = randomUUID();
  let member: Member;
  let neighbor: Member;
  let storage: FakePhotoStorage;
  let app: express.Express;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
    storage = new FakePhotoStorage();
    app = express();
    app.use(json(), (_req, res, next) => {
      setSession(res, member);
      next();
    });
    app.use(
      '/api',
      createFarmCoverRouter({
        requestFarmCoverUpload: new RequestFarmCoverUpload(database, storage),
        confirmFarmCoverUpload: new ConfirmFarmCoverUpload(database, storage),
      }),
    );
    app.use(createErrorHandler({ exposeDetails: true }));
  });
  afterAll(() => database.close());

  describe('POST /api/herd/photos/farm-cover/:photoId/upload', () => {
    it('answers an address of the farm of the session, whatever the request says', async () => {
      const response = await request(app)
        .post(`${ROUTE}/${photoId}/upload`)
        .query({ farmId: neighbor.farmId })
        .send({ ...JPEG, farmId: neighbor.farmId });

      expect(response.status).toBe(200);
      expect(photoUploadResponseSchema.parse(response.body)).toEqual({
        url: `https://storage.test/put/${member.farmId}/farm/${photoId}?type=image/jpeg`,
      });
    });

    it('answers 409 to the current cover', async () => {
      await setFarmCover(database, member, photoId);

      const response = await request(app).post(`${ROUTE}/${photoId}/upload`).send(JPEG);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'CONFLICT' });
    });

    it.each([
      ['an id that is not a UUID', 'photo', JPEG],
      ['a type that is not accepted', randomUUID(), { contentType: 'image/heic' }],
    ])('answers 400 to %s', async (_name, id, body) => {
      const response = await request(app).post(`${ROUTE}/${id}/upload`).send(body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });
  });

  describe('POST /api/herd/photos/farm-cover/:photoId/uploaded', () => {
    it('changes the cover of the farm of the session, whatever the request says', async () => {
      const key = `${member.farmId}/farm/${photoId}`;
      storage.files.set(key, { size: 1_000, contentType: 'image/jpeg' });

      const response = await request(app)
        .post(`${ROUTE}/${photoId}/uploaded`)
        .query({ farmId: neighbor.farmId })
        .send({ farmId: neighbor.farmId });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ farmCoverId: photoId });
      expect(farmCoverUploadedResponseSchema.parse(response.body)).toEqual(response.body);
      expect(await rowOf(database, 'farms', member.farmId)).toMatchObject({ cover_photo_key: key });
      expect(await rowOf(database, 'farms', neighbor.farmId)).toMatchObject({
        cover_photo_key: null,
      });
    });

    it.each([
      [409, 'CONFLICT', undefined],
      [413, 'PAYLOAD_TOO_LARGE', { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' }],
      [415, 'UNSUPPORTED_MEDIA_TYPE', { size: 1_000, contentType: 'application/pdf' }],
    ])('answers %i (%s) when the file is %o', async (status, code, file) => {
      if (file) storage.files.set(`${member.farmId}/farm/${photoId}`, file);

      const response = await request(app).post(`${ROUTE}/${photoId}/uploaded`).send({});

      expect(response.status).toBe(status);
      expect(response.body).toMatchObject({ code });
    });

    it('answers 400 to an id that is not a UUID', async () => {
      const response = await request(app).post(`${ROUTE}/photo/uploaded`).send({});

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });
  });
});

describe('farm cover routes in the whole app (integration)', () => {
  const ON = {
    R2_ENDPOINT: 'http://127.0.0.1:1', // nothing listens there; signing does not need it
    R2_BUCKET: 'photos',
    R2_ACCESS_KEY_ID: 'an-access-key',
    R2_SECRET_ACCESS_KEY: 'a-secret-key',
  };
  const OFF = { R2_ENDPOINT: '', R2_BUCKET: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '' };

  describe.each([
    ['with a storage', ON],
    ['without a storage', OFF],
  ])('%s', (_name, settings) => {
    let server: ReturnType<typeof createTestServer>;

    beforeAll(() => {
      server = createTestServer(settings);
    });
    afterAll(() => server.stop());

    it.each(['upload', 'uploaded'])('answers 401 without a session (%s)', async (step) => {
      const response = await request(server.app)
        .post(`${ROUTE}/${randomUUID()}/${step}`)
        .send(JPEG);

      expect(response.status).toBe(401);
    });
  });

  it('mounts the routes when there is a storage', async () => {
    const server = createTestServer(ON);
    const member = await insertMember(server.database);
    const phone = await signedIn(server, member);
    const photoId = randomUUID();

    const response = await request(server.app)
      .post(`${ROUTE}/${photoId}/upload`)
      .set('Authorization', phone)
      .send(JPEG);

    await server.stop();
    expect(response.body).toMatchObject({
      url: expect.stringContaining(`/photos/${member.farmId}/farm/${photoId}?`) as string,
    });
  });

  it.each(['upload', 'uploaded'])(
    'fails as the other photo routes without a storage (%s)',
    async (step) => {
      const server = createTestServer(OFF);
      const phone = await signedIn(server, await insertMember(server.database));

      const response = await request(server.app)
        .post(`${ROUTE}/${randomUUID()}/${step}`)
        .set('Authorization', phone)
        .send(JPEG);

      await server.stop();
      expect(response.status).toBe(500);
      expect(JSON.stringify(server.lines)).toContain('Photos are off: set R2_ENDPOINT');
    },
  );
});
