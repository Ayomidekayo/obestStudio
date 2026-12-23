import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import {
  createRoleController,
  listPermissionCatalogController,
  listRolesController,
  replaceRolePermissionsController,
  updateRoleController,
} from './roles.controller.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const rolesRoutes = Router();

rolesRoutes.use(requireAuthenticatedUser);
rolesRoutes.get('/permissions', requirePermission('roles.read'), listPermissionCatalogController);
rolesRoutes.get('/', requirePermission('roles.read'), listRolesController);
rolesRoutes.post('/', requirePermission('roles.manage'), createRoleController);
rolesRoutes.patch('/:roleId', requirePermission('roles.manage'), updateRoleController);
rolesRoutes.put('/:roleId/permissions', requirePermission('roles.manage'), replaceRolePermissionsController);
