import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import {
  createRole,
  getPermissionCatalog,
  getRoles,
  updateRole,
  updateRolePermissions,
} from './roles.service.js';
import {
  createRoleSchema,
  replaceRolePermissionsSchema,
  roleIdParamSchema,
  updateRoleSchema,
} from './roles.schema.js';

function requestMetadata(req: Request) {
  const userAgent = req.get('user-agent');
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}

function actorId(req: Request): string {
  const value = req.auth?.userId;
  if (!value) throw new AppError('Authentication is required.', 401);
  return value;
}

export async function listRolesController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getRoles();
    return res.status(200).json({ success: true, message: 'Roles retrieved.', data });
  } catch (error) { return next(error); }
}

export async function listPermissionCatalogController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getPermissionCatalog();
    return res.status(200).json({ success: true, message: 'Permission catalogue retrieved.', data });
  } catch (error) { return next(error); }
}

export async function createRoleController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const body = createRoleSchema.safeParse(req.body);

    if (!body.success) {
      throw new AppError(
        'Enter valid role details.',
        400,
        body.error.flatten(),
      );
    }

    const input = {
      name: body.data.name,
      ...(body.data.description !== undefined
        ? { description: body.data.description }
        : {}),
    };

    const data = await createRole(
      actorId(req),
      input,
      requestMetadata(req),
    );

    return res.status(201).json({
      success: true,
      message: 'Custom role created.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
export async function updateRoleController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = roleIdParamSchema.safeParse(req.params);

    if (!params.success) {
      throw new AppError(
        'Invalid role ID.',
        400,
        params.error.flatten(),
      );
    }

    const body = updateRoleSchema.safeParse(req.body);

    if (!body.success) {
      throw new AppError(
        'Enter valid role details.',
        400,
        body.error.flatten(),
      );
    }

    const input = {
      ...(body.data.name !== undefined
        ? { name: body.data.name }
        : {}),
      ...(body.data.description !== undefined
        ? { description: body.data.description }
        : {}),
    };

    const data = await updateRole(
      params.data.roleId,
      actorId(req),
      input,
      requestMetadata(req),
    );

    return res.status(200).json({
      success: true,
      message: 'Role details updated.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function replaceRolePermissionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = roleIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid role ID.', 400, params.error.flatten());
    const body = replaceRolePermissionsSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Select valid role permissions.', 400, body.error.flatten());
    const data = await updateRolePermissions(params.data.roleId, actorId(req), body.data, requestMetadata(req));
    return res.status(200).json({ success: true, message: 'Role permissions updated.', data });
  } catch (error) { return next(error); }
}
