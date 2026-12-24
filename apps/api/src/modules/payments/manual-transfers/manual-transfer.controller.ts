import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../../common/errors/app-error.js';
import {
  completePublicReceiptUpload,
  createPublicReceiptUploadIntent,
  getManualTransferReceiptFile,
  getPublicManualTransferDetails,
  getPublicManualTransferSettings,
  getStaffManualTransferSettings,
  listManualTransferReceipts,
  reviewManualTransferReceipt,
  updateStaffManualTransferSettings,
} from './manual-transfer.service.js';
import {
  completeReceiptSchema,
  createReceiptIntentSchema,
  reviewReceiptSchema,
  updateManualTransferSettingsSchema,
} from './manual-transfer.schema.js';

function routeString(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim()) throw new AppError(`Invalid ${label}.`, 400);
  return value;
}

function actorId(req: Request) {
  const id = req.auth?.userId;
  if (!id) throw new AppError('Authentication is required.', 401);
  return id;
}

function parseBody<T>(
  schema: {
    safeParse: (value: unknown) =>
      | { success: true; data: T }
      | { success: false; error: { issues: Array<{ message: string }> } };
  },
  body: unknown,
): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? 'Invalid request body.', 400);
  return parsed.data;
}

export async function getPublicManualTransferSettingsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getPublicManualTransferSettings();
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getPublicManualTransferDetailsController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = routeString(req.params.token, 'transfer link');
    const data = await getPublicManualTransferDetails(token);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createPublicReceiptUploadIntentController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = routeString(req.params.token, 'transfer link');
    const body = parseBody(createReceiptIntentSchema, req.body);
    const data = await createPublicReceiptUploadIntent({ token, ...body });
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function completePublicReceiptUploadController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = routeString(req.params.token, 'transfer link');
    const receiptId = routeString(req.params.receiptId, 'receipt ID');
    const body = parseBody(completeReceiptSchema, req.body);

    // With exactOptionalPropertyTypes, omit absent optionals instead of passing
    // properties whose values may be undefined.
    const data = await completePublicReceiptUpload({
      token,
      receiptId,
      transferAmountKobo: body.transferAmountKobo,
      ...(body.transferReference !== undefined ? { transferReference: body.transferReference } : {}),
      ...(body.transferDate !== undefined ? { transferDate: body.transferDate } : {}),
      ...(body.customerNote !== undefined ? { customerNote: body.customerNote } : {}),
    });

    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function listManualTransferReceiptsController(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'SUBMITTED';
    const data = await listManualTransferReceipts(status);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getManualTransferReceiptFileController(req: Request, res: Response, next: NextFunction) {
  try {
    const receiptId = routeString(req.params.receiptId, 'receipt ID');
    const data = await getManualTransferReceiptFile(receiptId);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function reviewManualTransferReceiptController(req: Request, res: Response, next: NextFunction) {
  try {
    const receiptId = routeString(req.params.receiptId, 'receipt ID');
    const body = parseBody(reviewReceiptSchema, req.body);
    const data = await reviewManualTransferReceipt({
      actorId: actorId(req),
      receiptId,
      decision: body.decision,
      ...(body.decision === 'REJECT' && body.rejectionReason !== undefined
        ? { rejectionReason: body.rejectionReason }
        : {}),
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getStaffManualTransferSettingsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getStaffManualTransferSettings();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function updateStaffManualTransferSettingsController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = parseBody(updateManualTransferSettingsSchema, req.body);
    const data = await updateStaffManualTransferSettings({
      actorId: actorId(req),
      bankName: body.bankName,
      accountName: body.accountName,
      accountNumber: body.accountNumber,
      enabled: body.enabled,
      ...(body.instructions !== undefined ? { instructions: body.instructions } : {}),
    });
    return res.status(200).json({ success: true, message: 'Bank-transfer details saved.', data });
  } catch (error) {
    return next(error);
  }
}
