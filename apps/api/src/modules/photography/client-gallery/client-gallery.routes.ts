import { Router } from 'express';
import {
  createGalleryLinkController,
  getPublicGalleryController,
  listGalleryLinksController,
  revokeGalleryLinkController,
  updatePublicGallerySelectionsController,
} from './client-gallery.controller.js';

// Public, token-authenticated endpoints. The URL token is the credential.
export const publicClientGalleryRoutes = Router();
publicClientGalleryRoutes.get('/:token', getPublicGalleryController);
publicClientGalleryRoutes.put('/:token/selections', updatePublicGallerySelectionsController);

// These routes are mounted only after staff authentication and permission checks.
export const staffClientGalleryRoutes = Router();
staffClientGalleryRoutes.post('/bookings/:bookingId/gallery-links', createGalleryLinkController);
staffClientGalleryRoutes.get('/bookings/:bookingId/gallery-links', listGalleryLinksController);
staffClientGalleryRoutes.post('/gallery-links/:galleryId/revoke', revokeGalleryLinkController);
