import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../../common/errors/app-error.js';
import {
  completeRawPhotoUpload,
  createRawPhotoUploadIntent,
  getRawPhotoAssets,
  submitRawPhotoBatch,
} from './raw-photos.service.js';
import {
  createRawPhotoUploadIntentSchema,
  rawPhotoSessionParamSchema,
  rawPhotoUploadIntentParamSchema,
} from './raw-photos.schema.js';

/**
 * Reads the authenticated staff user ID set by the authentication middleware.
 * The route must be mounted behind requireAuthenticatedUser.
 */
function actorId(req: Request): string {
  const value = req.auth?.userId;
  if (!value) {
    throw new AppError('Authentication is required.', 401);
  }
  return value;
}

function requestMetadata(req: Request): {
  ipAddress?: string;
  userAgent?: string;
} {
  const userAgent = req.get('user-agent');
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}

/** POST /sessions/:sessionId/raw-photos/upload-intents */
export async function createRawPhotoUploadIntentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = rawPhotoSessionParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        'Invalid photography session ID.',
        400,
        params.error.flatten(),
      );
    }

    const body = createRawPhotoUploadIntentSchema.safeParse(req.body);
    if (!body.success) {
      throw new AppError(
        'Enter valid photo file details. The maximum file size is 512 MB.',
        400,
        body.error.flatten(),
      );
    }

    const data = await createRawPhotoUploadIntent(
      actorId(req),
      params.data.sessionId,
      body.data,
    );

    return res.status(201).json({
      success: true,
      message: 'Secure photo upload link created.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/** POST /raw-photos/:intentId/complete */
export async function completeRawPhotoUploadController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = rawPhotoUploadIntentParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        'Invalid photo upload ID.',
        400,
        params.error.flatten(),
      );
    }

    const data = await completeRawPhotoUpload(
      actorId(req),
      params.data.intentId,
      requestMetadata(req),
    );

    return res.status(200).json({
      success: true,
      message: 'Original photograph safely registered.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/** GET /sessions/:sessionId/raw-photos */
export async function listRawPhotoAssetsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = rawPhotoSessionParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        'Invalid photography session ID.',
        400,
        params.error.flatten(),
      );
    }

    const data = await getRawPhotoAssets(actorId(req), params.data.sessionId);

    return res.status(200).json({
      success: true,
      message: 'Original photographs retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /sessions/:sessionId/raw-photos/submit
 *
 * Submits all verified originals and completes the photography assignment.
 */
export async function submitRawPhotoBatchController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = rawPhotoSessionParamSchema.safeParse(req.params);

    if (!params.success) {
      throw new AppError(
        'Invalid photography session ID.',
        400,
        params.error.flatten(),
      );
    }

    const data = await submitRawPhotoBatch(
      actorId(req),
      params.data.sessionId,
      requestMetadata(req),
    );

    return res.status(200).json({
      success: true,
      message: 'Original photographs submitted and photography assignment completed.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}