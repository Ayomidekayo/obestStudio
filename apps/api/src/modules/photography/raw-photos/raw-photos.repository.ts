import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { prisma } from '../../../database/prisma.js';
import type { CreateRawPhotoUploadIntentInput } from './raw-photos.schema.js';

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.heic', '.heif', '.avif',
  '.cr2', '.cr3', '.nef', '.nrw', '.arw', '.srf', '.sr2', '.dng', '.raf',
  '.orf', '.rw2', '.pef', '.3fr', '.fff', '.iiq', '.kdc', '.mos', '.mrw',
  '.rwl', '.x3f', '.srw',
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/tiff', 'image/heic',
  'image/heif', 'image/avif', 'application/octet-stream', 'binary/octet-stream',
]);

function safeFileName(value: string) {
  return value
    .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180) || 'photograph';
}

type RoleWithPermissions = {
  role: {
    isActive: boolean;
    permissions: Array<{ permission: { code: string } }>;
  };
};

function permissionCodesFor(roles: RoleWithPermissions[]) {
  return new Set(
    roles
      .filter(({ role }) => role.isActive)
      .flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
  );
}

async function findActorAndSession(actorId: string, sessionId: string) {
  const [actor, session] = await Promise.all([
    prisma.user.findUnique({
      where: { id: actorId },
      select: {
        status: true,
        roles: {
          select: {
            role: {
              select: {
                isActive: true,
                permissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    }),
    prisma.photographySession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        bookingId: true,
        photographerId: true,
        status: true,
      },
    }),
  ]);

  return { actor, session };
}

/** Permission check for uploading/completing originals. */
async function authorisedSession(actorId: string, sessionId: string) {
  const { actor, session } = await findActorAndSession(actorId, sessionId);

  if (!session) return { kind: 'SESSION_NOT_FOUND' as const };
  if (!actor || actor.status !== 'ACTIVE') return { kind: 'FORBIDDEN' as const };

  const permissions = permissionCodesFor(actor.roles);
  const canUpload = permissions.has('photos.raw.upload') && (
    (session.photographerId === actorId && permissions.has('sessions.update_own')) ||
    permissions.has('sessions.manage')
  );

  if (!canUpload) return { kind: 'FORBIDDEN' as const };
  if (session.status !== 'IN_PROGRESS' && session.status !== 'COMPLETED') {
    return { kind: 'SESSION_NOT_READY' as const };
  }

  return { kind: 'OK' as const, session };
}

/**
 * Read permission is intentionally separate from upload permission.
 * A secretary with sessions.manage may inspect watermarked previews without
 * being granted photos.raw.upload.
 */
async function authorisedSessionForPhotoViewing(
  actorId: string,
  sessionId: string,
) {
  const { actor, session } = await findActorAndSession(actorId, sessionId);

  if (!session) return { kind: 'SESSION_NOT_FOUND' as const };
  if (!actor || actor.status !== 'ACTIVE') return { kind: 'FORBIDDEN' as const };

  const permissions = permissionCodesFor(actor.roles);
  const canManage = permissions.has('sessions.manage');
  const canViewOwn =
    session.photographerId === actorId &&
    permissions.has('sessions.update_own') &&
    permissions.has('photos.raw.upload');

  if (!canManage && !canViewOwn) {
    return { kind: 'FORBIDDEN' as const };
  }

  return { kind: 'OK' as const, session };
}

export async function createRawPhotoUploadIntentRecord(input: {
  actorId: string;
  sessionId: string;
  data: CreateRawPhotoUploadIntentInput;
}) {
  const access = await authorisedSession(input.actorId, input.sessionId);
  if (access.kind !== 'OK') return access;

  const extension = extname(input.data.fileName).toLowerCase();
  const mimeType = input.data.mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
  const acceptableMime = ALLOWED_MIME_TYPES.has(mimeType) || mimeType.startsWith('image/');

  if (!ALLOWED_EXTENSIONS.has(extension) || !acceptableMime) {
    return { kind: 'UNSUPPORTED_FILE' as const };
  }

  const originalFileName = safeFileName(input.data.fileName);
  const intentId = randomUUID();
  const randomObjectName = randomUUID();
  const storageKey = `obest-photo-studio/sessions/raw/${access.session.bookingId}/${access.session.id}/${randomObjectName}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  const intent = await prisma.photoUploadIntent.create({
    data: {
      id: intentId,
      sessionId: access.session.id,
      bookingId: access.session.bookingId,
      uploadedById: input.actorId,
      originalFileName,
      storageKey,
      mimeType,
      sizeBytes: input.data.sizeBytes,
      expiresAt,
    },
    select: {
      id: true,
      bookingId: true,
      originalFileName: true,
      mimeType: true,
      sizeBytes: true,
      expiresAt: true,
      storageKey: true,
      finalStorageKey: true,
    },
  });

  return { kind: 'OK' as const, intent };
}

export async function findRawPhotoUploadIntent(input: {
  actorId: string;
  intentId: string;
}) {
  const intent = await prisma.photoUploadIntent.findFirst({
    where: { id: input.intentId, uploadedById: input.actorId },
    select: {
      id: true,
      sessionId: true,
      bookingId: true,
      uploadedById: true,
      storageKey: true,
      finalStorageKey: true,
      originalFileName: true,
      mimeType: true,
      sizeBytes: true,
      expiresAt: true,
      completedAt: true,
    },
  });

  if (!intent) return { kind: 'INTENT_NOT_FOUND' as const };

  const access = await authorisedSession(input.actorId, intent.sessionId);
  if (access.kind !== 'OK') return access;

  if (intent.completedAt) {
    const existing = intent.finalStorageKey
      ? await prisma.photoAsset.findUnique({
          where: { storageKey: intent.finalStorageKey },
          select: {
            id: true,
            originalFileName: true,
            mimeType: true,
            sizeBytes: true,
            width: true,
            height: true,
            createdAt: true,
          },
        })
      : null;

    return existing
      ? { kind: 'ALREADY_COMPLETED' as const, asset: existing }
      : { kind: 'INTENT_NOT_FOUND' as const };
  }

  return { kind: 'OK' as const, intent };
}

export async function completeRawPhotoUploadRecord(input: {
  actorId: string;
  intent: {
    id: string;
    sessionId: string;
    bookingId: string;
    uploadedById: string;
    storageKey: string;
    finalStorageKey: string;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
  };
  metadata: { ipAddress?: string; userAgent?: string };
}) {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.photoUploadIntent.findFirst({
        where: { id: input.intent.id, uploadedById: input.actorId },
        select: { id: true, completedAt: true, finalStorageKey: true },
      });

      if (!current) return { kind: 'INTENT_NOT_FOUND' as const };

      if (current.completedAt) {
        const existing = current.finalStorageKey
          ? await tx.photoAsset.findUnique({
              where: { storageKey: current.finalStorageKey },
              select: {
                id: true,
                originalFileName: true,
                mimeType: true,
                sizeBytes: true,
                width: true,
                height: true,
                createdAt: true,
              },
            })
          : null;

        return existing
          ? { kind: 'OK' as const, asset: existing, alreadyCompleted: true }
          : { kind: 'INTENT_NOT_FOUND' as const };
      }

      // Serialize completion against batch submission. A session that has
      // already been submitted cannot receive any additional original assets.
      const sessionLock = await tx.photographySession.updateMany({
        where: {
          id: input.intent.sessionId,
          status: 'IN_PROGRESS',
        },
        data: { updatedAt: new Date() },
      });

      if (sessionLock.count === 0) {
        return { kind: 'SESSION_NOT_READY' as const };
      }

      const asset = await tx.photoAsset.create({
        data: {
          bookingId: input.intent.bookingId,
          sessionId: input.intent.sessionId,
          uploadedById: input.actorId,
          originalFileName: input.intent.originalFileName,
          storageKey: input.intent.finalStorageKey,
          mimeType: input.intent.mimeType,
          sizeBytes: input.intent.sizeBytes,
          status: 'AVAILABLE',
        },
        select: {
          id: true,
          originalFileName: true,
          mimeType: true,
          sizeBytes: true,
          width: true,
          height: true,
          createdAt: true,
        },
      });

      await tx.photoUploadIntent.update({
        where: { id: current.id },
        data: {
          finalStorageKey: input.intent.finalStorageKey,
          completedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          action: 'PHOTOGRAPHY_RAW_PHOTO.UPLOADED',
          entityType: 'PHOTO_ASSET',
          entityId: asset.id,
          metadata: {
            sessionId: input.intent.sessionId,
            bookingId: input.intent.bookingId,
            fileName: input.intent.originalFileName,
            mimeType: input.intent.mimeType,
            sizeBytes: input.intent.sizeBytes,
          },
          ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
          ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
        },
      });

      return { kind: 'OK' as const, asset, alreadyCompleted: false };
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      const existing = await prisma.photoAsset.findUnique({
        where: { storageKey: input.intent.finalStorageKey },
        select: {
          id: true,
          originalFileName: true,
          mimeType: true,
          sizeBytes: true,
          width: true,
          height: true,
          createdAt: true,
        },
      });

      if (existing) {
        return { kind: 'OK' as const, asset: existing, alreadyCompleted: true };
      }
    }

    throw error;
  }
}

export async function listRawPhotoAssets(actorId: string, sessionId: string) {
  const access = await authorisedSessionForPhotoViewing(actorId, sessionId);
  if (access.kind !== 'OK') return access;

  const assets = await prisma.photoAsset.findMany({
    where: { sessionId, status: 'AVAILABLE' },
    select: {
      id: true,
      originalFileName: true,
      mimeType: true,
      sizeBytes: true,
      width: true,
      height: true,
      previewStorageKey: true,
      previewStatus: true,
      createdAt: true,
      uploadedBy: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return { kind: 'OK' as const, assets };
}

export async function submitRawPhotoBatchRecord(input: {
  actorId: string;
  sessionId: string;
  metadata: {
    ipAddress?: string;
    userAgent?: string;
  };
}) {
  const access = await authorisedSession(input.actorId, input.sessionId);
  if (access.kind !== 'OK') return access;

  return prisma.$transaction(async (tx) => {
    // This conditional update serializes submission against upload completion.
    const locked = await tx.photographySession.updateMany({
      where: {
        id: input.sessionId,
        status: 'IN_PROGRESS',
      },
      data: { updatedAt: new Date() },
    });

    if (locked.count === 0) {
      const existing = await tx.photographySession.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          bookingId: true,
          status: true,
          startedAt: true,
          completedAt: true,
          photoUploadSubmittedAt: true,
          actualDurationSeconds: true,
          photoIntakeStatus: true,
        },
      });

      if (!existing) return { kind: 'SESSION_NOT_FOUND' as const };

      if (
        existing.status === 'COMPLETED' &&
        existing.photoIntakeStatus === 'SUBMITTED' &&
        existing.completedAt &&
        existing.photoUploadSubmittedAt
      ) {
        const photoCount = await tx.photoAsset.count({
          where: { sessionId: input.sessionId, status: 'AVAILABLE' },
        });

        return {
          kind: 'OK' as const,
          alreadySubmitted: true,
          submission: {
            sessionId: existing.id,
            bookingId: existing.bookingId,
            status: existing.status,
            photoCount,
            startedAt: existing.startedAt,
            completedAt: existing.completedAt,
            photoUploadSubmittedAt: existing.photoUploadSubmittedAt,
            actualDurationSeconds: existing.actualDurationSeconds,
          },
        };
      }

      return { kind: 'SESSION_NOT_READY' as const };
    }

    const session = await tx.photographySession.findUnique({
      where: { id: input.sessionId },
      select: {
        id: true,
        bookingId: true,
        startedAt: true,
      },
    });

    if (!session) return { kind: 'SESSION_NOT_FOUND' as const };
    if (!session.startedAt) return { kind: 'SESSION_NOT_STARTED' as const };

    const photoCount = await tx.photoAsset.count({
      where: { sessionId: input.sessionId, status: 'AVAILABLE' },
    });

    if (photoCount === 0) return { kind: 'NO_PHOTOS' as const };

    const submittedAt = new Date();
    const actualDurationSeconds = Math.max(
      0,
      Math.floor((submittedAt.getTime() - session.startedAt.getTime()) / 1000),
    );

    const updated = await tx.photographySession.update({
      where: { id: input.sessionId },
      data: {
        status: 'COMPLETED',
        photoIntakeStatus: 'SUBMITTED',
        photoUploadSubmittedAt: submittedAt,
        shootCompletedAt: submittedAt,
        completedAt: submittedAt,
        actualDurationSeconds,
      },
      select: {
        id: true,
        bookingId: true,
        status: true,
        startedAt: true,
        completedAt: true,
        photoUploadSubmittedAt: true,
        actualDurationSeconds: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTOGRAPHY_RAW_PHOTO.BATCH_SUBMITTED',
        entityType: 'PHOTOGRAPHY_SESSION',
        entityId: session.id,
        metadata: {
          bookingId: session.bookingId,
          photoCount,
          actualDurationSeconds,
          submittedAt: submittedAt.toISOString(),
        },
        ...(input.metadata.ipAddress ? { ipAddress: input.metadata.ipAddress } : {}),
        ...(input.metadata.userAgent ? { userAgent: input.metadata.userAgent } : {}),
      },
    });

    return {
      kind: 'OK' as const,
      alreadySubmitted: false,
      submission: {
        sessionId: updated.id,
        bookingId: updated.bookingId,
        status: updated.status,
        photoCount,
        startedAt: updated.startedAt,
        completedAt: updated.completedAt,
        photoUploadSubmittedAt: updated.photoUploadSubmittedAt,
        actualDurationSeconds: updated.actualDurationSeconds,
      },
    };
  });
}
