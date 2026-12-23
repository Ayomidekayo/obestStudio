import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import {
  createSitePageSectionSchema,
  saveSitePageSchema,
  sitePageSlugSchema,
  siteSectionIdSchema,
  updateSitePageSectionSchema,
} from './site-content.schema.js';
import {
  createSitePageSection,
  deleteSitePageSection,
  getPublicSitePage,
  getSitePage,
  getSitePages,
  saveSitePage,
  updateSitePageSection,
} from './site-content.service.js';

function actorId(req: Request): string {
  if (!req.auth?.userId) throw new AppError('Authentication is required.', 401);
  return req.auth.userId;
}

function requestMetadata(req: Request) {
  const userAgent = req.get('user-agent');
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent: userAgent.slice(0, 500) } : {}),
  };
}

export async function listSitePagesController(_req: Request, res: Response, next: NextFunction) {
  try { return res.status(200).json({ success: true, data: await getSitePages() }); }
  catch (error) { return next(error); }
}

export async function getSitePageController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = sitePageSlugSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid page slug.', 400, params.error.flatten());
    return res.status(200).json({ success: true, data: await getSitePage(params.data.slug) });
  } catch (error) { return next(error); }
}

export async function saveSitePageController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = sitePageSlugSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid page slug.', 400, params.error.flatten());
    const body = saveSitePageSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter valid page details.', 400, body.error.flatten());
    const data = await saveSitePage(params.data.slug, actorId(req), body.data, requestMetadata(req));
    return res.status(200).json({ success: true, message: 'Website page saved.', data });
  } catch (error) { return next(error); }
}

export async function createSitePageSectionController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = sitePageSlugSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid page slug.', 400, params.error.flatten());
    const body = createSitePageSectionSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter valid section details.', 400, body.error.flatten());
    const data = await createSitePageSection(params.data.slug, actorId(req), body.data, requestMetadata(req));
    return res.status(201).json({ success: true, message: 'Website section created.', data });
  } catch (error) { return next(error); }
}

export async function updateSitePageSectionController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = siteSectionIdSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid section ID.', 400, params.error.flatten());
    const body = updateSitePageSectionSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Enter valid section details.', 400, body.error.flatten());
    const data = await updateSitePageSection(params.data.sectionId, actorId(req), body.data, requestMetadata(req));
    return res.status(200).json({ success: true, message: 'Website section updated.', data });
  } catch (error) { return next(error); }
}

export async function deleteSitePageSectionController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = siteSectionIdSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid section ID.', 400, params.error.flatten());
    const data = await deleteSitePageSection(params.data.sectionId, actorId(req), requestMetadata(req));
    return res.status(200).json({ success: true, message: 'Website section deleted.', data });
  } catch (error) { return next(error); }
}

export async function getPublicSitePageController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = sitePageSlugSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid page slug.', 400, params.error.flatten());
    return res.status(200).json({ success: true, data: await getPublicSitePage(params.data.slug) });
  } catch (error) { return next(error); }
}
