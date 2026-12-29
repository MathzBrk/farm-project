import { describe, expect, it } from 'vitest';

import { pullResponseSchema } from '../src/sync/index';
import { farm } from './farm.fixture';

const [cow] = farm.animals;

describe('pullResponseSchema', () => {
  it('accepts a whole farm', () => {
    expect(pullResponseSchema.parse(farm)).toEqual(farm);
  });

  it('accepts a farm without records', () => {
    const empty = Object.fromEntries(
      Object.entries(farm).map(([key, value]) => [key, Array.isArray(value) ? [] : value]),
    );

    expect(pullResponseSchema.safeParse(empty).success).toBe(true);
  });

  it.each([[null], ['01900000-0000-7000-8000-000000000099'], [undefined]])(
    'accepts %s as the photo of the farm',
    (farmCoverId) => {
      const parsed = pullResponseSchema.parse({ ...farm, farmCoverId });

      expect(parsed.farmCoverId).toBe(farmCoverId);
    },
  );

  it('refuses a photo of the farm that is not an id', () => {
    const result = pullResponseSchema.safeParse({ ...farm, farmCoverId: 'farm/photo' });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([['farmCoverId']]);
  });

  it('drops a price from an animal that died', () => {
    const exit = {
      reason: 'died',
      leftOn: '2026-12-01',
      deathCause: null,
      registeredBy: farm.members[0]?.id,
      registeredAt: '2026-12-01T12:00:00.000Z',
    };
    const parsed = pullResponseSchema.parse({
      ...farm,
      animals: [{ ...cow, exit: { ...exit, salePriceInCents: 100 } }],
    });

    expect(parsed.animals[0]?.exit).toEqual(exit);
  });

  it.each([
    [{ bornOn: '2026-02-30' }, 'bornOn'],
    [{ registeredAt: '2026-12-01T12:00:00Z' }, 'registeredAt'],
    [{ sex: 'X' }, 'sex'],
    [{ name: undefined }, 'name'],
  ])('refuses an animal with %j', (wrong, field) => {
    const result = pullResponseSchema.safeParse({ ...farm, animals: [{ ...cow, ...wrong }] });

    expect(result.error?.issues.map(({ path }) => path)).toEqual([['animals', 0, field]]);
  });
});
