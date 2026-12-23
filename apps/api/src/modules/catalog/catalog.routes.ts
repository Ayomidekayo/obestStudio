import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';

import {
  createCategoryController,
  createPackageController,
  listCategoriesController,
  listPackagesController,
  updateCategoryController,
  updateCategoryImageController,
  updateCategoryStatusController,
  updatePackageController,
  updatePackageImageController,
  updatePackageStatusController,
} from './catalog.controller.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const catalogRoutes = Router();
catalogRoutes.use(requireAuthenticatedUser);

catalogRoutes.get('/categories', requirePermission('services.manage'), listCategoriesController);
catalogRoutes.post('/categories', requirePermission('services.manage'), createCategoryController);
catalogRoutes.put('/categories/:categoryId', requirePermission('services.manage'), updateCategoryController);
catalogRoutes.patch('/categories/:categoryId/image', requirePermission('services.manage'), updateCategoryImageController);
catalogRoutes.patch('/categories/:categoryId/status', requirePermission('services.manage'), updateCategoryStatusController);

catalogRoutes.get('/packages', requirePermission('packages.manage'), listPackagesController);
catalogRoutes.post('/packages', requirePermission('packages.manage'), createPackageController);
catalogRoutes.put('/packages/:packageId', requirePermission('packages.manage'), updatePackageController);
catalogRoutes.patch('/packages/:packageId/image', requirePermission('packages.manage'), updatePackageImageController);
catalogRoutes.patch('/packages/:packageId/status', requirePermission('packages.manage'), updatePackageStatusController);
