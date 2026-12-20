import { describe, expect, it } from 'vitest';

import { resolveTestEnv } from './test-env';

const FILE = 'NODE_ENV=test\nDATABASE_URL=postgresql://u:p@localhost:5442/app_test\n';

describe('resolveTestEnv', () => {
  it('uses the DATABASE_URL from .env.test when no override is set', () => {
    expect(resolveTestEnv(FILE, undefined).DATABASE_URL).toBe(
      'postgresql://u:p@localhost:5442/app_test',
    );
  });

  it('lets TEST_DATABASE_URL override the file', () => {
    const override = 'postgresql://u:p@localhost:6000/app_test';

    expect(resolveTestEnv(FILE, override).DATABASE_URL).toBe(override);
  });

  it('refuses an override that does not target app_test', () => {
    expect(() => resolveTestEnv(FILE, 'postgresql://u:p@localhost:5442/app')).toThrow(
      /must target app_test/,
    );
  });

  it('refuses a file that does not target app_test', () => {
    expect(() => resolveTestEnv('DATABASE_URL=postgresql://u:p@localhost/app\n', '')).toThrow(
      /must target app_test/,
    );
  });
});
