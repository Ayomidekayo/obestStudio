import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { extname } from "node:path";
import { env } from "../../config/env.ts";
import { AppError } from "../../common/errors/app-error.ts";
import { prisma } from "../../database/prisma.ts";
import { createPreviewReadUrl } from "../photography/previews/photo-preview.storage.ts";
import {
  createCloudinaryEditedPhotoUploadSignature,
  createCloudinaryRawPhotoDownloadUrl,
  inspectCloudinaryEditedPhotoAsset,
} from "../photography/raw-photos/raw-photos.storage.ts";


const EDITING_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
type EditingPriority = (typeof EDITING_PRIORITIES)[number];

// Editing eligibility is capability-based, not tied to a single staff role name.
// A cameraman, photographer, photo editor or another staff member can receive
// editing work when their active roles grant both permissions.
const REQUIRED_EDITING_PERMISSIONS = [
  'photos.edit.read',
  'photos.edit.upload',
] as const;

type RolePermissionRecord = {
  role: {
    isActive: boolean;
    permissions: Array<{ permission: { code: string } }>;
  };
};

function hasRequiredEditingPermissions(roles: RolePermissionRecord[]) {
  const permissionCodes = new Set(
    roles
      .filter(({ role }) => role.isActive)
      .flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
  );

  return REQUIRED_EDITING_PERMISSIONS.every((code) => permissionCodes.has(code));
}

const editingRolePermissionsSelect = {
  where: { role: { isActive: true } },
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
} as const;

export async function listBookingPhotoSelections(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      reference: true,
      packageNameSnapshot: true,
      clientId: true,
      package: { select: { includedPhotos: true } },
      client: { select: { firstName: true, lastName: true } },
    },
  });

  if (!booking) throw new AppError('Booking not found.', 404);

  const rows = await prisma.photoSelection.findMany({
    where: {
      bookingId,
      clientId: booking.clientId,
      status: { in: ['SELECTED', 'ASSIGNED'] },
    },
    select: {
      id: true,
      photoAssetId: true,
      status: true,
      selectedAt: true,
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
    },
    orderBy: { selectedAt: 'asc' },
  });

  const selections = await Promise.all(rows.map(async (row) => {
    const canPreview = row.photoAsset.status === 'AVAILABLE'
      && row.photoAsset.previewStatus === 'READY'
      && Boolean(row.photoAsset.previewStorageKey);

    return {
      id: row.id,
      photoAssetId: row.photoAssetId,
      status: row.status,
      selectedAt: row.selectedAt,
      photo: {
        id: row.photoAsset.id,
        originalFileName: row.photoAsset.originalFileName,
        width: row.photoAsset.width,
        height: row.photoAsset.height,
        previewUrl: canPreview && row.photoAsset.previewStorageKey
          ? await createPreviewReadUrl(row.photoAsset.previewStorageKey)
          : null,
      },
    };
  }));

  const selectedCount = rows.filter((row) => row.status === 'SELECTED').length;
  const assignedCount = rows.filter((row) => row.status === 'ASSIGNED').length;

  return {
    bookingId: booking.id,
    bookingReference: booking.reference,
    packageName: booking.packageNameSnapshot,
    customerName: [booking.client.firstName, booking.client.lastName].filter(Boolean).join(' '),
    selectionLimit: booking.package?.includedPhotos ?? 0,
    selectedCount,
    assignedCount,
    totalCount: selectedCount + assignedCount,
    selections,
  };
}

export async function listEligiblePhotoEditors() {
  const users = await prisma.user.findMany({
    where: {
      status: 'ACTIVE',
      roles: {
        some: {
          role: {
            isActive: true,
            permissions: {
              some: {
                permission: { code: { in: [...REQUIRED_EDITING_PERMISSIONS] } },
              },
            },
          },
        },
      },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      roles: editingRolePermissionsSelect,
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
  });

  return users
    .filter((user) => hasRequiredEditingPermissions(user.roles))
    .map(({ id, firstName, lastName, email }) => ({
      id,
      firstName,
      lastName,
      email,
    }));
}

export async function createEditingAssignmentFromSelections(input: {
  actorId: string;
  bookingId: string;
  editorId: string;
  photoAssetIds: string[];
  title?: string;
  instructions?: string;
  priority?: EditingPriority;
  dueAt?: Date | null;
}) {
  const photoAssetIds = [...new Set(input.photoAssetIds)];
  if (photoAssetIds.length === 0) {
    throw new AppError('Select at least one customer-selected photograph to assign.', 400);
  }
  if (photoAssetIds.length > 250) {
    throw new AppError('An editing assignment cannot contain more than 250 photographs.', 400);
  }

  const priority = input.priority ?? 'NORMAL';
  if (!EDITING_PRIORITIES.includes(priority)) {
    throw new AppError('Choose a valid editing priority.', 400);
  }

  const task = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: { id: true, reference: true, clientId: true },
    });
    if (!booking) throw new AppError('Booking not found.', 404);

    const editor = await tx.user.findFirst({
      where: {
        id: input.editorId,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        roles: editingRolePermissionsSelect,
      },
    });
    if (!editor || !hasRequiredEditingPermissions(editor.roles)) {
      throw new AppError(
        'The selected staff member must have both photo-editing read and upload permissions.',
        400,
      );
    }

    // Only customer selections that are still SELECTED may be assigned.
    // This prevents an image from being assigned to two editors at the same time.
    const eligibleSelections = await tx.photoSelection.findMany({
      where: {
        bookingId: booking.id,
        clientId: booking.clientId,
        photoAssetId: { in: photoAssetIds },
        status: 'SELECTED',
        photoAsset: {
          is: {
            status: 'AVAILABLE',
            previewStatus: 'READY',
            previewStorageKey: { not: null },
          },
        },
      },
      select: { id: true, photoAssetId: true },
    });

    if (eligibleSelections.length !== photoAssetIds.length) {
      throw new AppError(
        'One or more photographs are no longer available for assignment. Refresh the customer selections and try again.',
        409,
      );
    }

    const alreadyAssignedItems = await tx.editingTaskItem.findMany({
      where: {
        photoAssetId: { in: photoAssetIds },
        task: { is: { status: { not: 'CANCELLED' } } },
      },
      select: { photoAssetId: true },
    });
    if (alreadyAssignedItems.length > 0) {
      throw new AppError(
        'One or more photographs already belong to an active editing assignment.',
        409,
      );
    }

    // Claim the rows before creating the task. If another request has already
    // claimed any photograph, the count check fails and the transaction rolls back.
    const claimed = await tx.photoSelection.updateMany({
      where: {
        id: { in: eligibleSelections.map((selection) => selection.id) },
        status: 'SELECTED',
      },
      data: { status: 'ASSIGNED' },
    });

    if (claimed.count !== photoAssetIds.length) {
      throw new AppError(
        'Some photographs have just been assigned by another user. Refresh the selections before continuing.',
        409,
      );
    }

    const title = input.title?.trim() || `Photo editing - ${booking.reference}`;
    const createdTask = await tx.editingTask.create({
      data: {
        bookingId: booking.id,
        assignedToId: editor.id,
        assignedById: input.actorId,
        title,
        instructions: input.instructions?.trim() || null,
        priority,
        ...(input.dueAt ? { dueAt: input.dueAt } : {}),
        items: {
          create: photoAssetIds.map((photoAssetId) => ({ photoAssetId })),
        },
        history: {
          create: {
            actorId: input.actorId,
            action: 'ASSIGNED',
            metadata: {
              bookingId: booking.id,
              bookingReference: booking.reference,
              photoAssetIds,
              source: 'CLIENT_SELECTION',
            },
          },
        },
      },
      select: {
        id: true,
        bookingId: true,
        title: true,
        instructions: true,
        priority: true,
        status: true,
        dueAt: true,
        assignedAt: true,
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        items: {
          select: {
            id: true,
            status: true,
            photoAsset: {
              select: { id: true, originalFileName: true, width: true, height: true },
            },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PHOTO_EDITING_ASSIGNMENT.CREATED_FROM_SELECTIONS',
        entityType: 'EDITING_TASK',
        entityId: createdTask.id,
        metadata: {
          bookingId: booking.id,
          bookingReference: booking.reference,
          editorId: editor.id,
          photoAssetIds,
          priority,
          dueAt: input.dueAt?.toISOString() ?? null,
        },
      },
    });

    return createdTask;
  });

  return task;
}


type EditorTaskItem = {
  id: string;
  status: string;
  photoAsset: {
    id: string;
    originalFileName: string;
    width: number | null;
    height: number | null;
    previewStatus: string;
    previewStorageKey: string | null;
  };
};

async function addEditorPhotoPreviews<
  T extends { items: EditorTaskItem[] },
>(task: T) {
  return {
    ...task,
    items: await Promise.all(
      task.items.map(async ({ photoAsset, ...item }) => ({
        ...item,
        photo: {
          id: photoAsset.id,
          originalFileName: photoAsset.originalFileName,
          width: photoAsset.width,
          height: photoAsset.height,
          previewUrl:
            photoAsset.previewStatus === 'READY' &&
            photoAsset.previewStorageKey
              ? await createPreviewReadUrl(photoAsset.previewStorageKey)
              : null,
        },
      })),
    ),
  };
}

const editorTaskSelect = {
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
  createdAt: true,
  updatedAt: true,

  booking: {
    select: {
      reference: true,
      packageNameSnapshot: true,
      client: {
        select: {
          firstName: true,
          lastName: true,
        },
      },
    },
  },

  assignedBy: {
    select: {
      firstName: true,
      lastName: true,
    },
  },

  items: {
    select: {
      id: true,
      status: true,
      photoAsset: {
        select: {
          id: true,
          originalFileName: true,
          width: true,
          height: true,
          previewStatus: true,
          previewStorageKey: true,
        },
      },
    },
  },

  reviews: {
    select: {
      taskItemId: true,
      decision: true,
      notes: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: 'desc' as const,
    },
  },
};

export async function listMyEditingAssignments(actorId: string) {
  const tasks = await prisma.editingTask.findMany({
    where: {
      assignedToId: actorId,
      status: { not: 'CANCELLED' },
    },
    select: editorTaskSelect,
    orderBy: [
      { dueAt: 'asc' },
      { assignedAt: 'desc' },
    ],
    take: 100,
  });

  return Promise.all(tasks.map(addEditorPhotoPreviews));
}

export async function getMyEditingAssignment(
  actorId: string,
  assignmentId: string,
) {
  const task = await prisma.editingTask.findFirst({
    where: {
      id: assignmentId,
      assignedToId: actorId,
      status: { not: 'CANCELLED' },
    },
    select: editorTaskSelect,
  });

  if (!task) {
    throw new AppError(
      'Editing assignment not found or you are not authorised to access it.',
      404,
    );
  }

  return addEditorPhotoPreviews(task);
}

export async function startMyEditingAssignment(
  actorId: string,
  assignmentId: string,
) {
  const task = await prisma.editingTask.findFirst({
    where: {
      id: assignmentId,
      assignedToId: actorId,
    },
    select: {
      id: true,
      status: true,
      startedAt: true,
    },
  });

  if (!task || task.status === 'CANCELLED') {
    throw new AppError('Editing assignment not found.', 404);
  }

  // Starting an already active task is idempotent.
  if (task.status === 'IN_PROGRESS') {
    return {
      id: task.id,
      status: task.status,
      startedAt: task.startedAt,
      alreadyStarted: true,
    };
  }

  if (!['ASSIGNED', 'REVISION_REQUESTED'].includes(task.status)) {
    throw new AppError(
      'This assignment cannot be started in its current status.',
      409,
    );
  }

  const startedAt = new Date();

  return prisma.$transaction(async (tx) => {
    // Conditional update prevents two concurrent start requests
    // from changing the same task incorrectly.
    const changed = await tx.editingTask.updateMany({
      where: {
        id: task.id,
        assignedToId: actorId,
        status: task.status,
      },
      data: {
        status: 'IN_PROGRESS',
        startedAt,
        submittedAt: null,
      },
    });

    if (changed.count !== 1) {
      throw new AppError(
        'The assignment has changed. Refresh and try again.',
        409,
      );
    }

    await tx.editingTaskItem.updateMany({
      where: {
        taskId: task.id,
        status: {
          in: ['WAITING', 'REVISION_REQUESTED'],
        },
      },
      data: {
        status: 'IN_PROGRESS',
      },
    });

    await tx.assignmentHistory.create({
      data: {
        taskId: task.id,
        actorId,
        action:
          task.status === 'REVISION_REQUESTED'
            ? 'REVISION_RESTARTED'
            : 'STARTED',
        metadata: {
          startedAt: startedAt.toISOString(),
        },
      },
    });

    return {
      id: task.id,
      status: 'IN_PROGRESS' as const,
      startedAt,
      alreadyStarted: false,
    };
  });
}

const EDITED_PHOTO_MAX_BYTES = 50 * 1024 * 1024;
const EDITED_PHOTO_MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
};

type EditingUploadTokenPayload = {
  version: 1;
  intentId: string;
  actorId: string;
  assignmentId: string;
  taskItemId: string;
  bookingId: string;
  publicId: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: number;
};

function editingUploadTokenSecret() {
  const secret = env.CLOUDINARY_API_SECRET;
  if (!secret) {
    throw new AppError('Private photo storage is not configured.', 503);
  }
  return secret;
}

function signEditingUploadToken(payload: EditingUploadTokenPayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', editingUploadTokenSecret())
    .update(body)
    .digest('base64url');

  return `${body}.${signature}`;
}

function verifyEditingUploadToken(token: string): EditingUploadTokenPayload {
  if (typeof token !== 'string' || token.length > 12000) {
    throw new AppError('The edited-photo upload intent is invalid.', 400);
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError('The edited-photo upload intent is invalid.', 400);
  }

  const [body, suppliedSignature] = parts;
  const expectedSignature = createHmac(
    'sha256',
    editingUploadTokenSecret(),
  ).update(body).digest();

  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(suppliedSignature, 'base64url');
  } catch {
    throw new AppError('The edited-photo upload intent is invalid.', 400);
  }

  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    throw new AppError('The edited-photo upload intent is invalid.', 400);
  }

  let payload: EditingUploadTokenPayload;
  try {
    payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as EditingUploadTokenPayload;
  } catch {
    throw new AppError('The edited-photo upload intent is invalid.', 400);
  }

  if (
    payload.version !== 1 ||
    !payload.intentId ||
    !payload.actorId ||
    !payload.assignmentId ||
    !payload.taskItemId ||
    !payload.bookingId ||
    !payload.publicId ||
    !payload.originalFileName ||
    !payload.mimeType ||
    !Number.isInteger(payload.sizeBytes) ||
    !Number.isInteger(payload.expiresAt) ||
    payload.expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    throw new AppError('The edited-photo upload intent has expired or is invalid.', 410);
  }

  return payload;
}

function safeEditedFileName(value: string) {
  const name = value
    .trim()
    .replace(/[\\/]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '');

  if (!name || name.length > 180) {
    throw new AppError('Enter a valid edited-photo filename (maximum 180 characters).', 400);
  }

  return name;
}

function mimeTypeForCloudinaryFormat(format: string) {
  const normalized = format.toLowerCase();

  const mimeTypes: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    tif: 'image/tiff',
    tiff: 'image/tiff',
  };

  return mimeTypes[normalized] ?? null;
}

async function findEditorTaskItem(
  actorId: string,
  assignmentId: string,
  taskItemId: string,
) {
  const item = await prisma.editingTaskItem.findFirst({
    where: {
      id: taskItemId,
      taskId: assignmentId,
      task: {
        is: {
          assignedToId: actorId,
          status: 'IN_PROGRESS',
        },
      },
    },
    select: {
      id: true,
      taskId: true,
      status: true,
      photoAsset: {
        select: {
          id: true,
          originalFileName: true,
          storageKey: true,
          status: true,
        },
      },
      task: {
        select: {
          id: true,
          bookingId: true,
          status: true,
          assignedToId: true,
        },
      },
    },
  });

  if (!item || item.task.assignedToId !== actorId) {
    throw new AppError('Editing task item not found or not assigned to you.', 404);
  }

  if (item.task.status !== 'IN_PROGRESS') {
    throw new AppError('Start the editing assignment before working with its photographs.', 409);
  }
  if (item.status !== 'IN_PROGRESS') {
    throw new AppError('This photograph is not currently assigned for editing. It may already be submitted or approved.', 409);
  }

  return item;
}

export async function createMyEditingOriginalDownloadUrl(
  actorId: string,
  assignmentId: string,
  taskItemId: string,
) {
  const item = await findEditorTaskItem(actorId, assignmentId, taskItemId);

  if (item.photoAsset.status !== 'AVAILABLE') {
    throw new AppError('This original photograph is no longer available.', 404);
  }

  try {
    const result = createCloudinaryRawPhotoDownloadUrl({
      storageKey: item.photoAsset.storageKey,
      originalFileName: item.photoAsset.originalFileName,
    });

    return {
      taskItemId: item.id,
      fileName: item.photoAsset.originalFileName,
      downloadUrl: result.downloadUrl,
      expiresAt: result.expiresAt,
    };
  } catch {
    throw new AppError('A secure original-photo download could not be prepared.', 503);
  }
}

export async function createMyEditedPhotoUploadIntent(input: {
  actorId: string;
  assignmentId: string;
  taskItemId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const item = await findEditorTaskItem(
    input.actorId,
    input.assignmentId,
    input.taskItemId,
  );

  const originalFileName = safeEditedFileName(input.fileName);
  const extension = extname(originalFileName).toLowerCase();
  const expectedMimeType = EDITED_PHOTO_MIME_BY_EXTENSION[extension];

  if (!expectedMimeType) {
    throw new AppError('Edited files must be JPG, PNG, WebP or TIFF.', 415);
  }

  if (input.mimeType && input.mimeType !== expectedMimeType) {
    throw new AppError('The selected file extension and MIME type do not match.', 415);
  }

  if (
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes < 1 ||
    input.sizeBytes > EDITED_PHOTO_MAX_BYTES
  ) {
    throw new AppError('Edited photographs must be larger than zero and no larger than 50 MB.', 413);
  }

  const intentId = randomUUID();
  const publicId = [
    'obest-photo-studio',
    'bookings',
    item.task.bookingId,
    'edits',
    input.assignmentId,
    input.taskItemId,
    intentId,
  ].join('/');

  const expiresAt = Math.floor(Date.now() / 1000) + 45 * 60;

  const payload: EditingUploadTokenPayload = {
    version: 1,
    intentId,
    actorId: input.actorId,
    assignmentId: input.assignmentId,
    taskItemId: input.taskItemId,
    bookingId: item.task.bookingId,
    publicId,
    originalFileName,
    mimeType: expectedMimeType,
    sizeBytes: input.sizeBytes,
    expiresAt,
  };

  let signed: ReturnType<typeof createCloudinaryEditedPhotoUploadSignature>;

  try {
    signed = createCloudinaryEditedPhotoUploadSignature({
      publicId,
      uploadIntentId: intentId,
      assignmentId: input.assignmentId,
      taskItemId: input.taskItemId,
      uploadedById: input.actorId,
      originalFileName,
      mimeType: expectedMimeType,
      sizeBytes: input.sizeBytes,
    });
  } catch {
    throw new AppError('Private edited-photo storage is unavailable.', 503);
  }

  return {
    intentToken: signEditingUploadToken(payload),
    fileName: originalFileName,
    sizeBytes: input.sizeBytes,
    uploadUrl: signed.uploadUrl,
    method: signed.method,
    resourceType: signed.resourceType,
    uploadFields: signed.uploadFields,
    expiresAt: new Date(expiresAt * 1000).toISOString(),
  };
}

export async function completeMyEditedPhotoUpload(input: {
  actorId: string;
  assignmentId: string;
  taskItemId: string;
  intentToken: string;
}) {
  const payload = verifyEditingUploadToken(input.intentToken);

  if (
    payload.actorId !== input.actorId ||
    payload.assignmentId !== input.assignmentId ||
    payload.taskItemId !== input.taskItemId
  ) {
    throw new AppError('This upload intent does not belong to your assignment.', 403);
  }

  const item = await findEditorTaskItem(
    input.actorId,
    input.assignmentId,
    input.taskItemId,
  );

  if (item.task.bookingId !== payload.bookingId) {
    throw new AppError('The edited-photo upload does not match this booking.', 403);
  }

  let verified: Awaited<ReturnType<typeof inspectCloudinaryEditedPhotoAsset>>;
  try {
    verified = await inspectCloudinaryEditedPhotoAsset({
      publicId: payload.publicId,
      uploadIntentId: payload.intentId,
      assignmentId: payload.assignmentId,
      taskItemId: payload.taskItemId,
      uploadedById: payload.actorId,
      originalFileName: payload.originalFileName,
      mimeType: payload.mimeType,
      expectedSizeBytes: payload.sizeBytes,
    });
  } catch {
    throw new AppError(
      'Cloudinary has not verified this edited photograph. Finish the upload and try again.',
      409,
    );
  }

  const verifiedMimeType = mimeTypeForCloudinaryFormat(verified.format ?? '');
  if (!verifiedMimeType || verifiedMimeType !== payload.mimeType) {
    throw new AppError('The uploaded image format does not match the approved file type.', 415);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const currentTask = await tx.editingTask.findFirst({
        where: {
          id: input.assignmentId,
          assignedToId: input.actorId,
          status: 'IN_PROGRESS',
        },
        select: { id: true },
      });

      const currentItem = await tx.editingTaskItem.findFirst({
        where: {
          id: input.taskItemId,
          taskId: input.assignmentId,
        },
        select: { id: true, status: true },
      });

      if (!currentTask || !currentItem || currentItem.status !== 'IN_PROGRESS') {
        throw new AppError('This editing assignment is no longer available for uploads.', 409);
      }

      const existing = await tx.editingRevision.findUnique({
        where: { storageKey: payload.publicId },
        select: {
          id: true,
          taskItemId: true,
          version: true,
          originalFileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      });

      if (existing) {
        if (existing.taskItemId !== input.taskItemId) {
          throw new AppError('This uploaded file has already been registered elsewhere.', 409);
        }

        // Idempotent retry when Cloudinary upload and DB registration already succeeded.
        return { ...existing, alreadyCompleted: true };
      }

      const latest = await tx.editingRevision.aggregate({
        where: { taskItemId: input.taskItemId },
        _max: { version: true },
      });

      const version = (latest._max.version ?? 0) + 1;

      await tx.editingRevision.updateMany({
        where: {
          taskItemId: input.taskItemId,
          isCurrent: true,
        },
        data: { isCurrent: false },
      });

      const revision = await tx.editingRevision.create({
        data: {
          taskItemId: input.taskItemId,
          uploadedById: input.actorId,
          version,
          originalFileName: payload.originalFileName,
          storageKey: payload.publicId,
          mimeType: verifiedMimeType,
          sizeBytes: verified.sizeBytes,
          isCurrent: true,
        },
        select: {
          id: true,
          taskItemId: true,
          version: true,
          originalFileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      });

      await tx.editingTaskItem.update({
        where: { id: input.taskItemId },
        data: { status: 'SUBMITTED' },
      });

      await tx.assignmentHistory.create({
        data: {
          taskId: input.assignmentId,
          actorId: input.actorId,
          action: 'EDITED_PHOTO_UPLOADED',
          metadata: {
            taskItemId: input.taskItemId,
            revisionId: revision.id,
            version,
            originalFileName: payload.originalFileName,
            sizeBytes: verified.sizeBytes,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          action: 'PHOTO_EDITING.REVISION_UPLOADED',
          entityType: 'EDITING_REVISION',
          entityId: revision.id,
          metadata: {
            assignmentId: input.assignmentId,
            taskItemId: input.taskItemId,
            version,
            originalFileName: payload.originalFileName,
          },
        },
      });

      return { ...revision, alreadyCompleted: false };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('The verified edited photograph could not be registered.', 409);
  }
}

export async function submitMyEditingAssignment(
  actorId: string,
  assignmentId: string,
) {
  const task = await prisma.editingTask.findFirst({
    where: {
      id: assignmentId,
      assignedToId: actorId,
      status: 'IN_PROGRESS',
    },
    select: {
      id: true,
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
    },
  });

  if (!task) {
    throw new AppError('Editing assignment not found or not currently editable.', 404);
  }

  const missingItems = task.items.filter((item) =>
    item.revisions.length === 0 || !['SUBMITTED', 'APPROVED'].includes(item.status),
  );
  if (task.items.length === 0 || missingItems.length > 0) {
    throw new AppError(
      `Upload and verify an edited photograph for every task item before submitting. ${missingItems.length} item(s) remain.`,
      409,
    );
  }

  const submittedAt = new Date();

  return prisma.$transaction(async (tx) => {
    const changed = await tx.editingTask.updateMany({
      where: {
        id: assignmentId,
        assignedToId: actorId,
        status: 'IN_PROGRESS',
      },
      data: {
        status: 'SUBMITTED_FOR_REVIEW',
        submittedAt,
      },
    });

    if (changed.count !== 1) {
      throw new AppError('The assignment has changed. Refresh and try again.', 409);
    }

    await tx.assignmentHistory.create({
      data: {
        taskId: assignmentId,
        actorId,
        action: 'SUBMITTED_FOR_REVIEW',
        metadata: {
          submittedAt: submittedAt.toISOString(),
          itemCount: task.items.length,
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'PHOTO_EDITING.SUBMITTED_FOR_REVIEW',
        entityType: 'EDITING_TASK',
        entityId: assignmentId,
        metadata: { itemCount: task.items.length },
      },
    });

    return {
      id: assignmentId,
      status: 'SUBMITTED_FOR_REVIEW' as const,
      submittedAt,
      itemCount: task.items.length,
    };
  });
}