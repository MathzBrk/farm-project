import { randomUUID } from 'node:crypto';

import {
  MAX_PHOTO_BYTES,
  photoUploadedResponseSchema,
  photoUploadResponseSchema,
  photoUrlsResponseSchema,
} from '@family-herd/contracts/herd';
import express, { json } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { ConfirmPhotoUpload } from '../src/modules/herd/application/use-cases/confirm-photo-upload';
import { ReadPhotoUrls } from '../src/modules/herd/application/use-cases/read-photo-urls';
import { RequestPhotoUpload } from '../src/modules/herd/application/use-cases/request-photo-upload';
import { createPhotoRouter } from '../src/modules/herd/http/photo.router';
import { Database } from '../src/platform/database';
import { createErrorHandler } from '../src/platform/errors';
import { setSession } from '../src/platform/session';
import { truncateAll } from './helpers/db';
import { insertPhoto } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';
import { signedIn } from './helpers/sign-in';
import { createTestServer } from './helpers/test-server';

const KEY = 'farm/photo';
const UPLOADED_AT = '2026-12-25T18:30:15.123Z';
const JPEG = { contentType: 'image/jpeg' };

describe('photo routes (integration, fake storage)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let member: Member;
  let animal: string;
  let storage: FakePhotoStorage;
  let app: express.Express;

  /** The router as `routes.ts` mounts it, for someone who is already signed in. */
  function appOf(signedInAs: Member) {
    const server = express();
    server.use(json(), (_req, res, next) => {
      setSession(res, signedInAs);
      next();
    });
    server.use(
      '/api',
      createPhotoRouter({
        requestPhotoUpload: new RequestPhotoUpload(database, storage),
        confirmPhotoUpload: new ConfirmPhotoUpload(database, storage),
        readPhotoUrls: new ReadPhotoUrls(database, storage),
      }),
    );
    server.use(createErrorHandler({ exposeDetails: true }));
    return server;
  }

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    animal = await insertAnimal(database, member);
    storage = new FakePhotoStorage();
    app = appOf(member);
  });
  afterAll(() => database.close());

  describe('POST /api/herd/photos/:photoId/upload', () => {
    it('answers the address, in the format of the contract', async () => {
      const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });

      const response = await request(app).post(`/api/herd/photos/${photoId}/upload`).send(JPEG);

      expect(response.status).toBe(200);
      expect(photoUploadResponseSchema.parse(response.body)).toEqual({
        url: 'https://storage.test/put/farm/photo?type=image/jpeg',
      });
    });

    it('answers 404 to a photo of another farm', async () => {
      const photoId = await insertPhoto(database, member, animal);
      const neighborApp = appOf(await insertMember(database));

      const response = await request(neighborApp)
        .post(`/api/herd/photos/${photoId}/upload`)
        .send(JPEG);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    });

    it('answers 409 to a confirmed photo', async () => {
      const photoId = await insertPhoto(database, member, animal, { uploaded_at: UPLOADED_AT });

      const response = await request(app).post(`/api/herd/photos/${photoId}/upload`).send(JPEG);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'CONFLICT' });
    });

    it.each([
      ['an id that is not a UUID', 'photo', JPEG],
      ['a type that is not accepted', randomUUID(), { contentType: 'image/heic' }],
    ])('answers 400 to %s', async (_name, photoId, body) => {
      const response = await request(app).post(`/api/herd/photos/${photoId}/upload`).send(body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });
  });

  describe('POST /api/herd/photos/:photoId/uploaded', () => {
    it('answers when it was uploaded, in the format of the contract', async () => {
      const photoId = await insertPhoto(database, member, animal, { uploaded_at: UPLOADED_AT });

      const response = await request(app).post(`/api/herd/photos/${photoId}/uploaded`);

      expect(response.status).toBe(200);
      expect(photoUploadedResponseSchema.parse(response.body)).toEqual({ uploadedAt: UPLOADED_AT });
    });

    it.each([
      [409, 'CONFLICT', undefined],
      [413, 'PAYLOAD_TOO_LARGE', { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' }],
      [415, 'UNSUPPORTED_MEDIA_TYPE', { size: 1_000, contentType: 'application/pdf' }],
    ])('answers %i (%s) when the file is %o', async (status, code, file) => {
      const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
      if (file) storage.files.set(KEY, file);

      const response = await request(app).post(`/api/herd/photos/${photoId}/uploaded`);

      expect(response.status).toBe(status);
      expect(response.body).toMatchObject({ code });
    });

    it('answers 404 to a photo that was not registered', async () => {
      const response = await request(app).post(`/api/herd/photos/${randomUUID()}/uploaded`);

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/herd/photos/urls', () => {
    it('answers the addresses, in the format of the contract', async () => {
      const row = { uploaded_at: UPLOADED_AT, storage_key: KEY };
      const photoId = await insertPhoto(database, member, animal, row);

      const response = await request(app)
        .post('/api/herd/photos/urls')
        .send({ photoIds: [photoId, randomUUID()] });

      expect(response.status).toBe(200);
      expect(photoUrlsResponseSchema.parse(response.body)).toEqual({
        photos: [{ photoId, url: 'https://storage.test/get/farm/photo' }],
      });
    });

    it.each([
      ['no photo', []],
      ['more than 200 photos', Array.from({ length: 201 }, () => randomUUID())],
    ])('answers 400 to a list with %s', async (_name, photoIds) => {
      const response = await request(app).post('/api/herd/photos/urls').send({ photoIds });

      expect(response.status).toBe(400);
    });
  });
});

describe('photo routes in the whole app (integration)', () => {
  // Nothing listens there: the storage is down.
  const DOWN = {
    R2_ENDPOINT: 'http://127.0.0.1:1',
    R2_BUCKET: 'photos',
    R2_ACCESS_KEY_ID: 'an-access-key',
    R2_SECRET_ACCESS_KEY: 'a-secret-key',
  };
  const OFF = { R2_ENDPOINT: '', R2_BUCKET: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '' };

  describe.each([
    ['the storage is down', DOWN],
    ['there is no storage', OFF],
  ])('when %s', (_name, settings) => {
    let server: ReturnType<typeof createTestServer>;
    let phone: string;
    let photoId: string;

    beforeAll(() => {
      server = createTestServer(settings);
    });
    beforeEach(async () => {
      await truncateAll(server.database);
      const member = await insertMember(server.database);
      phone = await signedIn(server, member);
      const animal = await insertAnimal(server.database, member);
      photoId = await insertPhoto(server.database, member, animal);
    });
    afterAll(() => server.stop());

    it.each(['urls', `${randomUUID()}/upload`, `${randomUUID()}/uploaded`])(
      'answers 401 without a session (%s)',
      async (path) => {
        const response = await request(server.app).post(`/api/herd/photos/${path}`);

        expect(response.status).toBe(401);
      },
    );

    it('answers 500 to a confirmation, not 404', async () => {
      const response = await request(server.app)
        .post(`/api/herd/photos/${photoId}/uploaded`)
        .set('Authorization', phone);

      expect(response.status).toBe(500);
    });

    it('still answers the pull, with the photo as not uploaded', async () => {
      const response = await request(server.app).get('/api/sync/pull').set('Authorization', phone);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ photos: [{ id: photoId, uploadedAt: null }] });
    });

    it('still accepts a push', async () => {
      const undo = {
        id: randomUUID(),
        type: 'voidRecord',
        registeredAt: UPLOADED_AT,
        data: { recordType: 'photo', recordId: photoId },
      };

      const response = await request(server.app)
        .post('/api/sync/push')
        .set('Authorization', phone)
        .send({ operations: [undo] });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ results: [{ status: 'applied' }] });
    });
  });

  describe('logs', () => {
    it('names the missing settings when there is no storage', async () => {
      const server = createTestServer(OFF);
      const phone = await signedIn(server, await insertMember(server.database));

      await request(server.app).post('/api/herd/photos/urls').set('Authorization', phone);

      await server.stop();
      expect(JSON.stringify(server.lines)).toContain('Photos are off: set R2_ENDPOINT');
    });

    describe('of a photo, at every level', () => {
      let server: ReturnType<typeof createTestServer>;
      let phone: string;
      let path: string;

      beforeEach(async () => {
        server = createTestServer({ ...DOWN, LOG_LEVEL: 'debug' });
        const member = await insertMember(server.database);
        phone = await signedIn(server, member);
        const animal = await insertAnimal(server.database, member);
        path = `/api/herd/photos/${await insertPhoto(server.database, member, animal)}`;
      });
      afterEach(() => server.stop());

      it('have no signed address and no key', async () => {
        const response = await request(server.app)
          .post(`${path}/upload`)
          .set('Authorization', phone)
          .send(JPEG);

        expect(response.body).toMatchObject({ url: expect.stringContaining('X-Amz-') as string });
        expect(JSON.stringify(server.lines)).not.toMatch(/X-Amz-|an-access-key|a-secret-key/i);
      });

      it('have the failure of the storage, but no key', async () => {
        const response = await request(server.app)
          .post(`${path}/uploaded`)
          .set('Authorization', phone);

        const logged = JSON.stringify(server.lines);
        expect(response.status).toBe(500);
        expect(logged).toContain('ECONNREFUSED');
        expect(logged).not.toMatch(/X-Amz-|an-access-key|a-secret-key/i);
      });
    });
  });
});
