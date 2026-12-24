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

// --------------------------------------------------
// COOKIE CONFIGURATION
// --------------------------------------------------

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

function setCookies(
  res: Response,
  accessToken: string,
  refreshToken: string
) {
  res.cookie(
    ACCESS_COOKIE,
    accessToken,
    cookieOptions(
      apiPath,
      env.ACCESS_TOKEN_TTL_SECONDS * 1000
    )
  );

  res.cookie(
    REFRESH_COOKIE,
    refreshToken,
    cookieOptions(
      authPath,
      env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
    )
  );
}

function clearCookies(res: Response) {
  const secure = env.NODE_ENV === 'production';

  res.clearCookie(ACCESS_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: apiPath,
  });

  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: authPath,
  });
}

// --------------------------------------------------
// REQUEST HELPERS
// --------------------------------------------------

function metadata(req: Request) {
  const userAgent = req.get('user-agent');

  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent
      ? { userAgent: userAgent.slice(0, 500) }
      : {}),
  };
}

function refreshCookie(req: Request): string | undefined {
  const value = req.cookies?.[REFRESH_COOKIE];

  return typeof value === 'string' ? value : undefined;
}

// --------------------------------------------------
// AUTH DEBUG LOGGER
// --------------------------------------------------

function logAuthError(
  action: string,
  req: Request,
  error: unknown
) {
  console.error(`[AUTH DEBUG] ${action} FAILED`, {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.originalUrl,
    error:
      error instanceof Error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
          }
        : {
            message: String(error),
          },
  });
}

// --------------------------------------------------
// STAFF REGISTRATION
// --------------------------------------------------

export async function registerStaffController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    console.info('[AUTH DEBUG] STAFF REGISTRATION REQUEST', {
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
    });

    const parsed = staffRegistrationSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new AppError(
        'Please correct the registration details.',
        400,
        parsed.error.flatten()
      );
    }

    const user = await registerStaff(parsed.data);

    console.info('[AUTH DEBUG] STAFF REGISTRATION SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 201,
    });

    return res.status(201).json({
      success: true,
      message:
        'Registration received. You can now sign in; access will be enabled after the owner assigns your role.',
      data: user,
    });
  } catch (error) {
    logAuthError('STAFF REGISTRATION', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// STAFF LOGIN
// --------------------------------------------------

export async function staffLoginController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    console.info('[AUTH DEBUG] STAFF LOGIN REQUEST', {
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
    });

    const parsed = staffLoginSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new AppError(
        'Enter your email address and password.',
        400,
        parsed.error.flatten()
      );
    }

    const result = await signInStaff(
      parsed.data,
      metadata(req)
    );

    setCookies(
      res,
      result.accessToken,
      result.refreshToken
    );

    const pending =
      result.user.status === 'PENDING_APPROVAL' ||
      !result.user.roleAssigned;

    console.info('[AUTH DEBUG] STAFF LOGIN SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 200,
      staffStatus: result.user.status,
      roleAssigned: result.user.roleAssigned,
      nextStep: pending
        ? 'ROLE_ASSIGNMENT_PENDING'
        : 'STAFF_DASHBOARD',
      accessCookieSet: true,
      refreshCookieSet: true,
    });

    return res.status(200).json({
      success: true,
      message: pending
        ? 'Signed in. Your account is awaiting role assignment.'
        : 'Sign-in successful.',
      data: {
        tokenType: 'Cookie',
        expiresIn: result.expiresIn,
        user: result.user,
        nextStep: pending
          ? 'ROLE_ASSIGNMENT_PENDING'
          : 'STAFF_DASHBOARD',
      },
    });
  } catch (error) {
    logAuthError('STAFF LOGIN', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// OWNER BOOTSTRAP
// --------------------------------------------------

export async function ownerBootstrapController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    console.info('[AUTH DEBUG] OWNER BOOTSTRAP REQUEST', {
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
    });

    if (
      !verifyOwnerSetupSecret(
        req.get('x-owner-setup-secret')
      )
    ) {
      throw new AppError(
        'Owner bootstrap is not authorised.',
        403
      );
    }

    const parsed = ownerBootstrapSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new AppError(
        'Invalid owner account details.',
        400,
        parsed.error.flatten()
      );
    }

    const owner = await bootstrapOwner(
      parsed.data,
      metadata(req)
    );

    console.info('[AUTH DEBUG] OWNER BOOTSTRAP SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 201,
    });

    return res.status(201).json({
      success: true,
      message:
        'Initial owner account created. Sign in using its email address.',
      data: owner,
    });
  } catch (error) {
    logAuthError('OWNER BOOTSTRAP', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// REFRESH STAFF SESSION
// --------------------------------------------------

export async function refreshStaffSessionController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.info('[AUTH DEBUG] STAFF REFRESH REQUEST', {
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    hasRefreshCookie: Boolean(refreshCookie(req)),
  });

  try {
    const result = await refreshStaffSession(
      refreshCookie(req),
      metadata(req)
    );

    setCookies(
      res,
      result.accessToken,
      result.refreshToken
    );

    console.info('[AUTH DEBUG] STAFF REFRESH SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 200,
      accessCookieSet: true,
      refreshCookieSet: true,
    });

    return res.status(200).json({
      success: true,
      message: 'Session refreshed.',
      data: {
        tokenType: 'Cookie',
        expiresIn: result.expiresIn,
        user: result.user,
      },
    });
  } catch (error) {
    logAuthError('STAFF SESSION REFRESH', req, error);

    clearCookies(res);

    return next(error);
  }
}

// --------------------------------------------------
// STAFF LOGOUT
// --------------------------------------------------

export async function staffLogoutController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    console.info('[AUTH DEBUG] STAFF LOGOUT REQUEST', {
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
      hasRefreshCookie: Boolean(refreshCookie(req)),
      authenticated: Boolean(req.auth?.userId),
    });

    await signOutStaff(
      refreshCookie(req),
      req.auth?.userId,
      metadata(req)
    );

    clearCookies(res);

    console.info('[AUTH DEBUG] STAFF LOGOUT SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 200,
    });

    return res.status(200).json({
      success: true,
      message: 'Signed out successfully.',
    });
  } catch (error) {
    logAuthError('STAFF LOGOUT', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// GET AUTHENTICATED STAFF (/ME)
// --------------------------------------------------

export async function staffMeController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.info('[AUTH DEBUG] STAFF ME REQUEST RECEIVED', {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.originalUrl,

    hasAccessCookie:
      typeof req.cookies?.[ACCESS_COOKIE] === 'string',

    hasAuthorizationHeader:
      Boolean(req.headers.authorization),

    hasAuthenticatedUser:
      Boolean(req.auth?.userId),
  });

  try {
    const userId = req.auth?.userId;

    if (!userId) {
      throw new AppError(
        'Authentication is required.',
        401
      );
    }

    const user = await getAuthenticatedStaff(userId);

    console.info('[AUTH DEBUG] STAFF ME SUCCESS', {
      timestamp: new Date().toISOString(),
      status: 200,
      staffStatus: user.status,
      roleAssigned: user.roleAssigned,
    });

    return res.status(200).json({
      success: true,
      message: 'Staff account retrieved.',
      data: user,
    });
  } catch (error) {
    logAuthError('STAFF ME', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// GET PENDING STAFF
// --------------------------------------------------

export async function pendingStaffController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await getPendingStaffRegistrations();

    return res.status(200).json({
      success: true,
      message: 'Pending staff registrations retrieved.',
      data,
    });
  } catch (error) {
    logAuthError('GET PENDING STAFF', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// ASSIGN STAFF ROLES
// --------------------------------------------------

export async function assignStaffRolesController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const actorId = req.auth?.userId;

    if (!actorId) {
      throw new AppError(
        'Authentication is required.',
        401
      );
    }

    const params = staffUserIdParamSchema.safeParse(
      req.params
    );

    if (!params.success) {
      throw new AppError(
        'Invalid staff account ID.',
        400,
        params.error.flatten()
      );
    }

    const body = assignStaffRolesSchema.safeParse(
      req.body
    );

    if (!body.success) {
      throw new AppError(
        'Select one or more valid roles.',
        400,
        body.error.flatten()
      );
    }

    const data = await assignStaffRoles(
      params.data.userId,
      actorId,
      body.data,
      metadata(req)
    );

    return res.status(200).json({
      success: true,
      message: 'Roles assigned. Staff account is now active.',
      data,
    });
  } catch (error) {
    logAuthError('ASSIGN STAFF ROLES', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// GET ASSIGNABLE STAFF ROLES
// --------------------------------------------------

export async function staffRolesController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await getAssignableStaffRoles();

    return res.status(200).json({
      success: true,
      message: 'Assignable roles retrieved.',
      data,
    });
  } catch (error) {
    logAuthError('GET STAFF ROLES', req, error);
    return next(error);
  }
}

// --------------------------------------------------
// OWNER SETUP STATUS
// --------------------------------------------------

export async function ownerSetupStatusController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const initialized = Boolean(
      await hasOwnerAccount()
    );

    console.info('[AUTH DEBUG] OWNER SETUP STATUS', {
      timestamp: new Date().toISOString(),
      initialized,
      available: !initialized,
    });

    return res.status(200).json({
      success: true,
      data: {
        initialized,
        available: !initialized,
      },
    });
  } catch (error) {
    logAuthError('OWNER SETUP STATUS', req, error);
    return next(error);
  }
}