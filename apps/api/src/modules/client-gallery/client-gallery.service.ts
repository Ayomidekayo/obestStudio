import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../common/errors/app-error.ts';
import { prisma } from '../../database/prisma.ts';
import { createPreviewReadUrl } from '../photography/previews/photo-preview.storage.ts';


const DEFAULT_EXPIRY_DAYS = 7;
const MAX_EXPIRY_DAYS = 14;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function webOrigin() {
  const configured = process.env.WEB_ORIGIN ?? process.env.PUBLIC_WEB_URL ?? 'http://localhost:51734';
  const firstOrigin = configured.split(',')[0]?.trim() || 'http://localhost:51734';
  return firstOrigin.replace(/\/+$/, '');
}

function validateToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    throw new AppError('This gallery link is invalid or unavailable.', 404);
  }
}

export async function createClientGalleryLink(input: {
  actorId: string;
  bookingId: string;
  expiresInDays?: number;
}) {
  const expiresInDays = input.expiresInDays ?? DEFAULT_EXPIRY_DAYS;
  if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > MAX_EXPIRY_DAYS) {
    throw new AppError(`Gallery links must expire between 1 and ${MAX_EXPIRY_DAYS} days.`, 400);
  }

  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      id: true,
      reference: true,
      clientId: true,
      packageNameSnapshot: true,
      package: { select: { includedPhotos: true } },
      client: { select: { firstName: true, lastName: true, email: true } },
      photographySessions: {
        where: { status: 'COMPLETED', photoIntakeStatus: 'SUBMITTED' },
        select: { id: true },
        take: 1,
      },
      photoAssets: {
        where: {
          status: 'AVAILABLE',
          previewStatus: 'READY',
          previewStorageKey: { not: null },
        },
        select: { id: true },
      },
    },
  });

  if (!booking) throw new AppError('Booking not found.', 404);
  if (!booking.package || booking.package.includedPhotos < 1) {
    throw new AppError('This booking package does not include customer photo selection.', 409);
  }
  if (booking.photographySessions.length === 0) {
    throw new AppError('The original-photo submission must be completed before creating a customer gallery.', 409);
  }
  if (booking.photoAssets.length === 0) {
    throw new AppError('There are no ready watermarked previews for this booking yet.', 409);
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    // A newly issued link replaces previous active links for the same booking.
    await tx.clientGalleryLink.updateMany({
      where: {
        bookingId: booking.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    const link = await tx.clientGalleryLink.create({
      data: {
        bookingId: booking.id,
        clientId: booking.clientId,
        createdById: input.actorId,
        tokenHash,
        selectionLimit: booking.package!.includedPhotos,
        expiresAt,
      },
      select: {
        id: true,
        selectionLimit: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'CLIENT_GALLERY.CREATED',
        entityType: 'CLIENT_GALLERY_LINK',
        entityId: link.id,
        metadata: {
          bookingId: booking.id,
          reference: booking.reference,
          selectionLimit: link.selectionLimit,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return link;
  });

  return {
    ...created,
    bookingReference: booking.reference,
    customerName: [booking.client.firstName, booking.client.lastName].filter(Boolean).join(' '),
    customerEmail: booking.client.email,
    url: `${webOrigin()}/gallery/${token}`,
  };
}

export async function listClientGalleryLinks(bookingId: string) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { id: true } });
  if (!booking) throw new AppError('Booking not found.', 404);

  return prisma.clientGalleryLink.findMany({
    where: { bookingId },
    select: {
      id: true,
      selectionLimit: true,
      expiresAt: true,
      revokedAt: true,
      lastAccessedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function revokeClientGalleryLink(input: { actorId: string; galleryId: string }) {
  const link = await prisma.clientGalleryLink.findUnique({
    where: { id: input.galleryId },
    select: { id: true, bookingId: true, revokedAt: true },
  });
  if (!link) throw new AppError('Gallery link not found.', 404);
  if (link.revokedAt) return { id: link.id, revokedAt: link.revokedAt, alreadyRevoked: true };

  const revokedAt = new Date();
  await prisma.$transaction([
    prisma.clientGalleryLink.update({
      where: { id: link.id },
      data: { revokedAt },
      select: { id: true },
    }),
    prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'CLIENT_GALLERY.REVOKED',
        entityType: 'CLIENT_GALLERY_LINK',
        entityId: link.id,
        metadata: { bookingId: link.bookingId },
      },
    }),
  ]);

  return { id: link.id, revokedAt, alreadyRevoked: false };
}

async function findActiveGallery(token: string) {
  validateToken(token);
  const link = await prisma.clientGalleryLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      bookingId: true,
      clientId: true,
      selectionLimit: true,
      expiresAt: true,
      revokedAt: true,
      client: { select: { firstName: true, lastName: true } },
      booking: {
        select: {
          reference: true,
          packageNameSnapshot: true,
          photoAssets: {
            where: {
              status: 'AVAILABLE',
              previewStatus: 'READY',
              previewStorageKey: { not: null },
            },
            select: {
              id: true,
              originalFileName: true,
              width: true,
              height: true,
              previewStorageKey: true,
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
    },
  });

  if (!link || link.revokedAt || link.expiresAt <= new Date()) {
    throw new AppError('This gallery link has expired or is no longer available.', 404);
  }
  return link;
}

export async function getPublicClientGallery(token: string) {
  const link = await findActiveGallery(token);

  const selections = await prisma.photoSelection.findMany({
    where: {
      bookingId: link.bookingId,
      clientId: link.clientId,
      status: { in: ['SELECTED', 'ASSIGNED'] },
    },
    select: { photoAssetId: true, status: true },
  });

  const selectionByPhoto = new Map(selections.map((item) => [item.photoAssetId, item.status]));
  const photos = await Promise.all(link.booking.photoAssets.map(async (photo) => ({
    id: photo.id,
    originalFileName: photo.originalFileName,
    width: photo.width,
    height: photo.height,
    previewUrl: photo.previewStorageKey ? await createPreviewReadUrl(photo.previewStorageKey) : null,
    selected: selectionByPhoto.has(photo.id),
    locked: selectionByPhoto.get(photo.id) === 'ASSIGNED',
  })));

  await prisma.clientGalleryLink.update({
    where: { id: link.id },
    data: { lastAccessedAt: new Date() },
  }).catch(() => undefined);

  return {
    bookingReference: link.booking.reference,
    packageName: link.booking.packageNameSnapshot,
    customerName: [link.client.firstName, link.client.lastName].filter(Boolean).join(' '),
    selectionLimit: link.selectionLimit,
    selectedCount: selections.length,
    expiresAt: link.expiresAt,
    photos,
  };
}

export async function savePublicClientGallerySelections(input: {
  token: string;
  photoAssetIds: string[];
}) {
  const link = await findActiveGallery(input.token);
  const requestedIds = [...new Set(input.photoAssetIds)];

  const existingSelections = await prisma.photoSelection.findMany({
    where: {
      bookingId: link.bookingId,
      clientId: link.clientId,
      status: { in: ['SELECTED', 'ASSIGNED'] },
    },
    select: { photoAssetId: true, status: true },
  });
  const assignedIds = existingSelections
    .filter((selection) => selection.status === 'ASSIGNED')
    .map((selection) => selection.photoAssetId);
  const assignedSet = new Set(assignedIds);
  const targetIds = [...new Set([...requestedIds, ...assignedIds])];

  if (targetIds.length > link.selectionLimit) {
    throw new AppError(`You can select up to ${link.selectionLimit} photographs for this package.`, 409);
  }

  if (requestedIds.length > 0) {
    const validAssets = await prisma.photoAsset.findMany({
      where: {
        id: { in: requestedIds },
        bookingId: link.bookingId,
        status: 'AVAILABLE',
        previewStatus: 'READY',
        previewStorageKey: { not: null },
      },
      select: { id: true },
    });
    if (validAssets.length !== requestedIds.length) {
      throw new AppError('One or more selected photographs are unavailable. Refresh the gallery and try again.', 400);
    }
  }

  await prisma.$transaction(async (tx) => {
    const now = new Date();

    // Mark removed selections instead of deleting them, preserving a useful selection history.
    if (targetIds.length > 0) {
      await tx.photoSelection.updateMany({
        where: {
          bookingId: link.bookingId,
          clientId: link.clientId,
          status: 'SELECTED',
          photoAssetId: { notIn: targetIds },
        },
        data: { status: 'REMOVED' },
      });
    } else {
      await tx.photoSelection.updateMany({
        where: { bookingId: link.bookingId, clientId: link.clientId, status: 'SELECTED' },
        data: { status: 'REMOVED' },
      });
    }

    for (const photoAssetId of requestedIds) {
      if (assignedSet.has(photoAssetId)) continue;
      await tx.photoSelection.upsert({
        where: {
          bookingId_photoAssetId: {
            bookingId: link.bookingId,
            photoAssetId,
          },
        },
        update: { status: 'SELECTED', selectedAt: now },
        create: {
          bookingId: link.bookingId,
          clientId: link.clientId,
          photoAssetId,
          status: 'SELECTED',
          selectedAt: now,
        },
      });
    }
  });

  return {
    selectedIds: targetIds,
    selectedCount: targetIds.length,
    selectionLimit: link.selectionLimit,
  };
}
