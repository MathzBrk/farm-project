import type { Config } from 'jest';

const swcTransform: Config['transform'] = {
  '^.+\\.ts$': [
    '@swc/jest',
    {
      jsc: { target: 'es2024', parser: { syntax: 'typescript' } },
      module: { type: 'commonjs' },
    },
  ],
};

const config: Config = {
  // Integration tests share the app_test database, so suites run one at a time.
  maxWorkers: 1,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.test.ts',
    '!src/generated/**',
    '!src/**/*.generated.*',
    // Exercised by test/main.integration.test.ts in a child process, which Jest cannot instrument
    '!src/main.ts',
  ],
  coverageThreshold: { global: { lines: 80 } },
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/src/**/*.test.ts'],
      transform: swcTransform,
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/test/**/*.integration.test.ts'],
      transform: swcTransform,
      setupFiles: ['<rootDir>/test/setup/load-env.ts'],
      globalSetup: '<rootDir>/test/setup/global-setup.ts',
    },
  ],
};

export default config;
