import type { NextFunction, Request, Response } from 'express';
import { createPublicBookingSchema } from './public.schema.js';
import {
  createPublicBookingRequest,
  getPublicHomepage,
} from './public.service.js';

export async function getPublicHomepageController(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const homepage = await getPublicHomepage();
    return res.status(200).json(homepage);
  } catch (error) {
    return next(error);
  }
}

export async function createPublicBookingController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = createPublicBookingSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking information. Please review the highlighted fields.',
        errors: parsed.error.flatten(),
      });
    }

    const result = await createPublicBookingRequest(parsed.data);

    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}
