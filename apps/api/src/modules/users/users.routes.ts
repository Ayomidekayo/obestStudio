import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';

import { listStaffAccountsController, updateStaffRolesController, updateStaffStatusController } from './users.controller.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const usersRoutes = Router();

usersRoutes.use(requireAuthenticatedUser);
usersRoutes.get('/', requirePermission('users.read'), listStaffAccountsController);
usersRoutes.patch('/:userId/roles', requirePermission('users.roles.assign'), updateStaffRolesController);
usersRoutes.patch('/:userId/status', requirePermission('users.access.manage'), updateStaffStatusController);
