/**
 * Two tabs that send at the same time could deliver an old edit after a newer one, or a photo
 * twice. The one that waits reads the phone again when its turn comes. The records and the photos
 * have a turn of their own, so a slow photo holds no record. Without HTTPS the browser does not
 * have this.
 */
export async function oneTabAtATime<T>(
  what: 'sync' | 'photos',
  work: () => Promise<T>,
): Promise<T> {
  const locks = navigator.locks as LockManager | undefined;
  return locks ? await locks.request(what, work) : await work();
}
