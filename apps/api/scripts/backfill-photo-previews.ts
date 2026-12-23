import { prisma } from '../src/database/prisma.js';
import { generatePhotoPreview } from '../src/modules/photography/previews/photo-preview.service.js';

async function main() {
  let cursor: string | undefined;
  let processed = 0;
  let ready = 0;
  let unsupported = 0;
  let failed = 0;

  for (;;) {
    const assets = await prisma.photoAsset.findMany({
      where: {
        status: 'AVAILABLE',
        previewStatus: { in: ['PENDING', 'FAILED'] },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 30,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    if (!assets.length) break;

    for (let index = 0; index < assets.length; index += 3) {
      const batch = assets.slice(index, index + 3);
      const results = await Promise.all(batch.map((asset) => generatePhotoPreview(asset.id)));
      for (const result of results) {
        processed += 1;
        if (result.status === 'READY') ready += 1;
        else if (result.status === 'UNSUPPORTED') unsupported += 1;
        else if (result.status === 'FAILED') failed += 1;
      }
    }

    cursor = assets[assets.length - 1]?.id;
    process.stdout.write(`Processed ${processed} photo assets…\n`);
    if (assets.length < 30) break;
  }

  process.stdout.write(`Preview backfill complete: ${ready} ready, ${unsupported} unsupported, ${failed} failed.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
