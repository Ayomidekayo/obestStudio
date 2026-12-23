import { apiRequest } from './api-client';
import type { ApiEnvelope } from '../types';

export interface PhotoDeliveryLinkRecord {
  id: string;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
  photoCount: number;
}

export interface EligiblePhotoDeliveryBooking {
  id: string;
  reference: string;
  packageName: string;
  customer: { firstName: string; lastName: string | null; email: string | null };
  approvedPhotoCount: number;
  links: PhotoDeliveryLinkRecord[];
}

export interface CreatedPhotoDeliveryLink {
  id: string;
  bookingId: string;
  bookingReference: string;
  packageName: string;
  customerName: string;
  customerEmail: string | null;
  photoCount: number;
  expiresAt: string;
  createdAt: string;
  url: string;
}

export interface PublicPhotoDelivery {
  bookingReference: string;
  packageName: string;
  customerName: string;
  expiresAt: string;
  photoCount: number;
  photos: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    previewUrl: string;
    previewExpiresAt: string;
  }>;
}

export const photoDeliveryApi = {
  eligibleBookings() {
    return apiRequest<ApiEnvelope<EligiblePhotoDeliveryBooking[]>>(
      '/photography/photo-deliveries/eligible-bookings',
    );
  },

  create(bookingId: string, expiresInDays = 14) {
    return apiRequest<ApiEnvelope<CreatedPhotoDeliveryLink>>(
      `/photography/bookings/${encodeURIComponent(bookingId)}/delivery-links`,
      { method: 'POST', body: JSON.stringify({ expiresInDays }) },
    );
  },

  list(bookingId: string) {
    return apiRequest<ApiEnvelope<PhotoDeliveryLinkRecord[]>>(
      `/photography/bookings/${encodeURIComponent(bookingId)}/delivery-links`,
    );
  },

  revoke(deliveryId: string) {
    return apiRequest<ApiEnvelope<{ id: string; revokedAt: string; alreadyRevoked: boolean }>>(
      `/photography/delivery-links/${encodeURIComponent(deliveryId)}/revoke`,
      { method: 'POST' },
    );
  },

  getPublic(token: string) {
    return apiRequest<ApiEnvelope<PublicPhotoDelivery>>(
      `/photo-deliveries/${encodeURIComponent(token)}`,
    );
  },

  createDownloadUrl(token: string, deliveryItemId: string) {
    return apiRequest<ApiEnvelope<{
      id: string;
      fileName: string;
      downloadUrl: string;
      expiresAt: string;
    }>>(
      `/photo-deliveries/${encodeURIComponent(token)}/items/${encodeURIComponent(deliveryItemId)}/download`,
      { method: 'POST' },
    );
  },
};
