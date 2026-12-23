import type { RequestHandler } from 'express';
import { jwtVerify } from 'jose';
import { env } from '../../config/env.js';
import { AppError } from '../errors/app-error.js';
import { findCurrentUserStatus } from '../../modules/auth/auth.repository.js';

export const requireAuthenticatedUser: RequestHandler = async (req, _res, next) => {
  try {
    const authorization = req.get('authorization');
    const [scheme, bearerToken] = authorization?.split(' ') ?? [];
    const cookieToken = req.cookies?.obest_staff_access;
    const token = typeof cookieToken === 'string' ? cookieToken : (scheme?.toLowerCase() === 'bearer' ? bearerToken : undefined);
    const secret = env.JWT_ACCESS_SECRET;
    if (!token || !secret || secret.toLowerCase().includes('replace-with')) {
      throw new AppError('Authentication is required.', 401);
    }

    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: 'obest-studio-api', audience: 'obest-studio-staff', algorithms: ['HS256'],
    });
    if (typeof payload.sub !== 'string' || payload.purpose !== 'staff-session') {
      throw new AppError('Invalid authentication token.', 401);
    }

    // Pending accounts may access only auth endpoints that do not require role permissions.
    const account = await findCurrentUserStatus(payload.sub);
    if (!account || (account.status !== 'ACTIVE' && account.status !== 'PENDING_APPROVAL')) {
      throw new AppError('This staff account is suspended or unavailable.', 403);
    }
    req.auth = { userId: account.id, status: account.status };
    return next();
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Your session is invalid or has expired. Please sign in again.', 401));
  }
};
