import type { Request, Response, NextFunction } from 'express';
import { env } from '../../config/env.js';
import { hasOwnerAccount } from './auth.repository.js';
import { AppError } from '../../common/errors/app-error.js';
import {
  assignStaffRoles,
  bootstrapOwner,
  getAssignableStaffRoles,
  getAuthenticatedStaff,
  getPendingStaffRegistrations,
  refreshStaffSession,
  registerStaff,
  signInStaff,
  signOutStaff,
  verifyOwnerSetupSecret,
} from './auth.service.js';
import {
  assignStaffRolesSchema,
  ownerBootstrapSchema,
  staffLoginSchema,
  staffRegistrationSchema,
  staffUserIdParamSchema,
} from './auth.schema.js';

const ACCESS_COOKIE = 'obest_staff_access';
const REFRESH_COOKIE = 'obest_staff_refresh';
const apiPath = `/${env.API_PREFIX.replace(/^\/+|\/+$/g, '')}`;
const authPath = `${apiPath}/auth`;

function cookieOptions(path: string, maxAge: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path,
    maxAge,
  };
}
function setCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(apiPath, env.ACCESS_TOKEN_TTL_SECONDS * 1000));
  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions(authPath, env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000));
}
function clearCookies(res: Response) {
  const secure = env.NODE_ENV === 'production';
  res.clearCookie(ACCESS_COOKIE, { httpOnly: true, secure, sameSite: 'lax', path: apiPath });
  res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure, sameSite: 'lax', path: authPath });
}
function metadata(req: Request) {
  const userAgent = req.get('user-agent');
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}
function refreshCookie(req: Request): string | undefined {
  const value = req.cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}

export async function registerStaffController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = staffRegistrationSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Please correct the registration details.', 400, parsed.error.flatten());
    const user = await registerStaff(parsed.data);
    return res.status(201).json({
      success: true,
      message: 'Registration received. You can now sign in; access will be enabled after the owner assigns your role.',
      data: user,
    });
  } catch (error) { return next(error); }
}

export async function staffLoginController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = staffLoginSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Enter your email address and password.', 400, parsed.error.flatten());
    const result = await signInStaff(parsed.data, metadata(req));
    setCookies(res, result.accessToken, result.refreshToken);
    const pending = result.user.status === 'PENDING_APPROVAL' || !result.user.roleAssigned;
    return res.status(200).json({
      success: true,
      message: pending ? 'Signed in. Your account is awaiting role assignment.' : 'Sign-in successful.',
      data: { tokenType: 'Cookie', expiresIn: result.expiresIn, user: result.user, nextStep: pending ? 'ROLE_ASSIGNMENT_PENDING' : 'STAFF_DASHBOARD' },
    });
  } catch (error) { return next(error); }
}

export async function ownerBootstrapController(req: Request, res: Response, next: NextFunction) {
  try {
    if (!verifyOwnerSetupSecret(req.get('x-owner-setup-secret'))) throw new AppError('Owner bootstrap is not authorised.', 403);
    const parsed = ownerBootstrapSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('Invalid owner account details.', 400, parsed.error.flatten());
    const owner = await bootstrapOwner(parsed.data, metadata(req));
    return res.status(201).json({ success: true, message: 'Initial owner account created. Sign in using its email address.', data: owner });
  } catch (error) { return next(error); }
}

export async function refreshStaffSessionController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await refreshStaffSession(refreshCookie(req), metadata(req));
    setCookies(res, result.accessToken, result.refreshToken);
    return res.status(200).json({ success: true, message: 'Session refreshed.', data: { tokenType: 'Cookie', expiresIn: result.expiresIn, user: result.user } });
  } catch (error) { clearCookies(res); return next(error); }
}

export async function staffLogoutController(req: Request, res: Response, next: NextFunction) {
  try {
    await signOutStaff(refreshCookie(req), req.auth?.userId, metadata(req));
    clearCookies(res);
    return res.status(200).json({ success: true, message: 'Signed out successfully.' });
  } catch (error) { return next(error); }
}

export async function staffMeController(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.auth?.userId;
    if (!userId) throw new AppError('Authentication is required.', 401);
    const user = await getAuthenticatedStaff(userId);
    return res.status(200).json({ success: true, message: 'Staff account retrieved.', data: user });
  } catch (error) { return next(error); }
}

export async function pendingStaffController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getPendingStaffRegistrations();
    return res.status(200).json({ success: true, message: 'Pending staff registrations retrieved.', data });
  } catch (error) { return next(error); }
}

export async function assignStaffRolesController(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = req.auth?.userId;
    if (!actorId) throw new AppError('Authentication is required.', 401);
    const params = staffUserIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid staff account ID.', 400, params.error.flatten());
    const body = assignStaffRolesSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Select one or more valid roles.', 400, body.error.flatten());
    const data = await assignStaffRoles(params.data.userId, actorId, body.data, metadata(req));
    return res.status(200).json({ success: true, message: 'Roles assigned. Staff account is now active.', data });
  } catch (error) { return next(error); }
}

export async function staffRolesController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getAssignableStaffRoles();
    return res.status(200).json({ success: true, message: 'Assignable roles retrieved.', data });
  } catch (error) { return next(error); }
}

export async function ownerSetupStatusController(_req: Request, res: Response, next: NextFunction) {
  try {
    const initialized = Boolean(await hasOwnerAccount());
    return res.status(200).json({ success: true, data: { initialized, available: !initialized } });
  } catch (error) { return next(error); }
}
