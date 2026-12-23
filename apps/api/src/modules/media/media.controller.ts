import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.ts';

import { createCloudinaryUploadSignature } from '../../common/media/media.service.ts';
import { cloudinarySignatureSchema } from '../../common/media/media.schema.ts';

export async function createCloudinarySignatureController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = cloudinarySignatureSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Choose a valid upload category.', 400, parsed.error.flatten());
    const data = createCloudinaryUploadSignature(parsed.data.assetType);
    return res.status(200).json({ success: true, data });
  } catch (error) { return next(error); }
}
