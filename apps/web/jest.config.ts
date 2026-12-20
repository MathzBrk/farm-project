import type { Config } from 'jest';

const config: Config = {
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  transform: {
    '^.+\\.tsx?$': [
      '@swc/jest',
      {
        jsc: {
          target: 'es2024',
          parser: { syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
        },
        module: { type: 'commonjs' },
      },
    ],
  },
  // Mock implementations and queued *Once values never leak between tests
  resetMocks: true,
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    // Entry point and the import.meta.env reader (replaced by a mock under Jest)
    '!src/main.tsx',
    '!src/lib/env.ts',
  ],
  coverageThreshold: { global: { lines: 80 } },
  moduleNameMapper: {
    '\\.css$': '<rootDir>/test/style-mock.ts',
    // lib/env reads import.meta.env, which CommonJS cannot parse
    '^\\.{1,2}/(.*/)?env$': '<rootDir>/test/env.mock.ts',
  },
};

export default config;
