import { logger } from '@/lib/logger';

import type { PhoneData, PhoneStore } from './phone-store';

type Addresses = ReadonlyMap<string, string>;

/** The small images in the memory of the browser, with one address for each. */
export class SmallPhotos {
  private readonly store: PhoneStore;
  private addresses: Addresses = new Map();

  constructor(store: PhoneStore) {
    this.store = store;
  }

  /** The addresses of `photos`. It is the same object as before when nothing changed. */
  async addressesOf(photos: PhoneData['photos']): Promise<Addresses> {
    const photoIds = new Set(photos.map(({ id }) => id));
    const gone = [...this.addresses].filter(([id]) => !photoIds.has(id));
    const hasNew = photos.some(({ id }) => !this.addresses.has(id));
    const arrived = hasNew ? await this.readNew() : new Map<string, Blob>();
    if (gone.length === 0 && arrived.size === 0) return this.addresses;
    gone.forEach(([, address]) => {
      URL.revokeObjectURL(address);
    });
    this.addresses = new Map([
      ...[...this.addresses].filter(([id]) => photoIds.has(id)),
      ...[...arrived].map(([id, image]): [string, string] => [id, URL.createObjectURL(image)]),
    ]);
    return this.addresses;
  }

  /** A photo that cannot be read must not keep the records from being shown. */
  private async readNew(): Promise<ReadonlyMap<string, Blob>> {
    try {
      return await this.store.readSmallPhotos(this.addresses);
    } catch (error) {
      logger.warn('Could not read the photos of the phone', { error });
      return new Map();
    }
  }
}
