import { logger } from '@/lib/logger';

import type { ExchangeOutcome } from './exchange';
import { oneTabAtATime } from './one-tab';
import { type PhotoParts, sendPhotos } from './photo-exchange';

/** Sends the files of the photos, apart from the records, which never wait for them. */
export class PhotoSync {
  private readonly parts: PhotoParts;
  private isRunning = false;
  private mustGoAgain = false;

  constructor(parts: PhotoParts) {
    this.parts = parts;
  }

  /** One round at a time: a call in the middle of one asks for another at the end of it. */
  start(): void {
    this.mustGoAgain = true;
    if (!this.isRunning) void this.runUntilDone();
  }

  private async runUntilDone(): Promise<void> {
    this.isRunning = true;
    while (this.mustGoAgain) {
      this.mustGoAgain = false;
      await this.goOnce();
    }
    this.isRunning = false;
  }

  private async goOnce(): Promise<ExchangeOutcome> {
    try {
      return await oneTabAtATime('photos', () => sendPhotos(this.parts));
    } catch (error) {
      logger.error('Could not use the phone while sending photos', { error });
      return 'failed';
    }
  }
}
