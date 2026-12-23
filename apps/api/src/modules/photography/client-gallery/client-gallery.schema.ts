import { z } from 'zod';

export const bookingIdParamSchema = z.object({
  bookingId: z.string().uuid(),
});

export const galleryIdParamSchema = z.object({
  galleryId: z.string().uuid(),
});

export const publicGalleryTokenParamSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{40,60}$/, 'Invalid gallery link.'),
});

export const createGalleryLinkSchema = z.object({
  expiresInDays: z.number().int().min(1).max(14).default(7),
}).strict();

export const updateGallerySelectionsSchema = z.object({
  photoAssetIds: z.array(z.string().uuid()).max(100),
}).strict();

export type CreateGalleryLinkInput = z.infer<typeof createGalleryLinkSchema>;
export type UpdateGallerySelectionsInput = z.infer<typeof updateGallerySelectionsSchema>;
