import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../../common/errors/app-error.js';
import {
  createGalleryLink,
  getGalleryLinks,
  getPublicGallery,
  revokeGalleryLink,
  updatePublicGallerySelections,
} from './client-gallery.service.js';
import {
  bookingIdParamSchema,
  createGalleryLinkSchema,
  galleryIdParamSchema,
  publicGalleryTokenParamSchema,
  updateGallerySelectionsSchema,
} from './client-gallery.schema.js';

function actorId(req: Request) {
  const value = req.auth?.userId;
  if (!value) throw new AppError('Authentication is required.', 401);
  return value;
}

function setPrivateGalleryHeaders(res: Response) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
}

export async function createGalleryLinkController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = bookingIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid booking ID.', 400, params.error.flatten());
    const body = createGalleryLinkSchema.safeParse(req.body ?? {});
    if (!body.success) throw new AppError('Enter a valid gallery expiry period (1–14 days).', 400, body.error.flatten());
    const data = await createGalleryLink(actorId(req), params.data.bookingId, body.data);
    setPrivateGalleryHeaders(res);
    return res.status(201).json({ success: true, message: 'Secure client gallery link created.', data });
  } catch (error) { return next(error); }
}

export async function listGalleryLinksController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = bookingIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid booking ID.', 400, params.error.flatten());
    const data = await getGalleryLinks(params.data.bookingId);
    return res.status(200).json({ success: true, message: 'Client gallery links retrieved.', data });
  } catch (error) { return next(error); }
}

export async function revokeGalleryLinkController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = galleryIdParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Invalid gallery ID.', 400, params.error.flatten());
    const data = await revokeGalleryLink(actorId(req), params.data.galleryId);
    return res.status(200).json({ success: true, message: 'Client gallery link revoked.', data });
  } catch (error) { return next(error); }
}

export async function getPublicGalleryController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = publicGalleryTokenParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Gallery link is invalid or expired.', 410);
    const data = await getPublicGallery(params.data.token);
    setPrivateGalleryHeaders(res);
    return res.status(200).json({ success: true, message: 'Client proof gallery retrieved.', data });
  } catch (error) { return next(error); }
}

export async function updatePublicGallerySelectionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = publicGalleryTokenParamSchema.safeParse(req.params);
    if (!params.success) throw new AppError('Gallery link is invalid or expired.', 410);
    const body = updateGallerySelectionsSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Choose valid photographs for your package.', 400, body.error.flatten());
    const data = await updatePublicGallerySelections(params.data.token, body.data);
    setPrivateGalleryHeaders(res);
    return res.status(200).json({ success: true, message: 'Your photo selections have been saved.', data });
  } catch (error) { return next(error); }
}
