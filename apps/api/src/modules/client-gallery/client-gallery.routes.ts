import { Router } from 'express';

import {
  createClientGalleryLinkController,
  getPublicClientGalleryController,
  listClientGalleryLinksController,
  revokeClientGalleryLinkController,
  savePublicClientGallerySelectionsController,
} from './client-gallery.controller.js';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.ts';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const staffClientGalleryRoutes = Router();
staffClientGalleryRoutes.use(requireAuthenticatedUser);
staffClientGalleryRoutes.use(requirePermission('photos.selection.manage'));
staffClientGalleryRoutes.post('/bookings/:bookingId/gallery-links', createClientGalleryLinkController);
staffClientGalleryRoutes.get('/bookings/:bookingId/gallery-links', listClientGalleryLinksController);
staffClientGalleryRoutes.post('/gallery-links/:galleryId/revoke', revokeClientGalleryLinkController);

export const publicClientGalleryRoutes = Router();
publicClientGalleryRoutes.get('/:token', getPublicClientGalleryController);
publicClientGalleryRoutes.put('/:token/selections', savePublicClientGallerySelectionsController);
