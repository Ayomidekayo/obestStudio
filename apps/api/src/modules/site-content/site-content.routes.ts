import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.js';
import {
  createSitePageSectionController,
  deleteSitePageSectionController,
  getSitePageController,
  listSitePagesController,
  saveSitePageController,
  updateSitePageSectionController,
} from './site-content.controller.js';

export const siteContentRoutes = Router();
siteContentRoutes.use(requireAuthenticatedUser, requirePermission('website.content.manage'));
siteContentRoutes.get('/pages', listSitePagesController);
siteContentRoutes.get('/pages/:slug', getSitePageController);
siteContentRoutes.put('/pages/:slug', saveSitePageController);
siteContentRoutes.post('/pages/:slug/sections', createSitePageSectionController);
siteContentRoutes.patch('/sections/:sectionId', updateSitePageSectionController);
siteContentRoutes.delete('/sections/:sectionId', deleteSitePageSectionController);
