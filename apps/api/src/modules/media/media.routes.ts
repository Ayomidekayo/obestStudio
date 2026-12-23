import { Router } from 'express';
import { requireAuthenticatedUser } from '../../common/middleware/require-auth.middleware.js';
import { createCloudinarySignatureController } from '../../modules/media/media.controller.ts';
import { requireCloudinaryUploadPermission } from './require-cloudinary-upload-permission.middleware.js';

export const mediaRoutes = Router();
mediaRoutes.post('/cloudinary/signature', requireAuthenticatedUser, requireCloudinaryUploadPermission, createCloudinarySignatureController);
