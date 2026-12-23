import type { Request, Response, NextFunction } from 'express';

import {
  createClientGalleryLink,
  getPublicClientGallery,
  listClientGalleryLinks,
  revokeClientGalleryLink,
  savePublicClientGallerySelections,
} from './client-gallery.service.js';
import { AppError } from '../../common/errors/app-error.ts';

function staffActorId(req: Request) {
  const id = req.auth?.userId;
  if (!id) throw new AppError('Authentication is required.', 401);
  return id;
}

function requiredParam(value: unknown, label: string) {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
  return value;
}

export async function createClientGalleryLinkController(req: Request, res: Response, next: NextFunction) {
  try {
    const bookingId = requiredParam(req.params.bookingId, 'booking ID');
    const expiresInDays = req.body?.expiresInDays;
    if (expiresInDays !== undefined && (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 14)) {
      throw new AppError('Gallery expiry must be between 1 and 14 days.', 400);
    }
    const data = await createClientGalleryLink({
      actorId: staffActorId(req),
      bookingId,
      ...(expiresInDays !== undefined ? { expiresInDays } : {}),
    });
    return res.status(201).json({ success: true, message: 'Customer selection link created.', data });
  } catch (error) { return next(error); }
}

export async function listClientGalleryLinksController(req: Request, res: Response, next: NextFunction) {
  try {
    const bookingId = requiredParam(req.params.bookingId, 'booking ID');
    const data = await listClientGalleryLinks(bookingId);
    return res.status(200).json({ success: true, message: 'Gallery links retrieved.', data });
  } catch (error) { return next(error); }
}

export async function revokeClientGalleryLinkController(req: Request, res: Response, next: NextFunction) {
  try {
    const galleryId = requiredParam(req.params.galleryId, 'gallery ID');
    const data = await revokeClientGalleryLink({ actorId: staffActorId(req), galleryId });
    return res.status(200).json({ success: true, message: 'Gallery link revoked.', data });
  } catch (error) { return next(error); }
}

export async function getPublicClientGalleryController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.params.token ?? '');
    const data = await getPublicClientGallery(token);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res.status(200).json({ success: true, message: 'Customer gallery retrieved.', data });
  } catch (error) { return next(error); }
}

export async function savePublicClientGallerySelectionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.params.token ?? '');
    const photoAssetIds = req.body?.photoAssetIds;
    if (!Array.isArray(photoAssetIds) || photoAssetIds.length > 500 || photoAssetIds.some((id: unknown) => typeof id !== 'string')) {
      throw new AppError('Submit a valid list of selected photographs.', 400);
    }
    const data = await savePublicClientGallerySelections({ token, photoAssetIds });
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(200).json({ success: true, message: 'Your photograph selections have been saved.', data });
  } catch (error) { return next(error); }
}
