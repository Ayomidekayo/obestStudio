import { prisma } from '../../../database/prisma.js';
import { generatePhotoPreview } from '../previews/photo-preview.service.js';

/**
 * Rebuild watermarked previews for registered original photographs.
 *
 * Run from the monorepo root:
 *   npx tsx apps/api/src/modules/photography/raw-photos/backfill-photo-previews.ts
 *   npx tsx apps/api/src/modules/photography/raw-photos/backfill-photo-previews.ts <SESSION_ID>
 *
 * This script only generates derivatives. It never re-uploads or modifies
 * original photographs stored in Cloudinary.
 */
async function main() {
  const sessionId = process.argv[2];

  const assets = await prisma.photoAsset.findMany({
    where: {
      status: 'AVAILABLE',
      previewStatus: { in: ['PENDING', 'FAILED'] },
      ...(sessionId ? { sessionId } : {}),
    },
    select: {
      id: true,
      originalFileName: true,
      previewStatus: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  console.info(`[photo-preview-backfill] Found ${assets.length} asset(s).`);

  let nextIndex = 0;
  let ready = 0;
  let unsupported = 0;
  let failed = 0;

  async function worker() {
    while (nextIndex < assets.length) {
      const currentIndex = nextIndex++;
      const asset = assets[currentIndex];
      if (!asset) continue;

      try {
        const result = await generatePhotoPreview(asset.id);

        if (result.status === 'READY') ready++;
        else if (result.status === 'UNSUPPORTED') unsupported++;
        else if (result.status === 'FAILED') failed++;

        console.info(
          `[photo-preview-backfill] ${asset.originalFileName}: ${result.status}`,
        );
      } catch (error) {
        failed++;
        console.error(
          `[photo-preview-backfill] ${asset.originalFileName}: unexpected error`,
          error,
        );
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(3, assets.length) }, () => worker()),
  );

  console.info(
    `[photo-preview-backfill] Finished. READY=${ready}, UNSUPPORTED=${unsupported}, FAILED=${failed}.`,
  );
}

main()
  .catch((error) => {
    console.error('[photo-preview-backfill] Fatal error:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
