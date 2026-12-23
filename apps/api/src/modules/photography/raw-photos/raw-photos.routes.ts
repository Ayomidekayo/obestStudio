import { Router } from 'express';

import {
  completeRawPhotoUploadController,
  createRawPhotoUploadIntentController,
  listRawPhotoAssetsController,
  submitRawPhotoBatchController,
} from './raw-photos.controller.js';

export const rawPhotoRoutes = Router();

// List original photographs.
rawPhotoRoutes.get(
  '/sessions/:sessionId/raw-photos',
  listRawPhotoAssetsController,
);

// Create a signed Cloudinary upload intent.
rawPhotoRoutes.post(
  '/sessions/:sessionId/raw-photos/upload-intents',
  createRawPhotoUploadIntentController,
);

// Verify and register an individual original.
rawPhotoRoutes.post(
  '/raw-photos/:intentId/complete',
  completeRawPhotoUploadController,
);

// Submit all verified originals and complete the photography assignment.
rawPhotoRoutes.post(
  '/sessions/:sessionId/raw-photos/submit',
  submitRawPhotoBatchController,
);