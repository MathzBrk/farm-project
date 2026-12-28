import { describe, expect, it } from 'vitest';

import { loadEnv } from './env';

const DATABASE_URL = 'postgresql://user:pass@localhost:5442/app';
const R2 = {
  R2_ENDPOINT: 'https://account.r2.test',
  R2_BUCKET: 'photos',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
};

describe('loadEnv', () => {
  it('applies defaults when only DATABASE_URL is provided', () => {
    expect(loadEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DATABASE_URL,
      CORS_ORIGINS: ['http://localhost:5173'],
      BODY_LIMIT: '100kb',
      APP_URL: 'http://localhost:5173',
    });
  });

  it('coerces PORT and splits CORS_ORIGINS into trimmed origins', () => {
    const env = loadEnv({
      DATABASE_URL,
      PORT: '8080',
      CORS_ORIGINS: 'http://a.test, http://b.test ',
    });

    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('drops the slash at the end of APP_URL, so links do not get two', () => {
    const env = loadEnv({ DATABASE_URL, APP_URL: 'https://app.test/' });

    expect(env.APP_URL).toBe('https://app.test');
  });

  it('fails naming DATABASE_URL when it is missing', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('lists every invalid variable in a single error', () => {
    let message = '';
    try {
      loadEnv({ DATABASE_URL: 'not-a-url', PORT: 'abc', LOG_LEVEL: 'loud' });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toMatch(/DATABASE_URL/);
    expect(message).toMatch(/PORT/);
    expect(message).toMatch(/LOG_LEVEL/);
  });

  it('groups the settings of the photo storage', () => {
    const env = loadEnv({ DATABASE_URL, ...R2 });

    expect(env.r2).toEqual({
      endpoint: 'https://account.r2.test',
      bucket: 'photos',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
    });
  });

  it('has no photo storage when its variables are empty, as in .env.example', () => {
    const env = loadEnv({
      DATABASE_URL,
      R2_ENDPOINT: '',
      R2_BUCKET: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
    });

    expect(env.r2).toBeUndefined();
  });

  it('has no photo storage in production without its variables, for the access script', () => {
    const env = loadEnv({ DATABASE_URL, NODE_ENV: 'production' });

    expect(env.r2).toBeUndefined();
  });

  it('names only the variables of the photo storage that are missing', () => {
    let message = '';
    try {
      loadEnv({ DATABASE_URL, ...R2, R2_BUCKET: '', R2_ACCESS_KEY_ID: undefined });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toMatch(/R2_BUCKET/);
    expect(message).toMatch(/R2_ACCESS_KEY_ID/);
    expect(message).not.toMatch(/R2_ENDPOINT|R2_SECRET_ACCESS_KEY/);
  });
});
