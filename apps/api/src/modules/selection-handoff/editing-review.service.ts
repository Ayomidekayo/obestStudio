import { AppError } from '../../common/errors/app-error.ts';
import { prisma } from '../../database/prisma.ts';
import { createPreviewReadUrl } from '../photography/previews/photo-preview.storage.ts';
import { createCloudinaryEditedPhotoReadUrl } from '../photography/raw-photos/raw-photos.storage.ts';

const REVIEW_QUEUE_STATUSES = [
  'SUBMITTED_FOR_REVIEW',
  'REVISION_REQUESTED',
  'APPROVED',
  'READY_FOR_DELIVERY',
] as const;

/** Secretary review queue. Private storage keys are never returned to the browser. */
export async function listEditingReviewQueue() {
  const tasks = await prisma.editingTask.findMany({
    where: { status: { in: [...REVIEW_QUEUE_STATUSES] } },
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      dueAt: true,
      assignedAt: true,
      submittedAt: true,
      approvedAt: true,
      booking: {
        select: {
          reference: true,
          packageNameSnapshot: true,
          client: { select: { firstName: true, lastName: true } },
        },
      },
      assignedTo: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
      items: {
        select: {
          id: true,
          status: true,
          revisions: {
            where: { isCurrent: true },
            select: { id: true },
            take: 1,
          },
        },
      },
      reviews: {
        select: { taskItemId: true, decision: true, notes: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: [{ updatedAt: 'desc' }, { assignedAt: 'desc' }],
    take: 150,
  });

  return tasks.map((task) => ({
    id: task.id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    dueAt: task.dueAt,
    assignedAt: task.assignedAt,
    submittedAt: task.submittedAt,
    approvedAt: task.approvedAt,
    booking: task.booking,
    assignedTo: task.assignedTo,
    photoCount: task.items.length,
    editedPhotoCount: task.items.filter((item) => item.revisions.length > 0).length,
    approvedPhotoCount: task.items.filter((item) => item.status === 'APPROVED').length,
    latestReview: task.reviews[0] ?? null,
  }));
}

/**
 * Return the original watermarked proof and a five-minute, authenticated
 * Cloudinary read URL for each current edited revision. No storage IDs escape.
 */
export async function getEditingReviewAssignment(assignmentId: string) {
  const task = await prisma.editingTask.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      bookingId: true,
      title: true,
      instructions: true,
      priority: true,
      status: true,
      dueAt: true,
      assignedAt: true,
      startedAt: true,
      submittedAt: true,
      approvedAt: true,
      booking: {
        select: {
          reference: true,
          packageNameSnapshot: true,
          client: { select: { firstName: true, lastName: true, email: true } },
        },
      },
      assignedTo: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
      assignedBy: {
        select: { id: true, firstName: true, lastName: true },
      },
      items: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          status: true,
          photoAsset: {
            select: {
              id: true,
              originalFileName: true,
              width: true,
              height: true,
              status: true,
              previewStatus: true,
              previewStorageKey: true,
            },
          },
          revisions: {
            where: { isCurrent: true },
            select: {
              id: true,
              version: true,
              originalFileName: true,
              storageKey: true,
              mimeType: true,
              sizeBytes: true,
              notes: true,
              createdAt: true,
            },
            take: 1,
          },
        },
      },
      reviews: {
        select: {
          id: true,
          taskItemId: true,
          decision: true,
          notes: true,
          createdAt: true,
          reviewedBy: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!task) throw new AppError('Editing assignment not found.', 404);

  const items = await Promise.all(task.items.map(async (item) => {
    const currentRevision = item.revisions[0] ?? null;
    const originalPreviewUrl = item.photoAsset.status === 'AVAILABLE'
      && item.photoAsset.previewStatus === 'READY'
      && item.photoAsset.previewStorageKey
      ? await createPreviewReadUrl(item.photoAsset.previewStorageKey)
      : null;

    let editedPreviewUrl: string | null = null;
    let editedPreviewExpiresAt: string | null = null;

    if (currentRevision) {
      try {
        const signed = createCloudinaryEditedPhotoReadUrl({
          storageKey: currentRevision.storageKey,
          originalFileName: currentRevision.originalFileName,
        });
        editedPreviewUrl = signed.readUrl;
        editedPreviewExpiresAt = signed.expiresAt;
      } catch {
        editedPreviewUrl = null;
      }
    }

    return {
      id: item.id,
      status: item.status,
      photo: {
        id: item.photoAsset.id,
        originalFileName: item.photoAsset.originalFileName,
        width: item.photoAsset.width,
        height: item.photoAsset.height,
        previewUrl: originalPreviewUrl,
      },
      currentRevision: currentRevision
        ? {
            id: currentRevision.id,
            version: currentRevision.version,
            originalFileName: currentRevision.originalFileName,
            mimeType: currentRevision.mimeType,
            sizeBytes: currentRevision.sizeBytes,
            notes: currentRevision.notes,
            createdAt: currentRevision.createdAt,
            previewUrl: editedPreviewUrl,
            previewExpiresAt: editedPreviewExpiresAt,
          }
        : null,
    };
  }));

  return {
    id: task.id,
    bookingId: task.bookingId,
    title: task.title,
    instructions: task.instructions,
    priority: task.priority,
    status: task.status,
    dueAt: task.dueAt,
    assignedAt: task.assignedAt,
    startedAt: task.startedAt,
    submittedAt: task.submittedAt,
    approvedAt: task.approvedAt,
    booking: task.booking,
    assignedTo: task.assignedTo,
    assignedBy: task.assignedBy,
    items,
    reviews: task.reviews,
  };
}

export async function approveEditingPhoto(input: {
  actorId: string;
  assignmentId: string;
  taskItemId: string;
  notes?: string;
}) {
  const task = await prisma.editingTask.findUnique({
    where: { id: input.assignmentId },
    select: {
      id: true,
      assignedToId: true,
      status: true,
      items: {
        select: {
          id: true,
          status: true,
          revisions: {
            where: { isCurrent: true },
            select: { id: true, originalFileName: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!task) throw new AppError('Editing assignment not found.', 404);
  if (task.assignedToId === input.actorId) {
    throw new AppError('You cannot approve an editing assignment you completed yourself.', 403);
  }
  if (task.status !== 'SUBMITTED_FOR_REVIEW') {
    throw new AppError('Only submitted editing assignments can be reviewed.', 409);
  }

  const item = task.items.find(
    (candidate) => candidate.id === input.taskItemId,
  );

  if (!item || item.status !== 'SUBMITTED') {
    throw new AppError(
      'This photograph is not awaiting review.',
      409,
    );
  }

  // Validate the current revision once, then use this narrowed value below.
  const currentRevision = item.revisions[0];

  if (!currentRevision) {
    throw new AppError(
      'This photograph has no verified current edit.',
      409,
    );
  }

  const reviewNotes = input.notes?.trim() || null;
  const decisionAt = new Date();

  return prisma.$transaction(async (tx) => {
    const reviewableTask = await tx.editingTask.findFirst({
      where: {
        id: input.assignmentId,
        status: 'SUBMITTED_FOR_REVIEW',
        assignedToId: { not: input.actorId },
      },
      select: { id: true },
    });
    if (!reviewableTask) {
      throw new AppError('This assignment is no longer awaiting review. Refresh and try again.', 409);
    }

    const changedItem = await tx.editingTaskItem.updateMany({
      where: {
        id: input.taskItemId,
        taskId: input.assignmentId,
        status: 'SUBMITTED',
      },
      data: { status: 'APPROVED' },
    });

    if (changedItem.count !== 1) {
      throw new AppError('This photograph has already been reviewed. Refresh and try again.', 409);
    }

    await tx.editingReview.create({
      data: {
        taskId: input.assignmentId,
        taskItemId: input.taskItemId,
        reviewedById: input.actorId,
        decision: 'APPROVED',
        notes: reviewNotes,
      },
    });

    await tx.assignmentHistory.create({
      data: {
        taskId: input.assignmentId,
        actorId: input.actorId,
        action: 'PHOTO_APPROVED',
        metadata: {
          taskItemId: input.taskItemId,
          revisionId: currentRevision.id,
          originalFileName: currentRevision.originalFileName,
          notes: reviewNotes,
        },
      },
    });

    // A review round is complete only after every submitted photo has a
    // decision. Revision-requested items are then released together to staff.
    const awaitingReviewCount = await tx.editingTaskItem.count({
      where: { taskId: input.assignmentId, status: 'SUBMITTED' },
    });
    const revisionCount = await tx.editingTaskItem.count({
      where: { taskId: input.assignmentId, status: 'REVISION_REQUESTED' },
    });

    let assignmentStatus: 'SUBMITTED_FOR_REVIEW' | 'REVISION_REQUESTED' | 'APPROVED' = 'SUBMITTED_FOR_REVIEW';
    if (awaitingReviewCount === 0 && revisionCount > 0) {
      const changedTask = await tx.editingTask.updateMany({
        where: {
          id: input.assignmentId,
          assignedToId: { not: input.actorId },
          status: 'SUBMITTED_FOR_REVIEW',
        },
        data: { status: 'REVISION_REQUESTED', submittedAt: null },
      });
      if (changedTask.count !== 1) {
        throw new AppError('The assignment changed while the review was being saved.', 409);
      }
      assignmentStatus = 'REVISION_REQUESTED';
      await tx.assignmentHistory.create({
        data: {
          taskId: input.assignmentId,
          actorId: input.actorId,
          action: 'REVISION_ROUND_COMPLETED',
          metadata: { revisionCount },
        },
      });
    } else if (awaitingReviewCount === 0 && revisionCount === 0) {
      const changedTask = await tx.editingTask.updateMany({
        where: {
          id: input.assignmentId,
          assignedToId: { not: input.actorId },
          status: 'SUBMITTED_FOR_REVIEW',
        },
        data: { status: 'APPROVED', approvedAt: decisionAt },
      });
      if (changedTask.count !== 1) {
        throw new AppError('The assignment changed while the review was being saved.', 409);
      }
      assignmentStatus = 'APPROVED';
      await tx.assignmentHistory.create({
        data: {
          taskId: input.assignmentId,
          actorId: input.actorId,
          action: 'ASSIGNMENT_APPROVED',
          metadata: { approvedAt: decisionAt.toISOString() },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTO_EDITING.PHOTO_APPROVED',
        entityType: 'EDITING_TASK_ITEM',
        entityId: input.taskItemId,
        metadata: {
          assignmentId: input.assignmentId,
          revisionId: currentRevision.id,
          assignmentStatus,
          awaitingReviewCount,
          revisionCount,
          notes: reviewNotes,
        },
      },
    });

    return {
      id: input.assignmentId,
      taskItemId: input.taskItemId,
      itemStatus: 'APPROVED' as const,
      assignmentStatus,
      approvedAt: assignmentStatus === 'APPROVED' ? decisionAt : null,
      awaitingReviewCount,
      revisionCount,
    };
  }, { isolationLevel: 'Serializable' });
}

export async function requestEditingPhotoRevision(input: {
  actorId: string;
  assignmentId: string;
  taskItemId: string;
  notes: string;
}) {
  const notes = input.notes.trim();
  if (notes.length < 5) {
    throw new AppError('Add a clear explanation of the changes required (at least 5 characters).', 400);
  }
  if (notes.length > 3000) {
    throw new AppError('Revision instructions must be 3,000 characters or fewer.', 400);
  }

  const task = await prisma.editingTask.findUnique({
    where: { id: input.assignmentId },
    select: {
      id: true,
      assignedToId: true,
      status: true,
      items: {
        where: { id: input.taskItemId },
        select: {
          id: true,
          status: true,
          photoAsset: { select: { originalFileName: true } },
          revisions: {
            where: { isCurrent: true },
            select: { id: true, version: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!task) throw new AppError('Editing assignment not found.', 404);
  if (task.assignedToId === input.actorId) {
    throw new AppError('You cannot review your own editing assignment.', 403);
  }
  if (task.status !== 'SUBMITTED_FOR_REVIEW') {
    throw new AppError('Only submitted editing assignments can be returned for revision.', 409);
  }

  const item = task.items[0];

  if (!item || item.status !== 'SUBMITTED') {
    throw new AppError(
      'This photograph is not awaiting review.',
      409,
    );
  }

  // Keep the selected current revision in a checked variable so TypeScript
  // and the runtime both know that the revision exists before the transaction.
  const currentRevision = item.revisions[0];

  if (!currentRevision) {
    throw new AppError(
      'This photograph has no verified current edit.',
      409,
    );
  }

  return prisma.$transaction(async (tx) => {
    const reviewableTask = await tx.editingTask.findFirst({
      where: {
        id: input.assignmentId,
        status: 'SUBMITTED_FOR_REVIEW',
        assignedToId: { not: input.actorId },
      },
      select: { id: true },
    });
    if (!reviewableTask) {
      throw new AppError('This assignment is no longer awaiting review. Refresh and try again.', 409);
    }

    const changedItem = await tx.editingTaskItem.updateMany({
      where: {
        id: input.taskItemId,
        taskId: input.assignmentId,
        status: 'SUBMITTED',
      },
      data: { status: 'REVISION_REQUESTED' },
    });

    if (changedItem.count !== 1) {
      throw new AppError('This photograph has already been reviewed. Refresh and try again.', 409);
    }

    await tx.editingReview.create({
      data: {
        taskId: input.assignmentId,
        taskItemId: input.taskItemId,
        reviewedById: input.actorId,
        decision: 'REVISION_REQUESTED',
        notes,
      },
    });

    await tx.assignmentHistory.create({
      data: {
        taskId: input.assignmentId,
        actorId: input.actorId,
        action: 'PHOTO_REVISION_REQUESTED',
        metadata: {
          taskItemId: input.taskItemId,
          revisionId: currentRevision.id,
          version: currentRevision.version,
          originalFileName: item.photoAsset.originalFileName,
          notes,
        },
      },
    });

    const awaitingReviewCount = await tx.editingTaskItem.count({
      where: { taskId: input.assignmentId, status: 'SUBMITTED' },
    });
    const revisionCount = await tx.editingTaskItem.count({
      where: { taskId: input.assignmentId, status: 'REVISION_REQUESTED' },
    });

    let assignmentStatus: 'SUBMITTED_FOR_REVIEW' | 'REVISION_REQUESTED' = 'SUBMITTED_FOR_REVIEW';
    if (awaitingReviewCount === 0) {
      const changedTask = await tx.editingTask.updateMany({
        where: {
          id: input.assignmentId,
          assignedToId: { not: input.actorId },
          status: 'SUBMITTED_FOR_REVIEW',
        },
        data: { status: 'REVISION_REQUESTED', submittedAt: null },
      });
      if (changedTask.count !== 1) {
        throw new AppError('The assignment changed while the revision request was being saved.', 409);
      }
      assignmentStatus = 'REVISION_REQUESTED';
      await tx.assignmentHistory.create({
        data: {
          taskId: input.assignmentId,
          actorId: input.actorId,
          action: 'REVISION_ROUND_COMPLETED',
          metadata: { revisionCount },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTO_EDITING.PHOTO_REVISION_REQUESTED',
        entityType: 'EDITING_TASK_ITEM',
        entityId: input.taskItemId,
        metadata: {
          assignmentId: input.assignmentId,
          assignmentStatus,
          awaitingReviewCount,
          revisionCount,
          notes,
        },
      },
    });

    return {
      id: input.assignmentId,
      taskItemId: input.taskItemId,
      itemStatus: 'REVISION_REQUESTED' as const,
      assignmentStatus,
      notes,
      awaitingReviewCount,
      revisionCount,
    };
  }, { isolationLevel: 'Serializable' });
}
