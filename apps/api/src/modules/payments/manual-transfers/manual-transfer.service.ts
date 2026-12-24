import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error.js';
import { prisma } from '../../../database/prisma.js';
import {
  createCloudinaryReceiptDownloadUrl,
  createCloudinaryReceiptUploadSignature,
  validateReceiptFile,
  verifyCloudinaryReceiptUpload,
} from './manual-transfer.storage.js';

const SETTINGS_ID = 'primary';
const TOKEN_TTL_DAYS = 30;
const UPLOAD_INTENT_TTL_MINUTES = 20;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function validToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    throw new AppError('This transfer link is invalid or unavailable.', 404);
  }
  return hashToken(token);
}

function publicSettingsShape(settings: {
  bankName: string; accountName: string; accountNumber: string; instructions: string | null; enabled: boolean;
} | null) {
  if (!settings?.enabled) return { enabled: false, bankName: null, accountName: null, accountNumber: null, instructions: null };
  return {
    enabled: true,
    bankName: settings.bankName,
    accountName: settings.accountName,
    accountNumber: settings.accountNumber,
    instructions: settings.instructions,
  };
}

export async function getPublicManualTransferSettings() {
  const settings = await prisma.studioPaymentSettings.findUnique({ where: { id: SETTINGS_ID } });
  return publicSettingsShape(settings);
}

export async function getStaffManualTransferSettings() {
  const settings = await prisma.studioPaymentSettings.findUnique({ where: { id: SETTINGS_ID } });
  return settings ?? {
    id: SETTINGS_ID,
    bankName: '',
    accountName: '',
    accountNumber: '',
    instructions: '',
    enabled: false,
    updatedAt: null,
  };
}

export async function updateStaffManualTransferSettings(input: {
  actorId: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string | null;
  enabled: boolean;
}) {
  const bankName = input.bankName.trim();
  const accountName = input.accountName.trim();
  const accountNumber = input.accountNumber.replace(/\s+/g, '');
  const instructions = input.instructions?.trim() || null;
  if (!bankName || !accountName || !/^\d{10}$/.test(accountNumber)) {
    throw new AppError('Enter a bank name, account name and valid 10-digit Nigerian account number.', 400);
  }
  return prisma.studioPaymentSettings.upsert({
    where: { id: SETTINGS_ID },
    create: {
      id: SETTINGS_ID, bankName, accountName, accountNumber, instructions,
      enabled: input.enabled, updatedById: input.actorId,
    },
    update: {
      bankName, accountName, accountNumber, instructions,
      enabled: input.enabled, updatedById: input.actorId,
    },
    select: { id: true, bankName: true, accountName: true, accountNumber: true, instructions: true, enabled: true, updatedAt: true },
  });
}

async function findPublicTransferPayment(token: string) {
  const tokenHash = validToken(token);
  const payment = await prisma.payment.findFirst({
    where: {
      receiptUploadTokenHash: tokenHash,
      receiptUploadTokenExpiresAt: { gt: new Date() },
      method: 'BANK_TRANSFER',
    },
    include: {
      booking: { include: { client: { select: { firstName: true, lastName: true, email: true } } } },
      receipts: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, status: true, rejectionReason: true, createdAt: true } },
    },
  });
  if (!payment) throw new AppError('This transfer link has expired or is unavailable. Contact the studio for assistance.', 404);
  return payment;
}

export async function getPublicManualTransferDetails(token: string) {
  const payment = await findPublicTransferPayment(token);
  const metadata = payment.metadata && typeof payment.metadata === 'object'
    ? payment.metadata as Record<string, unknown>
    : {};
  const snapshot = metadata.bankTransferSnapshot && typeof metadata.bankTransferSnapshot === 'object'
    ? metadata.bankTransferSnapshot as Record<string, unknown>
    : null;
  const bankSnapshot = snapshot;
  const current = bankSnapshot ? null : await prisma.studioPaymentSettings.findUnique({ where: { id: SETTINGS_ID } });
  const bank = bankSnapshot
    ? {
        enabled: true,
        bankName: String(bankSnapshot.bankName ?? ''),
        accountName: String(bankSnapshot.accountName ?? ''),
        accountNumber: String(bankSnapshot.accountNumber ?? ''),
        instructions: typeof bankSnapshot.instructions === 'string' ? bankSnapshot.instructions : null,
      }
    : publicSettingsShape(current);
  const latest = payment.receipts[0] ?? null;
  return {
    bookingReference: payment.booking.reference,
    paymentReference: payment.reference,
    amountKobo: payment.amountKobo,
    currency: payment.currency,
    paymentStatus: payment.status,
    bankTransfer: bank,
    latestReceipt: latest,
    canUploadReceipt: payment.status === 'PENDING' && Boolean(bank.enabled) && (!latest || latest.status === 'REJECTED'),
  };
}

export async function createPublicReceiptUploadIntent(input: {
  token: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  try { validateReceiptFile({ fileName: input.fileName, mimeType: input.mimeType, sizeBytes: input.sizeBytes }); }
  catch (error) { throw new AppError(error instanceof Error ? error.message : 'Invalid receipt file.', 400); }

  const payment = await findPublicTransferPayment(input.token);
  if (payment.status !== 'PENDING') throw new AppError('This payment is no longer awaiting a receipt.', 409);
  const latest = payment.receipts[0];
  if (latest?.status === 'SUBMITTED' || latest?.status === 'APPROVED') {
    throw new AppError('A receipt is already awaiting review or has been approved.', 409);
  }
  if (latest?.status === 'UPLOADING' && latest.createdAt.getTime() > Date.now() - UPLOAD_INTENT_TTL_MINUTES * 60_000) {
    throw new AppError('A receipt upload is already in progress. Complete it or try again in 20 minutes.', 409);
  }
  const receipt = await prisma.paymentReceipt.create({
    data: {
      paymentId: payment.id,
      storageKey: `payment-receipts/${payment.id}/${randomBytes(12).toString('hex')}`,
      originalFileName: input.fileName.trim(),
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      status: 'UPLOADING',
    },
    select: { id: true, storageKey: true, originalFileName: true, mimeType: true, sizeBytes: true },
  });
  const upload = createCloudinaryReceiptUploadSignature({
    storageKey: receipt.storageKey,
    receiptId: receipt.id,
    paymentId: payment.id,
    bookingId: payment.bookingId,
    fileName: receipt.originalFileName,
    mimeType: receipt.mimeType,
    sizeBytes: receipt.sizeBytes,
  });
  return { receiptId: receipt.id, ...upload };
}

export async function completePublicReceiptUpload(input: {
  token: string;
  receiptId: string;
  transferReference?: string;
  transferDate?: string;
  transferAmountKobo: number;
  customerNote?: string;
}) {
  const payment = await findPublicTransferPayment(input.token);
  if (payment.status !== 'PENDING') throw new AppError('This payment is no longer awaiting a receipt.', 409);
  if (!Number.isInteger(input.transferAmountKobo) || input.transferAmountKobo < 1) {
    throw new AppError('Enter the amount you transferred.', 400);
  }
  if (input.transferAmountKobo !== payment.amountKobo) {
    throw new AppError('The amount entered does not match the amount due for this payment. Please contact the studio before submitting.', 400);
  }
  if (input.transferReference && input.transferReference.length > 100) throw new AppError('Transfer reference is too long.', 400);
  const receipt = await prisma.paymentReceipt.findFirst({
    where: { id: input.receiptId, paymentId: payment.id, status: 'UPLOADING' },
  });
  if (!receipt) throw new AppError('This receipt upload is no longer active. Please start again.', 404);
  if (receipt.createdAt.getTime() < Date.now() - UPLOAD_INTENT_TTL_MINUTES * 60_000) {
    throw new AppError('This upload session has expired. Please start the receipt upload again.', 410);
  }

  try {
    await verifyCloudinaryReceiptUpload({
      storageKey: receipt.storageKey,
      receiptId: receipt.id,
      fileName: receipt.originalFileName,
      mimeType: receipt.mimeType,
      sizeBytes: receipt.sizeBytes,
    });
  } catch (error) {
    throw new AppError(error instanceof Error ? error.message : 'The uploaded receipt could not be verified.', 400);
  }

  const updated = await prisma.paymentReceipt.updateMany({
    where: { id: receipt.id, paymentId: payment.id, status: 'UPLOADING' },
    data: {
      status: 'SUBMITTED',
      transferReference: input.transferReference?.trim() || null,
      transferDate: input.transferDate ? new Date(input.transferDate) : null,
      transferAmountKobo: input.transferAmountKobo,
      customerNote: input.customerNote?.trim().slice(0, 500) || null,
    },
  });
  if (updated.count !== 1) throw new AppError('This receipt has already been submitted.', 409);
  return { submitted: true, status: 'SUBMITTED' as const, message: 'Your receipt has been submitted. The studio will verify the transfer against its bank account.' };
}

export async function listManualTransferReceipts(status = 'SUBMITTED') {
  const validStatuses = ['UPLOADING', 'SUBMITTED', 'APPROVED', 'REJECTED'];
  if (status !== 'ALL' && !validStatuses.includes(status)) throw new AppError('Invalid receipt status filter.', 400);
  return prisma.paymentReceipt.findMany({
    where: status === 'ALL' ? {} : { status: status as 'UPLOADING' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      payment: {
        select: {
          id: true, reference: true, amountKobo: true, currency: true, status: true,
          booking: {
            select: {
              id: true, reference: true, totalKobo: true, amountPaidKobo: true,
              client: { select: { firstName: true, lastName: true, email: true, phone: true } },
            },
          },
        },
      },
      reviewedBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
}

export async function getManualTransferReceiptFile(receiptId: string) {
  const receipt = await prisma.paymentReceipt.findUnique({ where: { id: receiptId } });
  if (!receipt || receipt.status === 'UPLOADING') throw new AppError('Receipt file was not found.', 404);
  return createCloudinaryReceiptDownloadUrl({ storageKey: receipt.storageKey, fileName: receipt.originalFileName });
}

export async function reviewManualTransferReceipt(input: {
  actorId: string;
  receiptId: string;
  decision: 'APPROVE' | 'REJECT';
  rejectionReason?: string;
}) {
  if (input.decision === 'REJECT' && !input.rejectionReason?.trim()) {
    throw new AppError('Provide a reason when rejecting a receipt.', 400);
  }
  const now = new Date();
  if (input.decision === 'REJECT') {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.paymentReceipt.updateMany({
        where: { id: input.receiptId, status: 'SUBMITTED' },
        data: { status: 'REJECTED', rejectionReason: input.rejectionReason!.trim().slice(0, 500), reviewedById: input.actorId, reviewedAt: now },
      });
      if (updated.count !== 1) throw new AppError('This receipt is no longer awaiting review.', 409);
      await tx.auditLog.create({
        data: { actorId: input.actorId, action: 'PAYMENT_RECEIPT.REJECTED', entityType: 'PAYMENT_RECEIPT', entityId: input.receiptId, metadata: { reason: input.rejectionReason!.trim() } },
      });
      return { status: 'REJECTED' as const };
    });
  }

  return prisma.$transaction(async (tx) => {
    const receipt = await tx.paymentReceipt.findUnique({
      where: { id: input.receiptId },
      include: { payment: { select: { id: true, bookingId: true, method: true, status: true, amountKobo: true }, }, },
    });
    if (!receipt || receipt.status !== 'SUBMITTED') throw new AppError('This receipt is no longer awaiting review.', 409);
    if (receipt.payment.method !== 'BANK_TRANSFER' || receipt.payment.status !== 'PENDING') {
      throw new AppError('The related bank-transfer payment is not awaiting verification.', 409);
    }
    if (receipt.transferAmountKobo !== receipt.payment.amountKobo) {
      throw new AppError('The amount shown on the receipt submission does not match the payment amount.', 409);
    }

    // Lock the booking row so concurrent payment approvals cannot overwrite the balance calculation.
    await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${receipt.payment.bookingId}::uuid FOR UPDATE`;
    const booking = await tx.booking.findUnique({ where: { id: receipt.payment.bookingId }, select: { totalKobo: true, amountPaidKobo: true } });
    if (!booking) throw new AppError('The related booking could not be found.', 404);

    const receiptUpdate = await tx.paymentReceipt.updateMany({
      where: { id: receipt.id, status: 'SUBMITTED' },
      data: { status: 'APPROVED', rejectionReason: null, reviewedById: input.actorId, reviewedAt: now },
    });
    if (receiptUpdate.count !== 1) throw new AppError('This receipt has already been reviewed.', 409);
    const paymentUpdate = await tx.payment.updateMany({
      where: { id: receipt.payment.id, method: 'BANK_TRANSFER', status: 'PENDING' },
      data: { status: 'SUCCESS', paidAt: now, failureReason: null },
    });
    if (paymentUpdate.count !== 1) throw new AppError('This payment has already been processed.', 409);

    const newAmountPaid = booking.amountPaidKobo + receipt.payment.amountKobo;
    const paymentStatus = newAmountPaid >= booking.totalKobo ? 'PAID' : 'PARTIALLY_PAID';
    await tx.booking.update({
      where: { id: receipt.payment.bookingId },
      data: { amountPaidKobo: { increment: receipt.payment.amountKobo }, paymentStatus },
    });
    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'PAYMENT_RECEIPT.APPROVED',
        entityType: 'PAYMENT_RECEIPT',
        entityId: receipt.id,
        metadata: { paymentId: receipt.payment.id, amountKobo: receipt.payment.amountKobo, paymentStatus },
      },
    });
    return { status: 'APPROVED' as const, paymentStatus, amountPaidKobo: newAmountPaid };
  });
}

// Used by public booking creation. The raw token is returned to the customer once;
// only its SHA-256 hash and expiry are persisted on Payment.
export function createReceiptUploadAccess() {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  return { token, tokenHash: hashToken(token), expiresAt };
}

export async function buildBankTransferSnapshot() {
  const settings = await prisma.studioPaymentSettings.findUnique({ where: { id: SETTINGS_ID } });
  if (!settings?.enabled) throw new AppError('Manual bank transfer is not currently available. Please choose another payment option.', 409);
  return {
    bankName: settings.bankName,
    accountName: settings.accountName,
    accountNumber: settings.accountNumber,
    instructions: settings.instructions,
  };
}
