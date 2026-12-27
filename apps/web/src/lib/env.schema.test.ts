import { describe, expect, it } from 'vitest';

import { parseWebEnv } from './env.schema';

describe('parseWebEnv', () => {
  it('uses info logging and the API of the same origin in development', () => {
    expect(parseWebEnv({ MODE: 'development' })).toEqual({
      VITE_LOG_LEVEL: 'info',
      VITE_API_URL: '',
    });
  });

  it('defaults to warn logging in production and honours explicit values', () => {
    expect(parseWebEnv({ MODE: 'production' }).VITE_LOG_LEVEL).toBe('warn');
    expect(parseWebEnv({ MODE: 'production', VITE_LOG_LEVEL: 'debug' }).VITE_LOG_LEVEL).toBe(
      'debug',
    );
  });

  it('rejects an address of the API that is not one', () => {
    expect(() => parseWebEnv({ MODE: 'production', VITE_API_URL: 'farm' })).toThrow(/VITE_API_URL/);
  });

  it('rejects an unknown log level naming the variable', () => {
    expect(() => parseWebEnv({ MODE: 'development', VITE_LOG_LEVEL: 'loud' })).toThrow(
      /VITE_LOG_LEVEL/,
    );
  });
});
