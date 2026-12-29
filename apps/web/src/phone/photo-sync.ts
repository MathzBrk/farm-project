import { logger } from '@/lib/logger';

import { oneTabAtATime } from './one-tab';
import { type PhotoParts, sendPhotos } from './photo-exchange';
import { receivePhotos, ReceivingMemory } from './photo-receiving';

/** Sends and receives the files of the photos, apart from the records, which never wait for them. */
export class PhotoSync {
  private readonly parts: PhotoParts;
  private readonly onChange: () => void;
  private readonly memory = new ReceivingMemory();
  private isRunning = false;
  private mustGoAgain = false;
  private isReceivingNow = false;
  private isSendingNow = false;
  /** Whether the person asked to send, and has no answer yet. */
  private wasAsked = false;
  /** Whether the last try could not send in a way that the person should know about. */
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
    if (this.isSendingNow || this.mustGoAgain) return 'sending';
    return this.hasFailed ? 'failed' : null;
  }

  /**
   * One round at a time: a call in the middle of one asks for another at the end of it.
   * `isAsked`: the person tapped a button, and wants to know if there was no internet.
   * `isNewTry`: what did not open or fit before may do so now.
   */
  start({ isAsked = false, isNewTry = false } = {}): void {
    if (isAsked || isNewTry) this.memory.forget();
    this.wasAsked ||= isAsked;
    this.mustGoAgain = true;
    if (!this.isRunning) void this.runUntilDone();
  }

  /** There was no internet to try again, so what failed before is only waiting now. */
  calmDown(): void {
    this.hasFailed = false;
  }

  private async runUntilDone(): Promise<void> {
    this.isRunning = true;
    while (this.mustGoAgain) {
      this.mustGoAgain = false;
      this.isSendingNow = true;
      await this.goOnce();
    }
    this.wasAsked = false;
    this.isRunning = false;
    this.isSendingNow = false;
    this.onChange();
  }

  private async goOnce(): Promise<void> {
    try {
      await oneTabAtATime('photos', async () => {
        const sent = await sendPhotos(this.parts);
        const isUnreachable = sent === 'unreachable' || sent === 'storage-unreachable';
        this.hasFailed = sent === 'failed' || (isUnreachable && this.wasAsked);
        if (sent !== 'unreachable' && sent !== 'signed-out') await this.receive();
      });
    } catch (error) {
      logger.error('Could not use the phone while sending photos', { error });
      this.hasFailed = true;
    }
  }

  private async receive(): Promise<void> {
    // Who asked has the answer by now. A photo taken while others arrive was not asked for.
    if (!this.mustGoAgain) this.wasAsked = false;
    this.isSendingNow = false;
    this.isReceivingNow = true;
    this.onChange();
    try {
      await receivePhotos(this.parts, this.memory, () => this.mustGoAgain);
    } catch (error) {
      logger.warn('Could not keep the photos of the family', { error });
    } finally {
      this.isReceivingNow = false;
      this.onChange();
    }
  }
}
