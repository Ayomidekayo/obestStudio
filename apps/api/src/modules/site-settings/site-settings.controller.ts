import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { announcementIdSchema, updateHomepageAnnouncementSchema } from './site-settings.schema.js';
import { getHomepageAnnouncementSetting, updateHomepageAnnouncement } from './site-settings.service.js';

export async function getHomepageAnnouncementSettingController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getHomepageAnnouncementSetting();
    return res.status(200).json({ success: true, data });
  } catch (error) { return next(error); }
}

export async function updateHomepageAnnouncementController(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = req.auth?.userId;
    if (!actorId) throw new AppError('Authentication is required.', 401);
    const params = announcementIdSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid announcement ID.', 400, params.error.flatten());
    const body = updateHomepageAnnouncementSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Invalid homepage announcement settings.', 400, body.error.flatten());
    const data = await updateHomepageAnnouncement(params.data.announcementId, actorId, body.data);
    return res.status(200).json({ success: true, message: 'Homepage announcement settings updated.', data });
  } catch (error) { return next(error); }
}
