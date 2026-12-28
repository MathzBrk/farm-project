import { describe, expect, it, onTestFinished, vi } from 'vitest';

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

  it('takes the origin of the API', () => {
    const { VITE_API_URL } = parseWebEnv({ MODE: 'production', VITE_API_URL: 'https://api.farm' });

    expect(VITE_API_URL).toBe('https://api.farm');
  });

  it('takes the origin on an older phone, without URL.canParse', () => {
    vi.stubGlobal('URL', { ...URL, canParse: undefined });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const { VITE_API_URL } = parseWebEnv({ MODE: 'production', VITE_API_URL: 'https://api.farm' });

    expect(VITE_API_URL).toBe('https://api.farm');
  });

  it.each(['farm', 'https://api.farm/', 'https://api.farm/v1', 'https://api.farm?v=1'])(
    'rejects "%s", which is not an origin',
    (address) => {
      expect(() => parseWebEnv({ MODE: 'production', VITE_API_URL: address })).toThrow(
        /VITE_API_URL/,
      );
    },
  );

  it('rejects an unknown log level naming the variable', () => {
    expect(() => parseWebEnv({ MODE: 'development', VITE_LOG_LEVEL: 'loud' })).toThrow(
      /VITE_LOG_LEVEL/,
    );
  });
});
