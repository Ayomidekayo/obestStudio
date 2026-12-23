import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../../database/prisma.js';
import type { CreateGalleryLinkInput, UpdateGallerySelectionsInput } from './client-gallery.schema.js';

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createClientGalleryLinkRecord(input: {
  actorId: string;
  bookingId: string;
  data: CreateGalleryLinkInput;
}) {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      id: true,
      reference: true,
      clientId: true,
      status: true,
      package: { select: { includedPhotos: true } },
      client: { select: { firstName: true, lastName: true } },
    },
  });

  if (!booking) return { kind: 'BOOKING_NOT_FOUND' as const };
  if (booking.status === 'CANCELLED') return { kind: 'BOOKING_CANCELLED' as const };
  if (!booking.package || booking.package.includedPhotos < 1) {
    return { kind: 'PACKAGE_HAS_NO_INCLUDED_PHOTOS' as const };
  }

  const availablePreviewCount = await prisma.photoAsset.count({
    where: {
      bookingId: booking.id,
      status: 'AVAILABLE',
      previewStatus: 'READY',
      previewStorageKey: { not: null },
    },
  });
  if (!availablePreviewCount) return { kind: 'NO_READY_PREVIEWS' as const };

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + input.data.expiresInDays * 24 * 60 * 60 * 1000);
  const record = await prisma.clientGalleryLink.create({
    data: {
      bookingId: booking.id,
      clientId: booking.clientId,
      createdById: input.actorId,
      tokenHash: hashToken(token),
      selectionLimit: booking.package.includedPhotos,
      expiresAt,
    },
    select: { id: true, selectionLimit: true, expiresAt: true, createdAt: true },
  });

  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: 'CLIENT_GALLERY.LINK_CREATED',
      entityType: 'CLIENT_GALLERY_LINK',
      entityId: record.id,
      metadata: {
        bookingId: booking.id,
        bookingReference: booking.reference,
        selectionLimit: record.selectionLimit,
        expiresAt: record.expiresAt.toISOString(),
      },
    },
  });

  return {
    kind: 'OK' as const,
    link: record,
    token,
    booking: {
      reference: booking.reference,
      clientName: [booking.client.firstName, booking.client.lastName].filter(Boolean).join(' '),
    },
  };
}

export async function listClientGalleryLinks(bookingId: string) {
  const links = await prisma.clientGalleryLink.findMany({
    where: { bookingId },
    select: {
      id: true,
      selectionLimit: true,
      expiresAt: true,
      revokedAt: true,
      lastAccessedAt: true,
      createdAt: true,
      createdBy: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return links;
}

export async function revokeClientGalleryLinkRecord(input: { actorId: string; galleryId: string }) {
  const link = await prisma.clientGalleryLink.findUnique({
    where: { id: input.galleryId },
    select: { id: true, bookingId: true, revokedAt: true },
  });
  if (!link) return { kind: 'GALLERY_NOT_FOUND' as const };
  if (link.revokedAt) return { kind: 'OK' as const, alreadyRevoked: true };

  await prisma.clientGalleryLink.update({
    where: { id: link.id },
    data: { revokedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: 'CLIENT_GALLERY.LINK_REVOKED',
      entityType: 'CLIENT_GALLERY_LINK',
      entityId: link.id,
      metadata: { bookingId: link.bookingId },
    },
  });
  return { kind: 'OK' as const, alreadyRevoked: false };
}

export async function findPublicGallery(token: string) {
  const now = new Date();
  const link = await prisma.clientGalleryLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      bookingId: true,
      clientId: true,
      selectionLimit: true,
      expiresAt: true,
      revokedAt: true,
      booking: { select: { reference: true } },
      client: { select: { firstName: true, lastName: true } },
    },
  });

  if (!link || link.revokedAt || link.expiresAt <= now) return { kind: 'GALLERY_UNAVAILABLE' as const };

  await prisma.clientGalleryLink.update({
    where: { id: link.id },
    data: { lastAccessedAt: now },
  });

  const [assets, selections] = await Promise.all([
    prisma.photoAsset.findMany({
      where: { bookingId: link.bookingId, status: 'AVAILABLE' },
      select: {
        id: true,
        originalFileName: true,
        width: true,
        height: true,
        previewStorageKey: true,
        previewStatus: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.photoSelection.findMany({
      where: { bookingId: link.bookingId, clientId: link.clientId, status: { in: ['SELECTED', 'ASSIGNED'] } },
      select: { photoAssetId: true, status: true },
    }),
  ]);

  return {
    kind: 'OK' as const,
    gallery: {
      id: link.id,
      bookingReference: link.booking.reference,
      clientName: [link.client.firstName, link.client.lastName].filter(Boolean).join(' '),
      selectionLimit: link.selectionLimit,
      expiresAt: link.expiresAt,
      assets,
      selections,
    },
  };
}

export async function savePublicGallerySelections(input: {
  token: string;
  data: UpdateGallerySelectionsInput;
}) {
  const link = await prisma.clientGalleryLink.findUnique({
    where: { tokenHash: hashToken(input.token) },
    select: { id: true, bookingId: true, clientId: true, selectionLimit: true, expiresAt: true, revokedAt: true },
  });
  if (!link || link.revokedAt || link.expiresAt <= new Date()) {
    return { kind: 'GALLERY_UNAVAILABLE' as const };
  }

  const desiredIds = [...new Set(input.data.photoAssetIds)];
  if (desiredIds.length !== input.data.photoAssetIds.length) {
    return { kind: 'INVALID_SELECTION' as const };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const currentLink = await tx.clientGalleryLink.findUnique({
        where: { id: link.id },
        select: { bookingId: true, clientId: true, selectionLimit: true, expiresAt: true, revokedAt: true },
      });
      if (!currentLink || currentLink.revokedAt || currentLink.expiresAt <= new Date()) {
        return { kind: 'GALLERY_UNAVAILABLE' as const };
      }

      const [assigned, eligibleAssets] = await Promise.all([
        tx.photoSelection.findMany({
          where: { bookingId: currentLink.bookingId, clientId: currentLink.clientId, status: 'ASSIGNED' },
          select: { photoAssetId: true },
        }),
        desiredIds.length ? tx.photoAsset.findMany({
          where: {
            id: { in: desiredIds },
            bookingId: currentLink.bookingId,
            status: 'AVAILABLE',
            previewStatus: 'READY',
            previewStorageKey: { not: null },
          },
          select: { id: true },
        }) : Promise.resolve([]),
      ]);

      if (eligibleAssets.length !== desiredIds.length) return { kind: 'INVALID_SELECTION' as const };
      const assignedIds = new Set(assigned.map((item) => item.photoAssetId));
      const newlySelectedIds = desiredIds.filter((id) => !assignedIds.has(id));
      if (newlySelectedIds.length + assignedIds.size > currentLink.selectionLimit) {
        return { kind: 'SELECTION_LIMIT_REACHED' as const, selectionLimit: currentLink.selectionLimit };
      }

      await tx.photoSelection.updateMany({
        where: {
          bookingId: currentLink.bookingId,
          clientId: currentLink.clientId,
          status: 'SELECTED',
          ...(newlySelectedIds.length ? { photoAssetId: { notIn: newlySelectedIds } } : {}),
        },
        data: { status: 'REMOVED' },
      });

      for (const photoAssetId of newlySelectedIds) {
        const existing = await tx.photoSelection.findUnique({
          where: { bookingId_photoAssetId: { bookingId: currentLink.bookingId, photoAssetId } },
          select: { id: true, clientId: true, status: true },
        });
        if (existing) {
          if (existing.clientId !== currentLink.clientId || existing.status === 'ASSIGNED') {
            return { kind: 'INVALID_SELECTION' as const };
          }
          await tx.photoSelection.update({
            where: { id: existing.id },
            data: { status: 'SELECTED', selectedAt: new Date() },
          });
        } else {
          await tx.photoSelection.create({
            data: {
              bookingId: currentLink.bookingId,
              clientId: currentLink.clientId,
              photoAssetId,
              status: 'SELECTED',
            },
          });
        }
      }

      return {
        kind: 'OK' as const,
        selectedPhotoAssetIds: newlySelectedIds,
        assignedPhotoAssetIds: [...assignedIds],
        selectionLimit: currentLink.selectionLimit,
        selectedCount: newlySelectedIds.length + assignedIds.size,
      };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') {
      return { kind: 'SELECTION_CONFLICT' as const };
    }
    throw error;
  }
}
