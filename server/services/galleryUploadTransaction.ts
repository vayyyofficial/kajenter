import type { StoredImage } from './imageStorage.js';

/** Persist new image objects first, then commit metadata; compensate only files
 * created by this request if either step fails. Existing images are never passed
 * here and therefore cannot be removed by rollback.
 */
export async function persistImagesAndCommit<T, F>(
  files: F[],
  persist: (file: F) => Promise<StoredImage>,
  commit: (urls: string[]) => Promise<T>,
): Promise<T> {
  const stored: StoredImage[] = [];
  try {
    for (const file of files) stored.push(await persist(file));
    return await commit(stored.map((image) => image.url));
  } catch (error) {
    const cleanupResults = await Promise.allSettled(stored.map((image) => image.cleanup()));
    const failures = cleanupResults.filter((result) => result.status === 'rejected').length;
    if (failures) console.error(`Gallery upload compensation left ${failures} untracked Storage file(s).`);
    throw error;
  }
}
