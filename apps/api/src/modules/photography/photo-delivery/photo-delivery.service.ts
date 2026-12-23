import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error.ts';
import { prisma } from '../../../database/prisma.ts';
import {
  createCloudinaryEditedPhotoDownloadUrl,
  createCloudinaryEditedPhotoReadUrl,
} from '../raw-photos/raw-photos.storage.js';

const DEFAULT_EXPIRY_DAYS = 14;
const MAX_EXPIRY_DAYS = 30;
const DELIVERABLE_TASK_STATUSES = ['APPROVED', 'LOCKED', 'READY_FOR_DELIVERY'] as const;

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
    throw new AppError('This delivery link is invalid or unavailable.', 404);
  }
}

function deliverableItemsFromTasks(tasks: Array<{
  items: Array<{
    id: string;
    photoAssetId: string;
    photoAsset: { originalFileName: string };
    revisions: Array<{
      id: string;
      originalFileName: string;
      mimeType: string;
      sizeBytes: number;
      createdAt: Date;
    }>;
  }>;
}>) {
  const byPhoto = new Map<string, {
    taskItemId: string;
    photoAssetId: string;
    revisionId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: Date;
  }>();

  for (const task of tasks) {
    for (const item of task.items) {
      const revision = item.revisions[0];
      if (!revision) continue;
      const candidate = {
        taskItemId: item.id,
        photoAssetId: item.photoAssetId,
        revisionId: revision.id,
        fileName: revision.originalFileName || item.photoAsset.originalFileName,
        mimeType: revision.mimeType,
        sizeBytes: revision.sizeBytes,
        createdAt: revision.createdAt,
      };
      const previous = byPhoto.get(item.photoAssetId);
      if (!previous || candidate.createdAt > previous.createdAt) {
        byPhoto.set(item.photoAssetId, candidate);
      }
    }
  }

  return [...byPhoto.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

async function findApprovedDeliveryItems(bookingId: string) {
  const tasks = await prisma.editingTask.findMany({
    where: {
      bookingId,
      status: { in: [...DELIVERABLE_TASK_STATUSES] },
    },
    select: {
      items: {
        where: { status: 'APPROVED' },
        select: {
          id: true,
          photoAssetId: true,
          photoAsset: { select: { originalFileName: true } },
          revisions: {
            where: { isCurrent: true },
            select: {
              id: true,
              originalFileName: true,
              mimeType: true,
              sizeBytes: true,
              createdAt: true,
            },
            orderBy: { version: 'desc' },
            take: 1,
          },
        },
      },
    },
  });

  return deliverableItemsFromTasks(tasks);
}

/**
 * Returns bookings with at least one Secretary-approved, current edited revision.
 * The response includes no private storage identifiers.
 */
export async function listEligiblePhotoDeliveryBookings() {
  const bookings = await prisma.booking.findMany({
    where: {
      editingTasks: {
        some: {
          status: { in: [...DELIVERABLE_TASK_STATUSES] },
          items: {
            some: {
              status: 'APPROVED',
              revisions: { some: { isCurrent: true } },
            },
          },
        },
      },
    },
    select: {
      id: true,
      reference: true,
      packageNameSnapshot: true,
      client: { select: { firstName: true, lastName: true, email: true } },
      editingTasks: {
        where: { status: { in: [...DELIVERABLE_TASK_STATUSES] } },
        select: {
          items: {
            where: { status: 'APPROVED' },
            select: {
              photoAssetId: true,
              revisions: {
                where: { isCurrent: true },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      },
      photoDeliveryLinks: {
        select: {
          id: true,
          expiresAt: true,
          revokedAt: true,
          lastAccessedAt: true,
          createdAt: true,
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 3,
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 150,
  });

  return bookings.map((booking) => {
    const approvedPhotoIds = new Set<string>();
    for (const task of booking.editingTasks) {
      for (const item of task.items) {
        if (item.revisions.length > 0) approvedPhotoIds.add(item.photoAssetId);
      }
    }
    return {
      id: booking.id,
      reference: booking.reference,
      packageName: booking.packageNameSnapshot,
      customer: booking.client,
      approvedPhotoCount: approvedPhotoIds.size,
      links: booking.photoDeliveryLinks.map((link) => ({
        id: link.id,
        expiresAt: link.expiresAt,
        revokedAt: link.revokedAt,
        lastAccessedAt: link.lastAccessedAt,
        createdAt: link.createdAt,
        photoCount: link._count.items,
      })),
    };
  }).filter((booking) => booking.approvedPhotoCount > 0);
}

export async function createPhotoDeliveryLink(input: {
  actorId: string;
  bookingId: string;
  expiresInDays?: number;
}) {
  const expiresInDays = input.expiresInDays ?? DEFAULT_EXPIRY_DAYS;
  if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > MAX_EXPIRY_DAYS) {
    throw new AppError(`Delivery links must expire between 1 and ${MAX_EXPIRY_DAYS} days.`, 400);
  }

  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      id: true,
      reference: true,
      clientId: true,
      packageNameSnapshot: true,
      client: { select: { firstName: true, lastName: true, email: true } },
    },
  });
  if (!booking) throw new AppError('Booking not found.', 404);

  const approvedItems = await findApprovedDeliveryItems(booking.id);
  if (approvedItems.length === 0) {
    throw new AppError('There are no Secretary-approved edited photographs ready for delivery.', 409);
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    // Re-check approval inside the transaction so a task returned for revision
    // cannot be delivered due to a race between the initial read and link creation.
    const stillApproved = await tx.editingTaskItem.findMany({
      where: {
        id: { in: approvedItems.map((item) => item.taskItemId) },
        status: 'APPROVED',
        task: {
          is: {
            bookingId: booking.id,
            status: { in: [...DELIVERABLE_TASK_STATUSES] },
          },
        },
      },
      select: {
        id: true,
        revisions: {
          where: { isCurrent: true },
          select: { id: true },
        },
      },
    });
    const approvedRevisionByItem = new Map<string, Set<string>>(
      stillApproved.map((item) => [item.id, new Set(item.revisions.map((revision) => revision.id))] as const),
    );
    const allStillApproved = approvedItems.every((item) =>
      approvedRevisionByItem.get(item.taskItemId)?.has(item.revisionId),
    );
    if (!allStillApproved) {
      throw new AppError('One or more photographs changed review status. Refresh the delivery queue and try again.', 409);
    }

    // A new delivery link replaces the previous active link for this booking.
    await tx.photoDeliveryLink.updateMany({
      where: {
        bookingId: booking.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    const link = await tx.photoDeliveryLink.create({
      data: {
        bookingId: booking.id,
        clientId: booking.clientId,
        createdById: input.actorId,
        tokenHash,
        expiresAt,
        items: {
          create: approvedItems.map((item, index) => ({
            revisionId: item.revisionId,
            fileNameSnapshot: item.fileName,
            mimeTypeSnapshot: item.mimeType,
            sizeBytesSnapshot: item.sizeBytes,
            sortOrder: index,
          })),
        },
      },
      select: {
        id: true,
        expiresAt: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTO_DELIVERY.CREATED',
        entityType: 'PHOTO_DELIVERY_LINK',
        entityId: link.id,
        metadata: {
          bookingId: booking.id,
          bookingReference: booking.reference,
          photoCount: link._count.items,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return link;
  }, { isolationLevel: 'Serializable' });

  return {
    id: created.id,
    bookingId: booking.id,
    bookingReference: booking.reference,
    packageName: booking.packageNameSnapshot,
    customerName: [booking.client.firstName, booking.client.lastName].filter(Boolean).join(' '),
    customerEmail: booking.client.email,
    photoCount: created._count.items,
    expiresAt: created.expiresAt,
    createdAt: created.createdAt,
    url: `${webOrigin()}/delivery/${token}`,
  };
}

export async function listPhotoDeliveryLinks(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true },
  });
  if (!booking) throw new AppError('Booking not found.', 404);

  return prisma.photoDeliveryLink.findMany({
    where: { bookingId },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      lastAccessedAt: true,
      createdAt: true,
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  }).then((links) => links.map((link) => ({
    id: link.id,
    expiresAt: link.expiresAt,
    revokedAt: link.revokedAt,
    lastAccessedAt: link.lastAccessedAt,
    createdAt: link.createdAt,
    photoCount: link._count.items,
  })));
}

export async function revokePhotoDeliveryLink(input: { actorId: string; deliveryId: string }) {
  const link = await prisma.photoDeliveryLink.findUnique({
    where: { id: input.deliveryId },
    select: { id: true, bookingId: true, revokedAt: true },
  });
  if (!link) throw new AppError('Delivery link not found.', 404);
  if (link.revokedAt) return { id: link.id, revokedAt: link.revokedAt, alreadyRevoked: true };

  const revokedAt = new Date();
  await prisma.$transaction([
    prisma.photoDeliveryLink.update({
      where: { id: link.id },
      data: { revokedAt },
      select: { id: true },
    }),
    prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTO_DELIVERY.REVOKED',
        entityType: 'PHOTO_DELIVERY_LINK',
        entityId: link.id,
        metadata: { bookingId: link.bookingId },
      },
    }),
  ]);

  return { id: link.id, revokedAt, alreadyRevoked: false };
}

async function findActiveDelivery(token: string) {
  validateToken(token);
  const link = await prisma.photoDeliveryLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      bookingId: true,
      expiresAt: true,
      revokedAt: true,
      client: { select: { firstName: true, lastName: true } },
      booking: {
        select: {
          reference: true,
          packageNameSnapshot: true,
        },
      },
    },
  });

  if (!link || link.revokedAt || link.expiresAt <= new Date()) {
    throw new AppError('This delivery link has expired or is no longer available.', 404);
  }
  return link;
}

export async function getPublicPhotoDelivery(token: string) {
  const link = await findActiveDelivery(token);
  const deliveryItems = await prisma.photoDeliveryItem.findMany({
    where: { deliveryId: link.id },
    select: {
      id: true,
      fileNameSnapshot: true,
      mimeTypeSnapshot: true,
      sizeBytesSnapshot: true,
      sortOrder: true,
      revision: {
        select: {
          id: true,
          storageKey: true,
          originalFileName: true,
        },
      },
    },
    orderBy: { sortOrder: 'asc' },
  });

  const photos = await Promise.all(deliveryItems.map(async (item) => {
    const signed = createCloudinaryEditedPhotoReadUrl({
      storageKey: item.revision.storageKey,
      originalFileName: item.revision.originalFileName,
    });
    return {
      id: item.id,
      fileName: item.fileNameSnapshot,
      mimeType: item.mimeTypeSnapshot,
      sizeBytes: item.sizeBytesSnapshot,
      previewUrl: signed.readUrl,
      previewExpiresAt: signed.expiresAt,
    };
  }));

  await prisma.photoDeliveryLink.update({
    where: { id: link.id },
    data: { lastAccessedAt: new Date() },
  }).catch(() => undefined);

  return {
    bookingReference: link.booking.reference,
    packageName: link.booking.packageNameSnapshot,
    customerName: [link.client.firstName, link.client.lastName].filter(Boolean).join(' '),
    expiresAt: link.expiresAt,
    photoCount: photos.length,
    photos,
  };
}

export async function createPublicPhotoDeliveryDownload(input: {
  token: string;
  deliveryItemId: string;
}) {
  const link = await findActiveDelivery(input.token);
  const item = await prisma.photoDeliveryItem.findFirst({
    where: { id: input.deliveryItemId, deliveryId: link.id },
    select: {
      id: true,
      fileNameSnapshot: true,
      revision: {
        select: {
          storageKey: true,
          originalFileName: true,
        },
      },
    },
  });
  if (!item) throw new AppError('This photograph is not part of the delivery gallery.', 404);

  const signed = createCloudinaryEditedPhotoDownloadUrl({
    storageKey: item.revision.storageKey,
    originalFileName: item.revision.originalFileName,
  });

  await prisma.photoDeliveryItem.update({
    where: { id: item.id },
    data: {
      downloadRequests: { increment: 1 },
      lastDownloadRequestedAt: new Date(),
    },
  });

  return {
    id: item.id,
    fileName: item.fileNameSnapshot,
    downloadUrl: signed.downloadUrl,
    expiresAt: signed.expiresAt,
  };
}
