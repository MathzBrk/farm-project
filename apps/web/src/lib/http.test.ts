import { ApiError, createHttpClient } from './http';
import type { Logger } from './logger';

function jsonResponse(status: number, body: unknown, type = 'application/json') {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'Status text',
    headers: new Headers({ 'content-type': type }),
    json: () => Promise.resolve(body),
  } as Response;
}

function setup(respond: () => Promise<Response>) {
  const error = jest.fn();
  const fetchMock = jest.fn(respond);
  globalThis.fetch = fetchMock;
  const request = createHttpClient('/api', { error } as unknown as Logger);
  return { request, fetchMock, error };
}

describe('createHttpClient', () => {
  it('prefixes the base URL and returns the parsed JSON body', async () => {
    const { request, fetchMock } = setup(() => Promise.resolve(jsonResponse(200, [{ id: 1 }])));

    await expect(request('/notes')).resolves.toEqual([{ id: 1 }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/notes', {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
  });

  it('sends a JSON body with its content type', async () => {
    const { request, fetchMock } = setup(() => Promise.resolve(jsonResponse(201, { id: 1 })));

    await request('/notes', { method: 'POST', body: { title: 'x' } });

    expect(fetchMock).toHaveBeenCalledWith('/api/notes', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: '{"title":"x"}',
    });
  });

  it('returns undefined for responses without a JSON body (204)', async () => {
    const { request } = setup(() => Promise.resolve(jsonResponse(204, null, '')));

    await expect(request('/notes/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('throws when a 2xx response has no JSON body (e.g. an HTML fallback page)', async () => {
    const { request, error } = setup(() =>
      Promise.resolve(jsonResponse(200, '<html></html>', 'text/html')),
    );

    await expect(request('/notes')).rejects.toMatchObject({
      status: 200,
      code: 'UNEXPECTED_RESPONSE',
    });
    expect(error).toHaveBeenCalledWith('api error', {
      method: 'GET',
      path: '/notes',
      status: 200,
      code: 'UNEXPECTED_RESPONSE',
    });
  });

  it('throws an ApiError from a problem document and logs it', async () => {
    const problem = {
      status: 400,
      code: 'VALIDATION_FAILED',
      detail: 'Invalid input',
      fields: { title: ['Too short'] },
    };
    const { request, error } = setup(() =>
      Promise.resolve(jsonResponse(400, problem, 'application/problem+json')),
    );

    const failure = await request('/notes').catch((caught: unknown) => caught);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Invalid input',
      fields: { title: ['Too short'] },
    });
    expect(error).toHaveBeenCalledWith('api error', {
      method: 'GET',
      path: '/notes',
      status: 400,
      code: 'VALIDATION_FAILED',
    });
  });

  it('falls back to the status text when the error body is not a problem', async () => {
    const { request } = setup(() => Promise.resolve(jsonResponse(502, null, 'text/html')));

    await expect(request('/notes')).rejects.toMatchObject({
      status: 502,
      code: 'HTTP_ERROR',
      message: 'Status text',
    });
  });

  it('logs and rethrows network errors', async () => {
    const offline = new TypeError('Failed to fetch');
    const { request, error } = setup(() => Promise.reject(offline));

    await expect(request('/notes')).rejects.toBe(offline);
    expect(error).toHaveBeenCalledWith('network error', {
      method: 'GET',
      path: '/notes',
      message: 'Failed to fetch',
    });
  });

  it('does not log aborted requests', async () => {
    const controller = new AbortController();
    controller.abort();
    const { request, error } = setup(() => Promise.reject(new Error('aborted')));

    await expect(request('/notes', { signal: controller.signal })).rejects.toThrow('aborted');
    expect(error).not.toHaveBeenCalled();
  });
});
