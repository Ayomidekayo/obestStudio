import { Router } from 'express';
import { requireAuthenticatedUser } from '../../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../../common/middleware/require-permission.middleware.js';
import {
  createPhotoDeliveryLinkController,
  createPublicPhotoDeliveryDownloadController,
  getPublicPhotoDeliveryController,
  listEligiblePhotoDeliveryBookingsController,
  listPhotoDeliveryLinksController,
  revokePhotoDeliveryLinkController,
} from './photo-delivery.controller.js';

export const staffPhotoDeliveryRoutes = Router();
staffPhotoDeliveryRoutes.use(requireAuthenticatedUser);
staffPhotoDeliveryRoutes.use(requirePermission('photos.approve'));
staffPhotoDeliveryRoutes.get('/photo-deliveries/eligible-bookings', listEligiblePhotoDeliveryBookingsController);
staffPhotoDeliveryRoutes.post('/bookings/:bookingId/delivery-links', createPhotoDeliveryLinkController);
staffPhotoDeliveryRoutes.get('/bookings/:bookingId/delivery-links', listPhotoDeliveryLinksController);
staffPhotoDeliveryRoutes.post('/delivery-links/:deliveryId/revoke', revokePhotoDeliveryLinkController);

export const publicPhotoDeliveryRoutes = Router();
publicPhotoDeliveryRoutes.get('/:token', getPublicPhotoDeliveryController);
publicPhotoDeliveryRoutes.post('/:token/items/:deliveryItemId/download', createPublicPhotoDeliveryDownloadController);
