import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { bookingListQuerySchema, updateBookingStatusSchema } from './bookings.schema.js';
import { changeBookingStatus, getBooking, getBookings } from './bookings.service.js';

function routeParam(req: Request, key: string): string {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError('A valid booking reference is required.', 400);
  }
  return value;
}

export async function listBookingsController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = bookingListQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new AppError('Invalid booking filters.', 400, parsed.error.flatten());
    return res.json({ success: true, data: await getBookings(parsed.data) });
  } catch (error) { return next(error); }
}

export async function getBookingController(req: Request, res: Response, next: NextFunction) {
  try { return res.json({ success: true, data: await getBooking(routeParam(req, 'bookingId')) }); }
  catch (error) { return next(error); }
}

export async function updateBookingStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateBookingStatusSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError('Invalid booking status update.', 400, parsed.error.flatten());
    return res.json({ success: true, data: await changeBookingStatus(routeParam(req, 'bookingId'), parsed.data, req.auth!.userId) });
  } catch (error) { return next(error); }
}
