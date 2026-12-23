import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.js';
import {
  assignStaffRolesController,
  ownerBootstrapController,
  ownerSetupStatusController,
  pendingStaffController,
  refreshStaffSessionController,
  registerStaffController,
  staffLoginController,
  staffLogoutController,
  staffMeController,
  staffRolesController,
} from './auth.controller.js';

export const authRoutes = Router();
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Try again later.' },
});
const registrationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many registration attempts. Try again later.' },
});
const bootstrapRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many owner setup attempts. Try again later.' },
});

authRoutes.get('/owner/status', ownerSetupStatusController);
authRoutes.post('/owner/bootstrap', bootstrapRateLimit, ownerBootstrapController);
authRoutes.post('/staff/register', registrationRateLimit, registerStaffController);
authRoutes.post('/staff/login', authRateLimit, staffLoginController);
authRoutes.post('/staff/refresh', refreshStaffSessionController);
authRoutes.post('/staff/logout', staffLogoutController);
authRoutes.get('/staff/me', requireAuthenticatedUser, staffMeController);
authRoutes.get('/staff/pending', requireAuthenticatedUser, requirePermission('users.approvals.read'), pendingStaffController);
authRoutes.get('/staff/roles', requireAuthenticatedUser, requirePermission('users.approvals.read'), staffRolesController);
authRoutes.patch('/staff/:userId/roles', requireAuthenticatedUser, requirePermission('users.roles.assign'), assignStaffRolesController);
