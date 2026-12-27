import { describe, expect, it } from 'vitest';

import { terraformCalls } from './check-infra.ts';

describe('terraformCalls', () => {
  it('checks the format once, then each environment, without its state', () => {
    const calls = terraformCalls(['dev', 'production']);

    expect(calls.map((args) => args.join(' '))).toEqual([
      'fmt -check -recursive',
      '-chdir=environments/dev init -backend=false -input=false -lockfile=readonly',
      '-chdir=environments/dev validate',
      '-chdir=environments/production init -backend=false -input=false -lockfile=readonly',
      '-chdir=environments/production validate',
    ]);
  });
});
