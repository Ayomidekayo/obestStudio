import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  createPublicBookingController,
  getPublicCatalogController,
  getPublicHomepageController,
  verifyPublicPaymentController,
} from './public.controller.js';

export const publicRoutes = Router();

const publicBookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many booking requests. Please wait a little and try again.' },
});

publicRoutes.get('/homepage', getPublicHomepageController);
publicRoutes.get('/catalog', getPublicCatalogController);
publicRoutes.get('/payments/verify/:reference', verifyPublicPaymentController);
publicRoutes.post('/bookings', publicBookingLimiter, createPublicBookingController);
