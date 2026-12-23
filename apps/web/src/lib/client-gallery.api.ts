// import { apiRequest } from './api-client';
// import type { ApiEnvelope } from '../types';

// export interface CreatedClientGalleryLink {
//   id: string;
//   selectionLimit: number;
//   expiresAt: string;
//   createdAt: string;
//   bookingReference: string;
//   customerName: string;
//   customerEmail: string | null;
//   url: string;
// }

// export interface ClientGalleryLinkRecord {
//   id: string;
//   selectionLimit: number;
//   expiresAt: string;
//   revokedAt: string | null;
//   lastAccessedAt: string | null;
//   createdAt: string;
// }

// export interface PublicClientGalleryPhoto {
//   id: string;
//   originalFileName: string;
//   width: number | null;
//   height: number | null;
//   previewUrl: string | null;
//   selected: boolean;
//   locked: boolean;
// }


// export interface EditingEditorOption {
//   id: string;
//   firstName: string;
//   lastName: string;
//   email: string | null;
//   roleLabels: string[];
// }

// export interface BookingPhotoSelection {
//   id: string;
//   photoAssetId: string;
//   status: 'SELECTED' | 'ASSIGNED';
//   selectedAt: string;
//   photo: {
//     id: string;
//     originalFileName: string;
//     width: number | null;
//     height: number | null;
//     previewUrl: string | null;
//   };
// }

// export interface BookingSelectionReview {
//   bookingId: string;
//   bookingReference: string;
//   packageName: string;
//   customerName: string;
//   selectionLimit: number;
//   selectedCount: number;
//   assignedCount: number;
//   totalCount: number;
//   selections: BookingPhotoSelection[];
// }

// export interface CreateSelectionEditingAssignmentInput {
//   bookingId: string;
//   editorId: string;
//   photoAssetIds: string[];
//   title?: string;
//   instructions?: string;
//   priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
//   dueAt?: string;
// }

// export interface CreatedSelectionEditingAssignment {
//   id: string;
//   bookingId: string;
//   title: string;
//   instructions: string | null;
//   priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
//   status: string;
//   dueAt: string | null;
//   assignedAt: string;
//   assignedTo: EditingEditorOption;
//   items: Array<{
//     id: string;
//     status: string;
//     photoAsset: { id: string; originalFileName: string; width: number | null; height: number | null };
//   }>;
// }

// export interface PublicClientGallery {
//   bookingReference: string;
//   packageName: string;
//   customerName: string;
//   selectionLimit: number;
//   selectedCount: number;
//   expiresAt: string;
//   photos: PublicClientGalleryPhoto[];
// }

// export const clientGalleryApi = {
//   create(bookingId: string, expiresInDays = 7) {
//     return apiRequest<ApiEnvelope<CreatedClientGalleryLink>>(
//       `/photography/bookings/${encodeURIComponent(bookingId)}/gallery-links`,
//       {
//         method: 'POST',
//         body: JSON.stringify({ expiresInDays }),
//       },
//     );
//   },

//   list(bookingId: string) {
//     return apiRequest<ApiEnvelope<ClientGalleryLinkRecord[]>>(
//       `/photography/bookings/${encodeURIComponent(bookingId)}/gallery-links`,
//     );
//   },

//   revoke(galleryId: string) {
//     return apiRequest<ApiEnvelope<{ id: string; revokedAt: string; alreadyRevoked: boolean }>>(
//       `/photography/gallery-links/${encodeURIComponent(galleryId)}/revoke`,
//       { method: 'POST' },
//     );
//   },

//   listSelections(bookingId: string) {
//     return apiRequest<ApiEnvelope<BookingSelectionReview>>(
//       `/photography/bookings/${encodeURIComponent(bookingId)}/selections`,
//     );
//   },

//   eligibleEditors() {
//     return apiRequest<ApiEnvelope<EditingEditorOption[]>>('/photography/eligible-editors');
//   },

//   createEditingAssignmentFromSelections(input: CreateSelectionEditingAssignmentInput) {
//     return apiRequest<ApiEnvelope<CreatedSelectionEditingAssignment>>(
//       '/photography/selection-editing-assignments',
//       {
//         method: 'POST',
//         body: JSON.stringify(input),
//       },
//     );
//   },

//   getPublic(token: string) {
//     return apiRequest<ApiEnvelope<PublicClientGallery>>(
//       `/client-galleries/${encodeURIComponent(token)}`,
//     );
//   },

//   saveSelections(token: string, photoAssetIds: string[]) {
//     return apiRequest<ApiEnvelope<{
//       selectedIds: string[];
//       selectedCount: number;
//       selectionLimit: number;
//     }>>(
//       `/client-galleries/${encodeURIComponent(token)}/selections`,
//       {
//         method: 'PUT',
//         body: JSON.stringify({ photoAssetIds }),
//       },
//     );
//   },
// };import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';
import { apiRequest } from './api-client';

export interface CreatedClientGalleryLink {
  id: string;
  selectionLimit: number;
  expiresAt: string;
  createdAt: string;
  bookingReference: string;
  customerName: string;
  customerEmail: string | null;
  url: string;
}

export interface ClientGalleryLinkRecord {
  id: string;
  selectionLimit: number;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface PublicClientGalleryPhoto {
  id: string;
  originalFileName: string;
  width: number | null;
  height: number | null;
  previewUrl: string | null;
  selected: boolean;
  locked: boolean;
}


export interface EditingEditorOption {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
}

export interface BookingPhotoSelection {
  id: string;
  photoAssetId: string;
  status: 'SELECTED' | 'ASSIGNED';
  selectedAt: string;
  photo: {
    id: string;
    originalFileName: string;
    width: number | null;
    height: number | null;
    previewUrl: string | null;
  };
}

export interface BookingSelectionReview {
  bookingId: string;
  bookingReference: string;
  packageName: string;
  customerName: string;
  selectionLimit: number;
  selectedCount: number;
  assignedCount: number;
  totalCount: number;
  selections: BookingPhotoSelection[];
}

export interface CreateSelectionEditingAssignmentInput {
  bookingId: string;
  editorId: string;
  photoAssetIds: string[];
  title?: string;
  instructions?: string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  dueAt?: string;
}

export interface CreatedSelectionEditingAssignment {
  id: string;
  bookingId: string;
  title: string;
  instructions: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: string;
  dueAt: string | null;
  assignedAt: string;
  assignedTo: EditingEditorOption;
  items: Array<{
    id: string;
    status: string;
    photoAsset: { id: string; originalFileName: string; width: number | null; height: number | null };
  }>;
}

export interface PublicClientGallery {
  bookingReference: string;
  packageName: string;
  customerName: string;
  selectionLimit: number;
  selectedCount: number;
  expiresAt: string;
  photos: PublicClientGalleryPhoto[];
}

export const clientGalleryApi = {
  create(bookingId: string, expiresInDays = 7) {
    return apiRequest<ApiEnvelope<CreatedClientGalleryLink>>(
      `/photography/bookings/${encodeURIComponent(bookingId)}/gallery-links`,
      {
        method: 'POST',
        body: JSON.stringify({ expiresInDays }),
      },
    );
  },

  list(bookingId: string) {
    return apiRequest<ApiEnvelope<ClientGalleryLinkRecord[]>>(
      `/photography/bookings/${encodeURIComponent(bookingId)}/gallery-links`,
    );
  },

  revoke(galleryId: string) {
    return apiRequest<ApiEnvelope<{ id: string; revokedAt: string; alreadyRevoked: boolean }>>(
      `/photography/gallery-links/${encodeURIComponent(galleryId)}/revoke`,
      { method: 'POST' },
    );
  },

  listSelections(bookingId: string) {
    return apiRequest<ApiEnvelope<BookingSelectionReview>>(
      `/photography/bookings/${encodeURIComponent(bookingId)}/selections`,
    );
  },

  eligibleEditors() {
    return apiRequest<ApiEnvelope<EditingEditorOption[]>>('/photography/eligible-editors');
  },

  createEditingAssignmentFromSelections(input: CreateSelectionEditingAssignmentInput) {
    return apiRequest<ApiEnvelope<CreatedSelectionEditingAssignment>>(
      '/photography/selection-editing-assignments',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  getPublic(token: string) {
    return apiRequest<ApiEnvelope<PublicClientGallery>>(
      `/client-galleries/${encodeURIComponent(token)}`,
    );
  },

  saveSelections(token: string, photoAssetIds: string[]) {
    return apiRequest<ApiEnvelope<{
      selectedIds: string[];
      selectedCount: number;
      selectionLimit: number;
    }>>(
      `/client-galleries/${encodeURIComponent(token)}/selections`,
      {
        method: 'PUT',
        body: JSON.stringify({ photoAssetIds }),
      },
    );
  },
};

