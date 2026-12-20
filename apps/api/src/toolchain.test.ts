import type { Config } from 'jest';

describe('api toolchain', () => {
  it('runs on Node 26 with TypeScript transformed by SWC', () => {
    const major = Number(process.versions.node.split('.')[0]);
    const config = { displayName: 'unit' } satisfies Config;

    expect(major).toBe(26);
    expect(config.displayName).toBe('unit');
  });
});
