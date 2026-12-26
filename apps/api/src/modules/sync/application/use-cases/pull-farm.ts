import type { PullResponse } from '@family-herd/contracts/sync';

import type { AccessModule } from '../../../access/access.module';
import type { HerdModule } from '../../../herd/herd.module';

type Readers = Pick<HerdModule, 'readHerd'> & Pick<AccessModule, 'readFarm'>;

/** Everything a phone needs to replace its copy of the farm. */
export class PullFarm {
  private readonly readers: Readers;

  constructor(readers: Readers) {
    this.readers = readers;
  }

  async execute({ farmId }: { farmId: string }): Promise<PullResponse> {
    const herd = await this.readers.readHerd(farmId);
    // After the herd, never at the same time: whoever joins in between may be the author of a
    // record already read, and must be among the members.
    const farm = await this.readers.readFarm(farmId);
    return { ...farm, ...herd };
  }
}
