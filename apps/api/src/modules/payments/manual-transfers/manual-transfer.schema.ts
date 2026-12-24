import { z } from 'zod';

export const createReceiptIntentSchema = z.object({
  fileName: z.string().trim().min(1).max(220),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  sizeBytes: z.number().int().min(1).max(8 * 1024 * 1024),
});

export const completeReceiptSchema = z.object({
  transferReference: z.string().trim().max(100).optional(),
  transferDate: z.string().datetime().optional(),
  transferAmountKobo: z.number().int().positive(),
  customerNote: z.string().trim().max(500).optional(),
});

export const reviewReceiptSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVE') }),
  z.object({ decision: z.literal('REJECT'), rejectionReason: z.string().trim().min(3).max(500) }),
]);

export const updateManualTransferSettingsSchema = z.object({
  bankName: z.string().trim().min(2).max(100),
  accountName: z.string().trim().min(2).max(120),
  accountNumber: z.string().trim().regex(/^\d{10}$/),
  instructions: z.string().trim().max(1000).optional().nullable(),
  enabled: z.boolean(),
});
