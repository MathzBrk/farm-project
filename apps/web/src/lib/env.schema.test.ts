import { describe, expect, it } from 'vitest';

import { parseWebEnv } from './env.schema';

describe('parseWebEnv', () => {
  it('defaults the API URL and uses info logging in development', () => {
    expect(parseWebEnv({ MODE: 'development' })).toEqual({
      VITE_API_URL: '/api',
      VITE_LOG_LEVEL: 'info',
    });
  });

  it('defaults to warn logging in production and honours explicit values', () => {
    expect(parseWebEnv({ MODE: 'production' }).VITE_LOG_LEVEL).toBe('warn');
    expect(
      parseWebEnv({ MODE: 'production', VITE_LOG_LEVEL: 'debug', VITE_API_URL: 'https://x' }),
    ).toEqual({ VITE_API_URL: 'https://x', VITE_LOG_LEVEL: 'debug' });
  });

  it('rejects an unknown log level naming the variable', () => {
    expect(() => parseWebEnv({ MODE: 'development', VITE_LOG_LEVEL: 'loud' })).toThrow(
      /VITE_LOG_LEVEL/,
    );
  });
});
