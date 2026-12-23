import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { prisma } from '../../database/prisma.js';

export function requirePermission(permissionCode: string): RequestHandler {
  return async (req, _res, next) => {
    try {
      const userId = req.auth?.userId;
      if (!userId) throw new AppError('Authentication is required.', 401);
      const assignment = await prisma.userRole.findFirst({
        where: {
          userId,
          role: {
            isActive: true,
            permissions: { some: { permission: { code: permissionCode } } },
          },
        },
      select: { userId: true },
      });
      if (!assignment) throw new AppError('You do not have permission to perform this action.', 403);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
