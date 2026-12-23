import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export type EditingReviewStatus =
  | 'SUBMITTED_FOR_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'READY_FOR_DELIVERY';

export interface EditingReviewQueueItem {
  id: string;
  title: string;
  status: EditingReviewStatus;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  dueAt: string | null;
  assignedAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  booking: {
    reference: string;
    packageNameSnapshot: string;
    client: { firstName: string; lastName: string | null };
  };
  assignedTo: { id: string; firstName: string; lastName: string; email: string | null };
  photoCount: number;
  editedPhotoCount: number;
  approvedPhotoCount: number;
  latestReview: { taskItemId: string | null; decision: string; notes: string | null; createdAt: string } | null;
}

export interface EditingReviewPhotoItem {
  id: string;
  status: string;
  photo: {
    id: string;
    originalFileName: string;
    width: number | null;
    height: number | null;
    previewUrl: string | null;
  };
  currentRevision: {
    id: string;
    version: number;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    notes: string | null;
    createdAt: string;
    previewUrl: string | null;
    previewExpiresAt: string | null;
  } | null;
}

export interface EditingReviewAssignment {
  id: string;
  bookingId: string;
  title: string;
  instructions: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: EditingReviewStatus | 'ASSIGNED' | 'IN_PROGRESS' | 'LOCKED' | 'CANCELLED';
  dueAt: string | null;
  assignedAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  booking: {
    reference: string;
    packageNameSnapshot: string;
    client: { firstName: string; lastName: string | null; email: string | null };
  };
  assignedTo: { id: string; firstName: string; lastName: string; email: string | null };
  assignedBy: { id: string; firstName: string; lastName: string };
  items: EditingReviewPhotoItem[];
  reviews: Array<{
    id: string;
    taskItemId: string | null;
    decision: string;
    notes: string | null;
    createdAt: string;
    reviewedBy: { firstName: string; lastName: string };
  }>;
}

export const editingReviewApi = {
  listQueue() {
    return apiRequest<ApiEnvelope<EditingReviewQueueItem[]>>(
      '/photography/editing-reviews/queue',
    );
  },

  getAssignment(assignmentId: string) {
    return apiRequest<ApiEnvelope<EditingReviewAssignment>>(
      `/photography/editing-reviews/${encodeURIComponent(assignmentId)}`,
    );
  },

  approvePhoto(assignmentId: string, taskItemId: string, notes?: string) {
    return apiRequest<ApiEnvelope<{
      id: string;
      taskItemId: string;
      itemStatus: 'APPROVED';
      assignmentStatus: 'SUBMITTED_FOR_REVIEW' | 'REVISION_REQUESTED' | 'APPROVED';
      approvedAt: string | null;
      awaitingReviewCount: number;
      revisionCount: number;
    }>>(
      `/photography/editing-reviews/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(taskItemId)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify(notes?.trim() ? { notes: notes.trim() } : {}),
      },
    );
  },

  requestPhotoRevision(assignmentId: string, taskItemId: string, notes: string) {
    return apiRequest<ApiEnvelope<{
      id: string;
      taskItemId: string;
      itemStatus: 'REVISION_REQUESTED';
      assignmentStatus: 'SUBMITTED_FOR_REVIEW' | 'REVISION_REQUESTED';
      notes: string;
    }>>(
      `/photography/editing-reviews/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(taskItemId)}/request-revision`,
      {
        method: 'POST',
        body: JSON.stringify({ notes: notes.trim() }),
      },
    );
  },
};
