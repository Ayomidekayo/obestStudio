import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type PhotographySessionStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type PhotoIntakeStatus = 'NOT_STARTED' | 'UPLOADING' | 'SUBMITTED';
export type CloudinaryResourceType = 'image' | 'raw';

export interface PhotographyStaffOption {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
}

export interface PhotographySessionRecord {
  id: string;
  bookingId: string;
  photographerId: string;
  assignedById: string;
  scheduledAt: string | null;
  durationMinutes: number;
  location: string | null;
  notes: string | null;
  status: PhotographySessionStatus;
  assignedAt: string;
  startedAt: string | null;
  expectedDurationMinutes: number | null;
  actualDurationSeconds: number | null;
  shootCompletedAt: string | null;
  completedAt: string | null;
  photoIntakeStatus: PhotoIntakeStatus;
  photoUploadSubmittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  booking: {
    id: string;
    reference: string;
    packageNameSnapshot: string;
    status: string;
    occasion: string;
    preferredDate: string | null;
    serviceLocation: string | null;
    client: {
      id: string;
      firstName: string;
      lastName: string | null;
      email: string | null;
      phone: string | null;
    };
    package: {
      id: string;
      name: string;
      slug: string;
    } | null;
  };
  photographer: PhotographyStaffOption;
  assignedBy: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export interface CreatePhotographySessionInput {
  bookingId: string;
  photographerId: string;
  scheduledAt: string;
  durationMinutes: number;
  location?: string;
  notes?: string;
}

export type PhotoPreviewStatus = 'PENDING' | 'READY' | 'UNSUPPORTED' | 'FAILED';

export interface RawPhotoAsset {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  previewStatus: PhotoPreviewStatus;
  previewUrl: string | null;
  createdAt: string;
  uploadedBy?: {
    firstName: string;
    lastName: string;
  };
}

export interface CreateRawPhotoUploadIntentInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Signed upload instructions returned by the backend. */
export interface RawPhotoUploadIntent {
  intentId: string;
  fileName: string;
  sizeBytes: number;
  uploadUrl: string;
  method: 'POST';
  resourceType: CloudinaryResourceType;
  publicId: string;
  uploadFields: Record<string, string>;
  expiresAt: string;
}

export interface RawPhotoSubmissionResult {
  sessionId: string;
  bookingId: string;
  status: PhotographySessionStatus;
  photoCount: number;
  startedAt?: string | null;
  completedAt: string | null;
  photoUploadSubmittedAt?: string | null;
  actualDurationSeconds: number | null;
}

export type UploadProgressCallback = (percentage: number) => void;

const CHUNKED_UPLOAD_THRESHOLD = 100 * 1024 * 1024;
const CHUNK_SIZE = 20 * 1024 * 1024;

function createChunkUploadId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getCloudinaryError(xhr: XMLHttpRequest): string {
  try {
    const payload = JSON.parse(xhr.responseText) as {
      error?: { message?: string };
    };
    if (payload.error?.message) return payload.error.message;
  } catch {
    // Use the HTTP status message when Cloudinary returns a non-JSON response.
  }

  return `Cloudinary rejected the upload (${xhr.status}). Please retry.`;
}

interface CloudinaryChunkRequest {
  intent: RawPhotoUploadIntent;
  fileName: string;
  chunk: Blob;
  chunkStart: number;
  totalBytes: number;
  uploadId?: string;
  onProgress?: UploadProgressCallback;
}

function sendCloudinaryChunk(input: CloudinaryChunkRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const body = new FormData();

    Object.entries(input.intent.uploadFields).forEach(([key, value]) => {
      body.append(key, value);
    });
    body.append('file', input.chunk, input.fileName);

    xhr.open(input.intent.method, input.intent.uploadUrl);

    if (input.uploadId) {
      const chunkEnd = input.chunkStart + input.chunk.size - 1;
      xhr.setRequestHeader('X-Unique-Upload-Id', input.uploadId);
      xhr.setRequestHeader(
        'Content-Range',
        `bytes ${input.chunkStart}-${chunkEnd}/${input.totalBytes}`,
      );
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable || !input.onProgress) return;

      const loaded = Math.min(
        input.totalBytes,
        input.chunkStart + event.loaded,
      );
      input.onProgress(Math.min(99, Math.round((loaded / input.totalBytes) * 100)));
    });

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(getCloudinaryError(xhr)));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network or Cloudinary connection failed during upload.'));
    };

    xhr.onabort = () => reject(new Error('Photograph upload was cancelled.'));
    xhr.send(body);
  });
}

/**
 * Uploads directly from the browser to Cloudinary.
 * Large files are split into sequential chunks, as required by Cloudinary's
 * chunked REST upload protocol. The API secret never reaches the browser.
 */
async function uploadToCloudinary(
  intent: RawPhotoUploadIntent,
  file: File,
  onProgress?: UploadProgressCallback,
): Promise<void> {
  if (file.size <= CHUNKED_UPLOAD_THRESHOLD) {
    await sendCloudinaryChunk({
      intent,
      fileName: file.name,
      chunk: file,
      chunkStart: 0,
      totalBytes: file.size,
      onProgress,
    });
    onProgress?.(100);
    return;
  }

  const uploadId = createChunkUploadId();
  let uploadedBytes = 0;

  while (uploadedBytes < file.size) {
    const chunk = file.slice(
      uploadedBytes,
      Math.min(uploadedBytes + CHUNK_SIZE, file.size),
    );

    await sendCloudinaryChunk({
      intent,
      fileName: file.name,
      chunk,
      chunkStart: uploadedBytes,
      totalBytes: file.size,
      uploadId,
      onProgress,
    });

    uploadedBytes += chunk.size;
    onProgress?.(Math.min(99, Math.round((uploadedBytes / file.size) * 100)));
  }

  onProgress?.(100);
}

export const photographyApi = {
  // Photography session management
  list() {
    return apiRequest<ApiEnvelope<PhotographySessionRecord[]>>('/photography/sessions');
  },

  mine() {
    return apiRequest<ApiEnvelope<PhotographySessionRecord[]>>('/photography/sessions/mine');
  },

  eligiblePhotographers() {
    return apiRequest<ApiEnvelope<PhotographyStaffOption[]>>('/photography/eligible-photographers');
  },

  create(input: CreatePhotographySessionInput) {
    return apiRequest<ApiEnvelope<PhotographySessionRecord>>('/photography/sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateStatus(
    sessionId: string,
    status: Extract<PhotographySessionStatus, 'IN_PROGRESS' | 'CANCELLED'>,
    reason?: string,
  ) {
    return apiRequest<ApiEnvelope<PhotographySessionRecord>>(
      `/photography/sessions/${encodeURIComponent(sessionId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
      },
    );
  },

  // Original photograph management
  listRawPhotos(sessionId: string) {
    return apiRequest<ApiEnvelope<RawPhotoAsset[]>>(
      `/photography/sessions/${encodeURIComponent(sessionId)}/raw-photos`,
    );
  },

  createRawPhotoUploadIntent(
    sessionId: string,
    input: CreateRawPhotoUploadIntentInput,
  ) {
    return apiRequest<ApiEnvelope<RawPhotoUploadIntent>>(
      `/photography/sessions/${encodeURIComponent(sessionId)}/raw-photos/upload-intents`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  async uploadRawPhoto(
    sessionId: string,
    file: File,
    onProgress?: UploadProgressCallback,
  ) {
    const response = await photographyApi.createRawPhotoUploadIntent(sessionId, {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
    });

    const intent = response.data;
    await uploadToCloudinary(intent, file, onProgress);

    // Only the backend may verify and register an uploaded original.
    return photographyApi.completeRawPhotoUpload(intent.intentId);
  },

  completeRawPhotoUpload(intentId: string) {
    return apiRequest<ApiEnvelope<RawPhotoAsset>>(
      `/photography/raw-photos/${encodeURIComponent(intentId)}/complete`,
      { method: 'POST' },
    );
  },

  removeRawPhoto(sessionId: string, photoAssetId: string) {
    return apiRequest<ApiEnvelope<{
      id: string;
      originalFileName: string;
      status: 'ARCHIVED';
      removedFromBatch: boolean;
      cleanupPending: boolean;
      message: string;
    }>>(
      `/photography/sessions/${encodeURIComponent(sessionId)}/raw-photos/${encodeURIComponent(photoAssetId)}`,
      { method: 'DELETE' },
    );
  },

  submitRawPhotoBatch(sessionId: string) {
    return apiRequest<ApiEnvelope<RawPhotoSubmissionResult>>(
      `/photography/sessions/${encodeURIComponent(sessionId)}/raw-photos/submit`,
      { method: 'POST' },
    );
  },
};
