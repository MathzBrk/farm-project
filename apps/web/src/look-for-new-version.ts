import { logger } from './lib/logger';

/**
 * The browser looks for a new version only when a page opens, and an installed app can go weeks
 * without that: it only comes back to the screen. A version found waits until the app is closed.
 */
export function lookForNewVersionOnReturn(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void lookForNewVersion();
  });
}

async function lookForNewVersion(): Promise<void> {
  try {
    // Without HTTPS the browser does not have this.
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const registration = await workers?.getRegistration();
    await registration?.update();
  } catch (error) {
    // Normal without internet: it looks again the next time.
    logger.info('Could not look for a new version', { error });
  }
}
