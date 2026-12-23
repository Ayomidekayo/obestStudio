import { Router } from 'express';
import { removeRawPhotoBeforeSubmissionController } from './raw-photo-removal.controller.js';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.ts';

export const rawPhotoRemovalRoutes = Router();
rawPhotoRemovalRoutes.use(requireAuthenticatedUser);

// DELETE /api/v1/photography/sessions/:sessionId/raw-photos/:photoAssetId
rawPhotoRemovalRoutes.delete(
  '/sessions/:sessionId/raw-photos/:photoAssetId',
  removeRawPhotoBeforeSubmissionController,
);
