import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.js';
import {
  getHomepageAnnouncementSettingController,
  updateHomepageAnnouncementController,
} from './site-settings.controller.js';

export const siteSettingsRoutes = Router();
siteSettingsRoutes.get('/homepage-announcement', requireAuthenticatedUser, requirePermission('announcements.manage'), getHomepageAnnouncementSettingController);
siteSettingsRoutes.patch('/homepage-announcement/:announcementId', requireAuthenticatedUser, requirePermission('announcements.manage'), updateHomepageAnnouncementController);
