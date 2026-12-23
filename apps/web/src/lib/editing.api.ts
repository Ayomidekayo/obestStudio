import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type EditingAssignmentStatus =
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'SUBMITTED_FOR_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'LOCKED'
  | 'READY_FOR_DELIVERY'
  | 'CANCELLED';

export type EditingTaskItemStatus =
  | 'WAITING'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'REVISION_REQUESTED'
  | 'APPROVED';

export interface EditingTaskPhoto {
  id: string;
  originalFileName: string;
  width: number | null;
  height: number | null;
  previewUrl: string | null;
}

export interface EditingTaskItem {
  id: string;
  status: EditingTaskItemStatus | string;
  photo: EditingTaskPhoto;
}

export interface EditingAssignment {
  id: string;
  bookingId: string;
  title: string;
  instructions: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: EditingAssignmentStatus;
  dueAt: string | null;
  assignedAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  booking: {
    reference: string;
    packageNameSnapshot: string;
    client: {
      firstName: string;
      lastName: string | null;
    };
  };
  assignedBy: {
    firstName: string;
    lastName: string;
  };
  items: EditingTaskItem[];
  reviews: Array<{
    taskItemId: string | null;
    decision: string;
    notes: string | null;
    createdAt: string;
  }>;
}

export interface CreateEditedPhotoUploadIntentInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Signed instructions for uploading an edited image directly to Cloudinary. */
export interface EditedPhotoUploadIntent {
  intentToken: string;
  fileName: string;
  sizeBytes: number;
  uploadUrl: string;
  method: 'POST';
  resourceType: 'image';
  uploadFields: Record<string, string>;
  expiresAt: string;
}

export interface CompletedEditedPhotoUpload {
  id: string;
  taskItemId: string;
  version: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  alreadyCompleted?: boolean;
}

export interface EditingSubmissionResult {
  id: string;
  status: 'SUBMITTED_FOR_REVIEW';
  submittedAt: string;
  itemCount: number;
}

export const editingApi = {
  listMine() {
    return apiRequest<ApiEnvelope<EditingAssignment[]>>(
      '/photography/editing-assignments/mine',
    );
  },

  getMine(assignmentId: string) {
    return apiRequest<ApiEnvelope<EditingAssignment>>(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}`,
    );
  },

  start(assignmentId: string) {
    return apiRequest<
      ApiEnvelope<{
        id: string;
        status: string;
        startedAt: string;
        alreadyStarted: boolean;
      }>
    >(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}/start`,
      { method: 'POST' },
    );
  },

  getOriginalDownloadUrl(assignmentId: string, taskItemId: string) {
    return apiRequest<
      ApiEnvelope<{
        taskItemId: string;
        fileName: string;
        downloadUrl: string;
        expiresAt: string;
      }>
    >(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(taskItemId)}/original-download`,
    );
  },

  createEditedPhotoUploadIntent(
    assignmentId: string,
    taskItemId: string,
    input: CreateEditedPhotoUploadIntentInput,
  ) {
    return apiRequest<ApiEnvelope<EditedPhotoUploadIntent>>(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(taskItemId)}/upload-intents`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  completeEditedPhotoUpload(
    assignmentId: string,
    taskItemId: string,
    intentToken: string,
  ) {
    return apiRequest<ApiEnvelope<CompletedEditedPhotoUpload>>(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(taskItemId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({ intentToken }),
      },
    );
  },

  submitForReview(assignmentId: string) {
    return apiRequest<ApiEnvelope<EditingSubmissionResult>>(
      `/photography/editing-assignments/${encodeURIComponent(assignmentId)}/submit`,
      { method: 'POST' },
    );
  },
};
