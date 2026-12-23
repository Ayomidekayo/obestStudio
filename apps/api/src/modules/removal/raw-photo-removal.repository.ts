import { AppError } from "../../common/errors/app-error.ts";
import { prisma } from "../../database/prisma.ts";


function permissionCodesFor(roles: Array<{
  role: {
    isActive: boolean;
    permissions: Array<{ permission: { code: string } }>;
  };
}>) {
  return new Set(
    roles
      .filter(({ role }) => role.isActive)
      .flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
  );
}

/**
 * Archives one original before a cameraman submits the batch.
 * The original is retained in the database as an ARCHIVED record so audit and
 * relation history remain intact. Only the private Cloudinary objects are
 * physically deleted by the service after this transaction commits.
 */
export async function archiveRawPhotoForRemoval(input: {
  actorId: string;
  sessionId: string;
  photoAssetId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: input.actorId },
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
    });

    const session = await tx.photographySession.findUnique({
      where: { id: input.sessionId },
      select: {
        id: true,
        bookingId: true,
        photographerId: true,
        status: true,
        photoIntakeStatus: true,
      },
    });

    if (!session) throw new AppError('Photography session not found.', 404);
    if (!actor || actor.status !== 'ACTIVE') {
      throw new AppError('You are not authorised to remove photographs from this session.', 403);
    }

    const permissions = permissionCodesFor(actor.roles);
    const isManager = permissions.has('sessions.manage');
    const isAssignedPhotographer =
      session.photographerId === input.actorId &&
      permissions.has('sessions.update_own') &&
      permissions.has('photos.raw.upload');

    if (!isManager && !isAssignedPhotographer) {
      throw new AppError('Only the assigned photographer or an authorised manager can remove these photographs.', 403);
    }

    // The batch is editable only while the photographer is still working in it.
    if (session.status !== 'IN_PROGRESS' || session.photoIntakeStatus === 'SUBMITTED') {
      throw new AppError('Photographs can only be removed before the original-photo batch is submitted.', 409);
    }

    const asset = await tx.photoAsset.findFirst({
      where: {
        id: input.photoAssetId,
        sessionId: session.id,
        bookingId: session.bookingId,
        status: 'AVAILABLE',
      },
      select: {
        id: true,
        originalFileName: true,
        storageKey: true,
        previewStorageKey: true,
      },
    });

    if (!asset) throw new AppError('This photograph is no longer available in the upload batch.', 404);

    const [selectionCount, editingItemCount] = await Promise.all([
      tx.photoSelection.count({ where: { photoAssetId: asset.id } }),
      tx.editingTaskItem.count({ where: { photoAssetId: asset.id } }),
    ]);

    if (selectionCount > 0 || editingItemCount > 0) {
      throw new AppError('This photograph has already entered the customer-selection or editing workflow and cannot be removed here.', 409);
    }

    await tx.photoAsset.update({
      where: { id: asset.id },
      data: { status: 'ARCHIVED' },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTOGRAPHY_RAW_PHOTO.REMOVED_BEFORE_SUBMISSION',
        entityType: 'PHOTO_ASSET',
        entityId: asset.id,
        metadata: {
          sessionId: session.id,
          bookingId: session.bookingId,
          originalFileName: asset.originalFileName,
          reason: 'Removed by staff before photo-intake submission.',
        },
      },
    });

    // These keys are returned only to the API service for private storage cleanup.
    // They must never be included in the HTTP response.
    return asset;
  });
}
