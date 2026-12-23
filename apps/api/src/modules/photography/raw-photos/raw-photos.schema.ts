import { z } from 'zod';

const MAX_RAW_PHOTO_BYTES = 512 * 1024 * 1024;

export const rawPhotoSessionParamSchema = z.object({
  sessionId: z.string().uuid('Invalid photography session ID.'),
});

export const createRawPhotoUploadIntentSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().positive().max(MAX_RAW_PHOTO_BYTES),
}).strict();

export const rawPhotoUploadIntentParamSchema = z.object({
  intentId: z.string().uuid('Invalid photo upload ID.'),
});

export type CreateRawPhotoUploadIntentInput = z.infer<typeof createRawPhotoUploadIntentSchema>;

export { MAX_RAW_PHOTO_BYTES };
