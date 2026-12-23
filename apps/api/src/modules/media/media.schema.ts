import { z } from 'zod';

export const STUDIO_ASSET_TYPES = [
  'PROFILE',
  'PORTFOLIO',
  'SITE_CONTENT',
  'SERVICE_CATEGORY',
  'PACKAGE_IMAGE',
  'RAW_PHOTO',
  'EDITED_PHOTO',
] as const;

export type StudioAssetType = (typeof STUDIO_ASSET_TYPES)[number];

export const cloudinarySignatureSchema = z.object({
  assetType: z.enum(STUDIO_ASSET_TYPES),
}).strict();