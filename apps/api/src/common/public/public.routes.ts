import { Router } from 'express';
import {
  createPublicBookingController,
  getPublicHomepageController,
} from './public.controller.js';
import { getPublicSitePageController } from '../../modules/site-content/site-content.controller.ts';


export const publicRoutes = Router();

publicRoutes.get('/homepage', getPublicHomepageController);
publicRoutes.post('/bookings', createPublicBookingController);
publicRoutes.get('/pages/:slug', getPublicSitePageController);
