import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';

import {
  createPhotographySessionController,
  listEligiblePhotographersController,
  listMyPhotographySessionsController,
  listPhotographySessionsController,
  updatePhotographySessionStatusController,
} from './photography.controller.js';
import { requirePermission } from '../../common/middleware/require-permission.middleware.ts';

export const photographyRoutes = Router();

photographyRoutes.use(requireAuthenticatedUser);

photographyRoutes.get('/sessions/mine', requirePermission('sessions.read'), listMyPhotographySessionsController);
photographyRoutes.get('/sessions', requirePermission('sessions.manage'), listPhotographySessionsController);
photographyRoutes.get('/eligible-photographers', requirePermission('sessions.manage'), listEligiblePhotographersController);
photographyRoutes.post('/sessions', requirePermission('sessions.manage'), createPhotographySessionController);

// The service enforces either sessions.manage or ownership plus sessions.update_own.
photographyRoutes.patch('/sessions/:sessionId/status', updatePhotographySessionStatusController);
