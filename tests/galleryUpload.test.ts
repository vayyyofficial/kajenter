import assert from 'node:assert/strict';
import test from 'node:test';
import { persistImagesAndCommit } from '../server/services/galleryUploadTransaction.js';

function stored(url: string, cleanup: () => Promise<void>) {
  return { url, cleanup };
}

test('gallery upload compensation removes newly stored files when metadata commit fails', async () => {
  let cleanupCount = 0;
  const persist = async () => stored('/uploads/new-photo.jpg', async () => { cleanupCount += 1; });

  await assert.rejects(
    persistImagesAndCommit(['new-photo'], persist, async () => { throw new Error('database unavailable'); }),
    /database unavailable/,
  );
  assert.equal(cleanupCount, 1);
});

test('gallery upload compensation removes prior new files if a later upload fails', async () => {
  let cleanupCount = 0;
  let persistCount = 0;
  const persist = async () => {
    persistCount += 1;
    if (persistCount === 2) throw new Error('storage unavailable');
    return stored('/uploads/first-photo.jpg', async () => { cleanupCount += 1; });
  };
  let commitCalled = false;

  await assert.rejects(
    persistImagesAndCommit(['first', 'second'], persist, async () => { commitCalled = true; return true; }),
    /storage unavailable/,
  );
  assert.equal(cleanupCount, 1);
  assert.equal(commitCalled, false);
});

test('gallery upload keeps new files after metadata commit succeeds', async () => {
  let cleanupCount = 0;
  const result = await persistImagesAndCommit(
    ['photo'],
    async () => stored('/uploads/photo.jpg', async () => { cleanupCount += 1; }),
    async (urls) => urls,
  );
  assert.deepEqual(result, ['/uploads/photo.jpg']);
  assert.equal(cleanupCount, 0);
});
