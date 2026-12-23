import { archiveRawPhotoForRemoval } from './raw-photo-removal.repository.js';
import { deleteAuthenticatedCloudinaryPhoto } from './raw-photo-removal.storage.js';

export async function removeRawPhotoBeforeSubmission(input: {
  actorId: string;
  sessionId: string;
  photoAssetId: string;
}) {
  const asset = await archiveRawPhotoForRemoval(input);
  let cleanupPending = false;
  const cleanupErrors: string[] = [];

  try {
    await deleteAuthenticatedCloudinaryPhoto(asset.storageKey, 'auto');
  } catch (error) {
    cleanupPending = true;
    cleanupErrors.push(error instanceof Error ? error.message : 'Original storage cleanup failed.');
    console.error(`[PHOTO REMOVAL] Original cleanup failed for asset ${asset.id}.`, error);
  }

  if (asset.previewStorageKey) {
    try {
      await deleteAuthenticatedCloudinaryPhoto(asset.previewStorageKey, 'image');
    } catch (error) {
      cleanupPending = true;
      cleanupErrors.push(error instanceof Error ? error.message : 'Preview storage cleanup failed.');
      console.error(`[PHOTO REMOVAL] Preview cleanup failed for asset ${asset.id}.`, error);
    }
  }

  return {
    id: asset.id,
    originalFileName: asset.originalFileName,
    status: 'ARCHIVED' as const,
    removedFromBatch: true,
    cleanupPending,
    // Do not send storage keys or raw Cloudinary details to the browser.
    message: cleanupPending
      ? 'The photograph has been removed from this batch. Private storage cleanup needs attention.'
      : 'The photograph has been removed from this batch.',
  };
}
