import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../../common/errors/app-error.ts';
import {
  createPhotoDeliveryLink,
  createPublicPhotoDeliveryDownload,
  getPublicPhotoDelivery,
  listEligiblePhotoDeliveryBookings,
  listPhotoDeliveryLinks,
  revokePhotoDeliveryLink,
} from './photo-delivery.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function actorId(req: Request) {
  const id = req.auth?.userId;
  if (!id) throw new AppError('Authentication is required.', 401);
  return id;
}

function requiredUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
  return value;
}

function setPrivateNoStoreHeaders(res: Response) {
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
}

export async function listEligiblePhotoDeliveryBookingsController(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listEligiblePhotoDeliveryBookings();
    setPrivateNoStoreHeaders(res);
    return res.status(200).json({ success: true, message: 'Approved photographs ready for delivery retrieved.', data });
  } catch (error) {
    return next(error);
  }
}

export async function createPhotoDeliveryLinkController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const bookingId = requiredUuid(req.params.bookingId, 'booking ID');
    const expiresInDays = req.body?.expiresInDays;
    if (expiresInDays !== undefined && (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 30)) {
      throw new AppError('Delivery links must expire between 1 and 30 days.', 400);
    }
    const data = await createPhotoDeliveryLink({
      actorId: actorId(req),
      bookingId,
      ...(expiresInDays !== undefined ? { expiresInDays } : {}),
    });
    setPrivateNoStoreHeaders(res);
    return res.status(201).json({ success: true, message: 'Secure customer delivery link created.', data });
  } catch (error) {
    return next(error);
  }
}

export async function listPhotoDeliveryLinksController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const bookingId = requiredUuid(req.params.bookingId, 'booking ID');
    const data = await listPhotoDeliveryLinks(bookingId);
    setPrivateNoStoreHeaders(res);
    return res.status(200).json({ success: true, message: 'Customer delivery links retrieved.', data });
  } catch (error) {
    return next(error);
  }
}

export async function revokePhotoDeliveryLinkController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const deliveryId = requiredUuid(req.params.deliveryId, 'delivery link ID');
    const data = await revokePhotoDeliveryLink({ actorId: actorId(req), deliveryId });
    setPrivateNoStoreHeaders(res);
    return res.status(200).json({ success: true, message: data.alreadyRevoked ? 'Delivery link was already revoked.' : 'Delivery link revoked.', data });
  } catch (error) {
    return next(error);
  }
}

export async function getPublicPhotoDeliveryController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    const data = await getPublicPhotoDelivery(token);
    setPrivateNoStoreHeaders(res);
    return res.status(200).json({ success: true, message: 'Final customer gallery retrieved.', data });
  } catch (error) {
    return next(error);
  }
}

export async function createPublicPhotoDeliveryDownloadController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    const deliveryItemId = requiredUuid(req.params.deliveryItemId, 'delivery photograph ID');
    const data = await createPublicPhotoDeliveryDownload({ token, deliveryItemId });
    setPrivateNoStoreHeaders(res);
    return res.status(200).json({ success: true, message: 'Short-lived private download link created.', data });
  } catch (error) {
    return next(error);
  }
}
