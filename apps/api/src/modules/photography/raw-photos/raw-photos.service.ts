import { AppError } from '../../../common/errors/app-error.js';

import {
  createCloudinaryRawPhotoUploadSignature,
  inspectCloudinaryRawPhotoAsset,
} from './raw-photos.storage.js';

import { generatePhotoPreview } from '../previews/photo-preview.service.js';
import { createPreviewReadUrl } from '../previews/photo-preview.storage.js';

import type { CreateRawPhotoUploadIntentInput } from './raw-photos.schema.js';

import {
  completeRawPhotoUploadRecord,
  createRawPhotoUploadIntentRecord,
  findRawPhotoUploadIntent,
  listRawPhotoAssets,
  submitRawPhotoBatchRecord,
} from './raw-photos.repository.js';

function throwAccessError(kind: string): never {
  switch (kind) {
    case 'SESSION_NOT_FOUND':
      throw new AppError('Photography session not found.', 404);

    case 'INTENT_NOT_FOUND':
      throw new AppError(
        'Photo upload was not found or does not belong to your account.',
        404,
      );

    case 'FORBIDDEN':
      throw new AppError(
        'You are not authorised to access photographs for this session.',
        403,
      );

    case 'SESSION_NOT_READY':
      throw new AppError(
        'Raw photographs can only be uploaded after the shoot has started.',
        409,
      );

    case 'SESSION_NOT_STARTED':
      throw new AppError(
        'Start the photography session before submitting its photographs.',
        409,
      );

    case 'INTENT_EXPIRED':
      throw new AppError(
        'This upload link has expired. Start the upload again.',
        410,
      );

    case 'NO_PHOTOS':
      throw new AppError(
        'Upload and verify at least one original photograph before submitting.',
        409,
      );

    default:
      throw new AppError(
        'The raw photo operation could not be completed.',
        400,
      );
  }
}

export async function createRawPhotoUploadIntent(
  actorId: string,
  sessionId: string,
  data: CreateRawPhotoUploadIntentInput,
) {
  const result = await createRawPhotoUploadIntentRecord({
    actorId,
    sessionId,
    data,
  });

  if (result.kind !== 'OK') {
    if (result.kind === 'UNSUPPORTED_FILE') {
      throw new AppError(
        'Choose a supported photo format such as JPG, PNG, TIFF, HEIC, DNG, CR2, CR3, NEF or ARW.',
        415,
      );
    }

    throwAccessError(result.kind);
  }

  try {
    const signed = createCloudinaryRawPhotoUploadSignature({
      storageKey: result.intent.storageKey,
      uploadIntentId: result.intent.id,
      sessionId,
      bookingId: result.intent.bookingId,
      uploadedById: actorId,
      originalFileName: result.intent.originalFileName,
    });

    return {
      intentId: result.intent.id,
      fileName: result.intent.originalFileName,
      sizeBytes: result.intent.sizeBytes,
      uploadUrl: signed.uploadUrl,
      method: signed.method,
      uploadFields: signed.uploadFields,
      resourceType: signed.resourceType,
      publicId: signed.publicId,
      expiresAt: result.intent.expiresAt.toISOString(),
    };
  } catch (error) {
    console.error('[RAW PHOTO CLOUDINARY SIGNATURE ERROR]', error);

    throw new AppError(
      'Cloudinary photo storage could not authorize this upload. Check the Cloudinary configuration.',
      503,
    );
  }
}

export async function completeRawPhotoUpload(
  actorId: string,
  intentId: string,
  metadata: {
    ipAddress?: string;
    userAgent?: string;
  },
) {
  const found = await findRawPhotoUploadIntent({
    actorId,
    intentId,
  });

  if (found.kind === 'ALREADY_COMPLETED') {
    return found.asset;
  }

  if (found.kind !== 'OK') {
    throwAccessError(found.kind);
  }

  let verified: Awaited<
    ReturnType<typeof inspectCloudinaryRawPhotoAsset>
  >;

  try {
    verified = await inspectCloudinaryRawPhotoAsset({
      storageKey: found.intent.storageKey,
      uploadIntentId: found.intent.id,
      originalFileName: found.intent.originalFileName,
      expectedSizeBytes: found.intent.sizeBytes,
    });
  } catch (error) {
    console.error('[RAW PHOTO CLOUDINARY VERIFICATION ERROR]', error);

    throw new AppError(
      'Cloudinary has not confirmed this original photograph. Complete the upload and retry.',
      409,
    );
  }

  const result = await completeRawPhotoUploadRecord({
    actorId,
    intent: {
      ...found.intent,
      finalStorageKey: verified.publicId,
    },
    metadata,
  });

  if (result.kind !== 'OK') {
    throwAccessError(result.kind);
  }

  // Preview generation is independent of original registration. A preview
  // failure must not invalidate a successfully registered original.
  if (!result.alreadyCompleted) {
    const previewResult = await generatePhotoPreview(result.asset.id);

    if (previewResult.status === 'FAILED') {
      console.warn(
        `[PHOTO PREVIEW] Preview generation failed for asset ${result.asset.id}; original remains registered.`,
      );
    }
  }

  return result.asset;
}

export async function getRawPhotoAssets(actorId: string, sessionId: string) {
  const result = await listRawPhotoAssets(actorId, sessionId);
  if (result.kind !== 'OK') throwAccessError(result.kind);

  return result.assets.map(({ previewStorageKey, previewStatus, ...asset }) => ({
    ...asset,
    previewStatus,
    previewUrl:
      previewStatus === 'READY' && previewStorageKey
        ? createPreviewReadUrl(previewStorageKey)
        : null,
  }));
}

export async function submitRawPhotoBatch(
  actorId: string,
  sessionId: string,
  metadata: {
    ipAddress?: string;
    userAgent?: string;
  },
) {
  const result = await submitRawPhotoBatchRecord({
    actorId,
    sessionId,
    metadata,
  });

  if (result.kind !== 'OK') {
    throwAccessError(result.kind);
  }

  return result.submission;
}
