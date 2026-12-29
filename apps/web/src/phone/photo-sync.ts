import { logger } from '@/lib/logger';

import type { ExchangeOutcome } from './exchange';
import { oneTabAtATime } from './one-tab';
import { type PhotoParts, sendPhotos } from './photo-exchange';
import { receivePhotos } from './photo-receiving';

/** Sends and receives the files of the photos, apart from the records, which never wait for them. */
export class PhotoSync {
  private readonly parts: PhotoParts;
  private readonly onChange: () => void;
  private isRunning = false;
  private mustGoAgain = false;
  private isReceivingNow = false;

  constructor(parts: PhotoParts, onChange: () => void) {
    this.parts = parts;
    this.onChange = onChange;
  }

  /** Whether photos of the family are arriving. */
  get isReceiving(): boolean {
    return this.isReceivingNow;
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
      return await oneTabAtATime('photos', async () => {
        const sent = await sendPhotos(this.parts);
        if (sent !== 'unreachable' && sent !== 'signed-out') await this.receive();
        return sent;
      });
    } catch (error) {
      logger.error('Could not use the phone while sending photos', { error });
      return 'failed';
    }
  }

  private async receive(): Promise<void> {
    this.isReceivingNow = true;
    this.onChange();
    try {
      await receivePhotos(this.parts, () => this.mustGoAgain);
    } finally {
      this.isReceivingNow = false;
      this.onChange();
    }
  }
}
