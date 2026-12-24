import { AppError } from '../../../common/errors/app-error.js';
import { createPreviewReadUrl } from '../previews/photo-preview.storage.ts';

import {
  createClientGalleryLinkRecord,
  findPublicGallery,
  listClientGalleryLinks,
  revokeClientGalleryLinkRecord,
  savePublicGallerySelections,
} from './client-gallery.repository.js';
import type { CreateGalleryLinkInput, UpdateGallerySelectionsInput } from './client-gallery.schema.js';

function throwGalleryError(kind: string): never {
  switch (kind) {
    case 'BOOKING_NOT_FOUND': throw new AppError('Booking not found.', 404);
    case 'BOOKING_CANCELLED': throw new AppError('A gallery cannot be created for a cancelled booking.', 409);
    case 'PACKAGE_HAS_NO_INCLUDED_PHOTOS': throw new AppError('This package does not include client photo selections. Check the package photo allowance first.', 409);
    case 'NO_READY_PREVIEWS': throw new AppError('There are no ready proof previews for this booking yet. Upload photographs and wait for preview processing.', 409);
    case 'GALLERY_NOT_FOUND': throw new AppError('Client gallery link not found.', 404);
    case 'GALLERY_UNAVAILABLE': throw new AppError('This gallery link is invalid, expired or has been revoked.', 410);
    case 'INVALID_SELECTION': throw new AppError('One or more selected photographs are unavailable for this booking.', 400);
    case 'SELECTION_LIMIT_REACHED': throw new AppError('The package photo selection limit has been reached.', 409);
    case 'SELECTION_CONFLICT': throw new AppError('Another selection update happened at the same time. Refresh the gallery and try again.', 409);
    default: throw new AppError('The client gallery operation could not be completed.', 400);
  }
}

export async function createGalleryLink(actorId: string, bookingId: string, data: CreateGalleryLinkInput) {
  const result = await createClientGalleryLinkRecord({ actorId, bookingId, data });
  if (result.kind !== 'OK') throwGalleryError(result.kind);
  return {
    id: result.link.id,
    token: result.token,
    accessPath: `/gallery/${result.token}`,
    bookingReference: result.booking.reference,
    clientName: result.booking.clientName,
    selectionLimit: result.link.selectionLimit,
    expiresAt: result.link.expiresAt,
    createdAt: result.link.createdAt,
  };
}

export async function getGalleryLinks(bookingId: string) {
  return listClientGalleryLinks(bookingId);
}

export async function revokeGalleryLink(actorId: string, galleryId: string) {
  const result = await revokeClientGalleryLinkRecord({ actorId, galleryId });
  if (result.kind !== 'OK') throwGalleryError(result.kind);
  return { revoked: true, alreadyRevoked: result.alreadyRevoked };
}

export async function getPublicGallery(token: string) {
  const result = await findPublicGallery(token);
  if (result.kind !== 'OK') throwGalleryError(result.kind);

  const assets = await Promise.all(result.gallery.assets.map(async (asset) => ({
    id: asset.id,
    fileName: asset.originalFileName,
    width: asset.width,
    height: asset.height,
    previewStatus: asset.previewStatus,
    previewUrl: asset.previewStatus === 'READY' && asset.previewStorageKey
      ? await createPreviewReadUrl(asset.previewStorageKey)
      : null,
  })));

  const selectedPhotoAssetIds = result.gallery.selections
    .filter((selection) => selection.status === 'SELECTED')
    .map((selection) => selection.photoAssetId);
  const assignedPhotoAssetIds = result.gallery.selections
    .filter((selection) => selection.status === 'ASSIGNED')
    .map((selection) => selection.photoAssetId);

  return {
    bookingReference: result.gallery.bookingReference,
    clientName: result.gallery.clientName,
    selectionLimit: result.gallery.selectionLimit,
    expiresAt: result.gallery.expiresAt,
    assets,
    selectedPhotoAssetIds,
    assignedPhotoAssetIds,
    selectedCount: selectedPhotoAssetIds.length + assignedPhotoAssetIds.length,
  };
}

export async function updatePublicGallerySelections(token: string, data: UpdateGallerySelectionsInput) {
  const result = await savePublicGallerySelections({ token, data });
  if (result.kind !== 'OK') throwGalleryError(result.kind);
  return result;
}
