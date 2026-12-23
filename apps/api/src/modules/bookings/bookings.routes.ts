import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';

import { getBookingController, listBookingsController, updateBookingStatusController } from './bookings.controller.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const bookingsRoutes = Router();
bookingsRoutes.use(requireAuthenticatedUser);
bookingsRoutes.get('/', requirePermission('bookings.read'), listBookingsController);
bookingsRoutes.get('/:bookingId', requirePermission('bookings.read'), getBookingController);
bookingsRoutes.patch('/:bookingId/status', requirePermission('bookings.update'), updateBookingStatusController);
