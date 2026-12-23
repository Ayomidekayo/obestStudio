import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { createPublicBookingSchema } from './public.schema.js';
import {
  createPublicBooking,
  getPublicHomepage,
  verifyPaystackPayment,
  processPaystackWebhookPayment,
} from './public.service.js';
import { getPublicCatalog } from '../catalog/catalog.service.js';

function routeParam(req: Request, key: string): string {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError('A valid payment reference is required.', 400);
  }
  return value;
}

export async function getPublicHomepageController(_req: Request, res: Response, next: NextFunction) {
  try { return res.status(200).json(await getPublicHomepage()); }
  catch (error) { return next(error); }
}

export async function getPublicCatalogController(_req: Request, res: Response, next: NextFunction) {
  try { return res.status(200).json({ success: true, data: await getPublicCatalog() }); }
  catch (error) { return next(error); }
}

export async function createPublicBookingController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createPublicBookingSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Please review the booking details and try again.',
        errors: parsed.error.flatten(),
      });
    }
    const result = await createPublicBooking(parsed.data);
    return res.status(201).json({ success: true, data: result });
  } catch (error) { return next(error); }
}

export async function verifyPublicPaymentController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await verifyPaystackPayment(routeParam(req, 'reference'));
    return res.status(200).json({ success: true, data: result });
  } catch (error) { return next(error); }
}

export async function paystackWebhookController(req: Request, res: Response, next: NextFunction) {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody) throw new AppError('Webhook body could not be verified.', 400);

    const modernSignature = req.headers['paystack-signature'];
    const legacySignature = req.headers['x-paystack-signature'];
    let validSignature = false;

    if (typeof modernSignature === 'string') {
      if (!env.PAYSTACK_WEBHOOK_SECRET) {
        throw new AppError('PAYSTACK_WEBHOOK_SECRET must be configured for this webhook signature format.', 503);
      }
      const fields = modernSignature.split(',').map((part) => part.trim());
      const timestampField = fields.find((part) => part.startsWith('t='));
      const timestamp = timestampField ? Number(timestampField.slice(2)) : NaN;
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300) {
        throw new AppError('Webhook signature timestamp is invalid or expired.', 401);
      }
      const signatures = fields
        .filter((part) => part.startsWith('v1='))
        .map((part) => part.slice(3).split(':').at(-1) ?? '')
        .filter((value) => /^[0-9a-f]{128}$/i.test(value));
      const expected = createHmac('sha512', env.PAYSTACK_WEBHOOK_SECRET)
        .update(`${timestamp}.${rawBody.toString('utf8')}`)
        .digest();
      validSignature = signatures.some((value) => {
        const supplied = Buffer.from(value, 'hex');
        return supplied.length === expected.length && timingSafeEqual(expected, supplied);
      });
    } else if (typeof legacySignature === 'string' && env.PAYSTACK_SECRET_KEY) {
      if (!/^[0-9a-f]{128}$/i.test(legacySignature)) {
        throw new AppError('Webhook signature is malformed.', 401);
      }
      const expected = createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(rawBody).digest();
      const supplied = Buffer.from(legacySignature, 'hex');
      validSignature = supplied.length === expected.length && timingSafeEqual(expected, supplied);
    }

    if (!validSignature) throw new AppError('Webhook signature could not be verified.', 401);

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      data?: { reference?: string; amount?: number | string; currency?: string; paid_at?: string };
    };

    if (event.event === 'charge.success' && event.data?.reference && event.data.amount !== undefined && Number.isFinite(Number(event.data.amount)) && event.data.currency) {
      await processPaystackWebhookPayment({
        reference: event.data.reference,
        amount: Number(event.data.amount),
        currency: event.data.currency,
        ...(event.data.paid_at ? { paidAt: event.data.paid_at } : {}),
      });
    }
    return res.sendStatus(200);
  } catch (error) { return next(error); }
}
