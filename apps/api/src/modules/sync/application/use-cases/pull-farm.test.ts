import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { aFarm, anAnimal, FakeFarms } from '../../farms.fake';
import { PullFarm } from './pull-farm';

describe('PullFarm', () => {
  it('joins the farm and the herd of the farm it was asked for', async () => {
    const [own, other] = [aFarm('Sítio da Serra'), aFarm('Outra fazenda')];
    const pullFarm = new PullFarm(new FakeFarms(own, other));

    const pulled = await pullFarm.execute({ farmId: own.farm.id });

    expect(pulled).toEqual(own);
  });

  it('knows the author of a record made by someone who joined during the pull', async () => {
    const farm = aFarm('Sítio da Serra');
    const farms = new FakeFarms(farm);
    const member = { id: randomUUID(), name: 'João' };
    farms.newcomer = { member, animal: anAnimal(member.id) };
    const pullFarm = new PullFarm(farms);

    const { animals, members } = await pullFarm.execute({ farmId: farm.farm.id });

    expect(animals.map(({ registeredBy }) => registeredBy)).toContain(member.id);
    expect(members).toContainEqual(member);
  });
});
