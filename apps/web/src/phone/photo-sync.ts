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
  private isSendingNow = false;
  /** Whether the person asked for the round that is running. */
  private wasAsked = false;
  /** Whether the last round could not send in a way that the person should know about. */
  private hasFailed = false;

  constructor(parts: PhotoParts, onChange: () => void) {
    this.parts = parts;
    this.onChange = onChange;
  }

  /** Whether photos of the family are arriving. */
  get isReceiving(): boolean {
    return this.isReceivingNow;
  }

  /** How it goes with the photos of this phone, if any waits. Those that arrive do not count. */
  get status(): 'sending' | 'failed' | null {
    if (this.isSendingNow) return 'sending';
    return this.hasFailed ? 'failed' : null;
  }

  /**
   * One round at a time: a call in the middle of one asks for another at the end of it.
   * `isAsked`: the person tapped a button, and wants to know if there was no internet.
   */
  start({ isAsked = false } = {}): void {
    this.wasAsked ||= isAsked;
    this.mustGoAgain = true;
    if (!this.isRunning) void this.runUntilDone();
  }

  private async runUntilDone(): Promise<void> {
    this.isRunning = true;
    let outcome: ExchangeOutcome = 'done';
    while (this.mustGoAgain) {
      this.mustGoAgain = false;
      this.isSendingNow = true;
      outcome = await this.goOnce();
    }
    this.hasFailed = outcome === 'failed' || (outcome === 'unreachable' && this.wasAsked);
    this.wasAsked = false;
    this.isRunning = false;
    this.isSendingNow = false;
    this.onChange();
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
    this.isSendingNow = false;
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
