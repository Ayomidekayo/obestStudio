
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../common/errors/app-error.js';

import {
  getStaffDirectory,
  updateStaffRoles,
  updateStaffStatus,
} from './users.service.js';

import {
  listStaffQuerySchema,
  updateStaffRolesSchema,
  updateStaffStatusSchema,
  userIdParamSchema,
} from './users.schema.js';

function requestMetadata(req: Request) {
  const userAgent = req.get('user-agent');

  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}

export async function listStaffAccountsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = listStaffQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      throw new AppError(
        'Invalid staff directory filters.',
        400,
        parsed.error.flatten(),
      );
    }

    // Remove role from the parsed object so undefined is never passed.
    const { role, ...filters } = parsed.data;

    const data = await getStaffDirectory({
      ...filters,
      ...(role !== undefined ? { role } : {}),
    });

    return res.status(200).json({
      success: true,
      message: 'Staff directory retrieved.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateStaffRolesController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const actorId = req.auth?.userId;

    if (!actorId) {
      throw new AppError('Authentication is required.', 401);
    }

    const params = userIdParamSchema.safeParse(req.params);

    if (!params.success) {
      throw new AppError(
        'Invalid staff account ID.',
        400,
        params.error.flatten(),
      );
    }

    const body = updateStaffRolesSchema.safeParse(req.body);

    if (!body.success) {
      throw new AppError(
        'Select valid staff roles.',
        400,
        body.error.flatten(),
      );
    }

    const data = await updateStaffRoles(
      params.data.userId,
      actorId,
      body.data,
      requestMetadata(req),
    );

    return res.status(200).json({
      success: true,
      message: 'Staff roles updated. Their existing sessions have been revoked.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateStaffStatusController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const actorId = req.auth?.userId;

    if (!actorId) {
      throw new AppError('Authentication is required.', 401);
    }

    const params = userIdParamSchema.safeParse(req.params);

    if (!params.success) {
      throw new AppError(
        'Invalid staff account ID.',
        400,
        params.error.flatten(),
      );
    }

    const body = updateStaffStatusSchema.safeParse(req.body);

    if (!body.success) {
      throw new AppError(
        'Choose a valid account status.',
        400,
        body.error.flatten(),
      );
    }

    const data = await updateStaffStatus(
      params.data.userId,
      actorId,
      body.data,
      requestMetadata(req),
    );

    return res.status(200).json({
      success: true,
      message:
        body.data.status === 'SUSPENDED'
          ? 'Staff account suspended.'
          : 'Staff account reactivated.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
