import { describe, expect, it, vi } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { aNote, aSession } from '../../test/phone-data';
import { ApiClient } from './api-client';

/** The edge of the app: what the browser would answer, and what it was asked. */
function serverThatAnswers(status: number, body: unknown) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const ask = vi.fn<typeof fetch>(() => Promise.resolve(new Response(text, { status })));
  vi.stubGlobal('fetch', ask);
  return ask;
}

const session = { ...aSession(), token: 'secret' };

describe('ApiClient', () => {
  it('enters with a code', async () => {
    const ask = serverThatAnswers(200, session);

    const answer = await new ApiClient('https://api.farm').signIn({ code: 'ABCDEFGH' });

    expect(answer).toEqual({ ok: true, value: session });
    const [address, request] = ask.mock.calls[0] ?? [];
    expect(address).toBe('https://api.farm/api/access/sign-in');
    expect(request).toMatchObject({ method: 'POST', body: '{"code":"ABCDEFGH"}' });
  });

  it('sends the records of the person of the session', async () => {
    const { operation } = aNote('first');
    const results = [{ operationId: operation.id, status: 'applied', warnings: [] }];
    const ask = serverThatAnswers(200, { results });

    const answer = await new ApiClient('').push('secret', [operation]);

    expect(answer).toEqual({ ok: true, value: { results } });
    const [address, request] = ask.mock.calls[0] ?? [];
    expect(address).toBe('/api/sync/push');
    expect(request).toMatchObject({
      method: 'POST',
      headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
      body: JSON.stringify({ operations: [operation] }),
    });
  });

  it('receives the farm', async () => {
    const herd = sampleHerd('2026-12-14');
    const ask = serverThatAnswers(200, herd);

    const answer = await new ApiClient('').pull('secret');

    expect(answer).toEqual({ ok: true, value: herd });
    const [address, request] = ask.mock.calls[0] ?? [];
    expect(address).toBe('/api/sync/pull');
    expect(request).toMatchObject({ method: 'GET', headers: { authorization: 'Bearer secret' } });
  });

  it.each([
    ['a session that ended', 401, {}, 'unauthenticated'],
    ['too many attempts', 429, {}, 'too-many-attempts'],
    ['an error of the server', 500, {}, 'failed'],
    ['an answer outside the contract', 200, { animals: [] }, 'failed'],
    ['the login page of a Wi-Fi', 200, '<html></html>', 'failed'],
  ])('gives the reason of %s', async (_case, status, body, reason) => {
    serverThatAnswers(status, body);

    const answer = await new ApiClient('').pull('secret');

    expect(answer).toEqual({ ok: false, reason });
  });

  it('says that the server is unreachable without internet', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    const answer = await new ApiClient('').pull('secret');

    expect(answer).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('gives up on a server that takes too long', async () => {
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
    vi.stubGlobal(
      'fetch',
      (_address: string, { signal }: RequestInit) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Too long', 'TimeoutError'));
          });
        }),
    );
    const asking = new ApiClient('').pull('secret');

    limit.abort();

    expect(await asking).toEqual({ ok: false, reason: 'unreachable' });
    expect(timeout).toHaveBeenCalledWith(30_000);
  });

  describe('photos', () => {
    const STORAGE = 'https://storage.example/farm/photo?signature=abc';

    it('asks where to send a photo', async () => {
      const ask = serverThatAnswers(200, { url: STORAGE });

      const answer = await new ApiClient('').photoUploadAddress('secret', 'photo');

      expect(answer).toEqual({ ok: true, value: STORAGE });
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe('/api/herd/photos/photo/upload');
      expect(request).toMatchObject({
        method: 'POST',
        headers: { authorization: 'Bearer secret' },
        body: '{"contentType":"image/jpeg"}',
      });
    });

    it('sends the file with its type and without the session', async () => {
      const ask = serverThatAnswers(200, '');
      const file = new Blob(['cow'], { type: 'image/jpeg' });

      const answer = await new ApiClient('https://api.farm').sendPhotoFile(STORAGE, file);

      expect(answer.ok).toBe(true);
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe(STORAGE);
      expect(request).toMatchObject({ method: 'PUT', body: file });
      expect(request?.headers).toEqual({ 'content-type': 'image/jpeg' });
    });

    it('receives a file without the session', async () => {
      const ask = serverThatAnswers(200, 'cow');

      const answer = await new ApiClient('').receivePhotoFile(STORAGE);

      expect(answer.ok && (await answer.value.text())).toBe('cow');
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe(STORAGE);
      expect(request?.headers).toBeUndefined();
    });

    it('tells the server that the file is there', async () => {
      const ask = serverThatAnswers(200, { uploadedAt: '2026-12-14T15:00:00.000Z' });

      const answer = await new ApiClient('').confirmPhoto('secret', 'photo');

      expect(answer.ok).toBe(true);
      expect(ask.mock.calls[0]?.[0]).toBe('/api/herd/photos/photo/uploaded');
    });

    it('asks where to receive photos', async () => {
      const photoId = '01890000-0000-7000-8000-000000000001';
      const photos = [{ photoId, url: STORAGE }];
      const ask = serverThatAnswers(200, { photos });

      const answer = await new ApiClient('').photoAddresses('secret', [photoId]);

      expect(answer).toEqual({ ok: true, value: photos });
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe('/api/herd/photos/urls');
      expect(request?.body).toBe(JSON.stringify({ photoIds: [photoId] }));
    });

    it.each([
      [401, 'unauthenticated'],
      [404, 'failed'],
      [409, 'conflict'],
      [413, 'refused'],
      [415, 'refused'],
      [500, 'failed'],
    ])('gives the reason of %i about a photo', async (status, reason) => {
      serverThatAnswers(status, {});

      const answer = await new ApiClient('').confirmPhoto('secret', 'photo');

      expect(answer).toEqual({ ok: false, reason });
    });

    it('asks where to send the photo of the farm', async () => {
      const ask = serverThatAnswers(200, { url: STORAGE });

      const answer = await new ApiClient('').farmCoverUploadAddress('secret', 'photo');

      expect(answer).toEqual({ ok: true, value: STORAGE });
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe('/api/herd/photos/farm-cover/photo/upload');
      expect(request).toMatchObject({
        method: 'POST',
        headers: { authorization: 'Bearer secret' },
        body: '{"contentType":"image/jpeg"}',
      });
    });

    it('tells the server that the photo of the farm is there', async () => {
      const farmCoverId = '01890000-0000-7000-8000-000000000001';
      const ask = serverThatAnswers(200, { farmCoverId });

      const answer = await new ApiClient('').confirmFarmCover('secret', farmCoverId);

      expect(answer).toEqual({ ok: true, value: { farmCoverId } });
      const [address, request] = ask.mock.calls[0] ?? [];
      expect(address).toBe(`/api/herd/photos/farm-cover/${farmCoverId}/uploaded`);
      expect(request).toMatchObject({ method: 'POST', body: '{}' });
    });

    describe.each([
      [401, 'unauthenticated'],
      [404, 'failed'],
      [409, 'conflict'],
      [413, 'refused'],
      [415, 'refused'],
      [500, 'failed'],
    ])('when the server answers %i about the photo of the farm', (status, reason) => {
      it('gives the reason when asked where to send it', async () => {
        serverThatAnswers(status, {});

        const answer = await new ApiClient('').farmCoverUploadAddress('secret', 'photo');

        expect(answer).toEqual({ ok: false, reason });
      });

      it('gives the reason when told that it is there', async () => {
        serverThatAnswers(status, {});

        const answer = await new ApiClient('').confirmFarmCover('secret', 'photo');

        expect(answer).toEqual({ ok: false, reason });
      });
    });

    it('says that the storage refused', async () => {
      serverThatAnswers(403, '');

      const answer = await new ApiClient('').receivePhotoFile(STORAGE);

      expect(answer).toEqual({ ok: false, reason: 'failed' });
    });

    it('says that the storage is unreachable', async () => {
      vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

      const answer = await new ApiClient('').sendPhotoFile(STORAGE, new Blob(['cow']));

      expect(answer).toEqual({ ok: false, reason: 'unreachable' });
    });

    it('gives a file two minutes', async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      serverThatAnswers(200, '');

      await new ApiClient('').sendPhotoFile(STORAGE, new Blob(['cow']));

      expect(timeout).toHaveBeenCalledExactlyOnceWith(120_000);
    });
  });
});
