import { extname } from 'node:path';
import { prisma } from '../../../database/prisma.js';
import { createWatermarkedPreview } from './photo-preview.storage.js';

const PREVIEWABLE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.avif', '.heic', '.heif',
]);

function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : 'Preview processing failed.';
  return message.replace(/[\r\n\t]/g, ' ').slice(0, 400);
}

/**
 * Creates a separate, reduced-size, watermarked proof image. It never writes
 * to or replaces the original/master object. Camera RAW files are retained
 * unchanged and marked UNSUPPORTED until a LibRaw-capable worker is deployed.
 */
export async function generatePhotoPreview(assetId: string) {
  const asset = await prisma.photoAsset.findUnique({
    where: { id: assetId },
    select: {
      id: true,
      bookingId: true,
      storageKey: true,
      originalFileName: true,
      previewStorageKey: true,
    },
  });

  if (!asset) return { status: 'NOT_FOUND' as const };

  const extension = extname(asset.originalFileName).toLowerCase();
  if (!PREVIEWABLE_EXTENSIONS.has(extension)) {
    await prisma.photoAsset.update({
      where: { id: asset.id },
      data: { previewStatus: 'UNSUPPORTED', previewError: null },
    });
    return { status: 'UNSUPPORTED' as const };
  }
const previewStorageKey = asset.previewStorageKey
  ?? `obest-photo-studio/sessions/previews/${asset.id}`;

  await prisma.photoAsset.update({
    where: { id: asset.id },
    data: { previewStatus: 'PENDING', previewError: null },
  });

  try {
    await createWatermarkedPreview({
      originalStorageKey: asset.storageKey,
      previewStorageKey,
      assetId: asset.id,
    });

    await prisma.photoAsset.update({
      where: { id: asset.id },
      data: {
        previewStorageKey,
        previewStatus: 'READY',
        previewGeneratedAt: new Date(),
        previewError: null,
      },
    });

    return { status: 'READY' as const };
  } catch (error) {
    await prisma.photoAsset.update({
      where: { id: asset.id },
      data: {
        previewStatus: 'FAILED',
        previewError: safeErrorMessage(error),
      },
    }).catch(() => undefined);

    return { status: 'FAILED' as const };
  }
}
