import type { Request, Response, NextFunction } from 'express';

import { removeRawPhotoBeforeSubmission } from './raw-photo-removal.service.js';
import { AppError } from '../../common/errors/app-error.ts';

function requiredUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
  return value;
}

export async function removeRawPhotoBeforeSubmissionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const actorId = req.auth?.userId;
    if (!actorId) throw new AppError('Authentication is required.', 401);

    const sessionId = requiredUuid(req.params.sessionId, 'session ID');
    const photoAssetId = requiredUuid(req.params.photoAssetId, 'photograph ID');

    const data = await removeRawPhotoBeforeSubmission({ actorId, sessionId, photoAssetId });
    return res.status(200).json({
      success: true,
      message: data.message,
      data,
    });
  } catch (error) {
    return next(error);
  }
}
