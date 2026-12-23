import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import {
  assignPhotographySession,
  changePhotographySessionStatus,
  getEligiblePhotographers,
  getMyPhotographySessions,
  getPhotographySessions,
} from './photography.service.js';
import {
  createPhotographySessionSchema,
  photographySessionIdParamSchema,
  updatePhotographySessionStatusSchema,
} from './photography.schema.js';

function actorId(req: Request): string {
  const value = req.auth?.userId;
  if (!value) throw new AppError('Authentication is required.', 401);
  return value;
}

function requestMetadata(req: Request) {
  const userAgent = req.get('user-agent');
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}

export async function listPhotographySessionsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getPhotographySessions();
    return res.status(200).json({ success: true, message: 'Photography sessions retrieved.', data });
  } catch (error) { return next(error); }
}

export async function listMyPhotographySessionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getMyPhotographySessions(actorId(req));
    return res.status(200).json({ success: true, message: 'Your photography sessions retrieved.', data });
  } catch (error) { return next(error); }
}

export async function listEligiblePhotographersController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getEligiblePhotographers();
    return res.status(200).json({ success: true, message: 'Eligible photography staff retrieved.', data });
  } catch (error) { return next(error); }
}

export async function createPhotographySessionController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createPhotographySessionSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter valid photography session details.', 400, body.error.flatten());
    const data = await assignPhotographySession(actorId(req), body.data, requestMetadata(req));
    return res.status(201).json({ success: true, message: 'Photographer assigned and session scheduled.', data });
  } catch (error) { return next(error); }
}

export async function updatePhotographySessionStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = photographySessionIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid photography session ID.', 400, params.error.flatten());
    const body = updatePhotographySessionStatusSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter a valid session status update.', 400, body.error.flatten());
    const data = await changePhotographySessionStatus(params.data.sessionId, actorId(req), body.data, requestMetadata(req));
    return res.status(200).json({ success: true, message: `Photography session marked ${body.data.status.replaceAll('_', ' ').toLowerCase()}.`, data });
  } catch (error) { return next(error); }
}
