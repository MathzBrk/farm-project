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
});
